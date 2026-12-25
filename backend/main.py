"""Official Japanese visitor and departure statistics. Quarter 0 denotes an annual observation."""
import os
from typing import Any

import psycopg
from fastapi import FastAPI, HTTPException, Query

app = FastAPI(title="Travel Market Analysis API", version="0.2.0")
JNTO = "日本政府観光局（JNTO）"
ESTAT = "出入国在留管理庁（e-Stat）"
SOURCES = {
    "inbound": "https://www.jnto.go.jp/statistics/data/_files/20261216_1615-5.xlsx",
    "annual": "https://www.jnto.go.jp/statistics/data/_files/20260819_1615-8.pdf",
    "outbound": "https://www.e-stat.go.jp/dbview?sid=0003290049",
}


def connect():
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise HTTPException(503, "未配置官方统计数据库")
    return psycopg.connect(url, connect_timeout=8, prepare_threshold=None)


@app.get("/api/health")
def health():
    try:
        with connect() as db:
            ready = db.execute("SELECT EXISTS(SELECT 1 FROM jp_annual) AND "
                               "EXISTS(SELECT 1 FROM jp_monthly WHERE code='ALL') AND "
                               "EXISTS(SELECT 1 FROM jp_monthly WHERE code='OUT')").fetchone()[0]
    except psycopg.Error:
        raise HTTPException(503, "官方统计数据库暂不可用") from None
    if not ready:
        raise HTTPException(503, "官方统计尚未导入")
    return {"status": "ok", "mode": "neon", "dataset": "jp-official"}


def growth(value, previous):
    if value is None or not previous:
        return None
    return round((value - previous) / previous * 100, 1)


def period_key(year, quarter):
    return f"{year}-Q{quarter}" if quarter else str(year)


def present(year, quarter, market, rows, labels):
    values = {(y, q, code): n for y, q, code, n, _, _ in rows}
    coverage = {code: months for y, q, code, _, months, _ in rows if (y, q) == (year, quarter)}
    expected = 3 if quarter else 12
    total = values.get((year, quarter, "ALL"))
    inbound = values.get((year, quarter, market))
    outbound = values.get((year, quarter, "OUT"))

    def reason(code):
        if values.get((year, quarter, code)) is not None:
            return None
        if coverage.get(code):
            return f"仅有 {coverage[code]}/{expected} 个月，未合计"
        if code == "OUT":
            return "该期未收录出境月表" if quarter else "JNTO 尚无该年年值"
        if code == "ALL" and not quarter:
            return "JNTO 尚无该年年值"
        return "该期无此国籍或地区明细" if code != "ALL" else "该期无访日月表"

    markets = []
    for code, name in labels.items():
        visitors = values.get((year, quarter, code))
        if visitors is not None and total:
            markets.append({"name": name, "code": code, "visitors": visitors,
                            "share_pct": round(visitors / total * 100, 1),
                            "origin_market_type": "nationality"})
    markets.sort(key=lambda m: (-m["visitors"], m["code"]))
    periods = ([(y, q) for y in range(max(2003, year - 1), year + 1) for q in range(1, 5)]
               if quarter else [(y, 0) for y in range(max(1964, year - 7), year + 1)])
    trend = [{"period_key": period_key(y, q), "year": y, "quarter": q,
              "inbound_visitors": values.get((y, q, "ALL")),
              "outbound_visitors": values.get((y, q, "OUT"))} for y, q in periods]
    return {
        "available": True, "is_demo": False, "country_code": "JP", "country_name": "日本",
        "year": year, "quarter": quarter, "period_key": period_key(year, quarter),
        "inbound_visitors": inbound, "inbound_total_visitors": total, "outbound_visitors": outbound,
        "inbound_reason": reason(market), "outbound_reason": reason("OUT"),
        "inbound_yoy_pct": growth(inbound, values.get((year - 1, quarter, market))),
        "outbound_yoy_pct": growth(outbound, values.get((year - 1, quarter, "OUT"))),
        "selected_market": market if market != "ALL" else "all", "selected_city": "all",
        "markets": markets, "market_options": [{"code": c, "name": n} for c, n in labels.items()],
        "trend": trend, "city_visits": None, "attraction_admissions": None, "cities": [], "attractions": [],
        "city_yoy_pct": None, "attraction_yoy_pct": None,
        "city_reason": "暂无同口径的全国城市访问统计",
        "attraction_reason": "暂无同口径的全国具名景点入场统计",
        "source_label": f"{JNTO} · {ESTAT}" if quarter else JNTO, "sources": SOURCES,
    }


def make_dashboard(country_code, year, quarter, market_code, city_id):
    if country_code.upper() != "JP":
        return {"available": False, "country_code": country_code.upper(), "is_demo": False,
                "message": "目前仅接入日本官方统计。"}
    if city_id != "all":
        raise HTTPException(422, "全国出入境统计不提供城市拆分")
    market = market_code.upper()
    try:
        with connect() as db:
            labels = dict(db.execute("SELECT code,display_name FROM jp_series WHERE kind='market' ORDER BY code"))
            if market != "ALL" and market not in labels:
                raise HTTPException(422, "未收录该国籍或地区")
            rows = db.execute("""
                SELECT year,quarter,code,people,months,estimated FROM jp_periods
                WHERE year BETWEEN %s AND %s AND ((quarter > 0) = %s)
                  AND (code IN ('ALL','OUT') OR (year >= %s AND quarter = %s))
                """, (year - (1 if quarter else 7), year, bool(quarter), year - 1, quarter)).fetchall()
    except psycopg.Error:
        raise HTTPException(503, "官方统计数据库暂不可用") from None
    return present(year, quarter, market, rows, labels)


@app.get("/api/v1/analytics/dashboard")
def get_dashboard(
    country_code: str = Query(default="JP", min_length=2, max_length=2),
    year: int = Query(default=2025, ge=1964, le=2026),
    quarter: int = Query(default=2, ge=0, le=4, description="0 为全年，1—4 为季度"),
    market_code: str = Query(default="all", max_length=12),
    city_id: str = Query(default="all", max_length=32),
) -> dict[str, Any]:
    if year < 2003 and quarter:
        raise HTTPException(422, "2003 年之前仅有年度统计")
    return make_dashboard(country_code, year, quarter, market_code, city_id)
