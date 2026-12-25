from __future__ import annotations

import json
import os
from functools import lru_cache
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Query


DATA_PATH = Path(__file__).resolve().parent / "data" / "demo-japan.json"


@lru_cache(maxsize=1)
def load_dataset() -> dict[str, Any]:
    url = os.environ.get("DATABASE_URL")
    if not url:
        return json.loads(DATA_PATH.read_text(encoding="utf-8"))
    import psycopg

    with psycopg.connect(url, connect_timeout=10, prepare_threshold=None) as connection:
        row = connection.execute(
            "SELECT payload FROM demo_datasets WHERE country_code = %s", ("JP",)
        ).fetchone()
    if row is None:
        raise RuntimeError("Japan dataset is missing")
    return row[0]

app = FastAPI(
    title="Travel Market Analysis API",
    version="0.1.0",
    description="旅行市场分析最小演示 API。当前仅提供日本模拟样本。",
)


@app.get("/api/health")
def health() -> dict[str, str]:
    load_dataset()
    return {"status": "ok", "mode": "neon" if os.environ.get("DATABASE_URL") else "demo"}


def _growth(current: int, previous: int | None) -> float | None:
    if not previous:
        return None
    return round((current - previous) / previous * 100, 1)


def _scale(value: int, ratio: float) -> int:
    return round(value * ratio)


def _empty_response(data: dict[str, Any], country_code: str, year: int, quarter: int, market_code: str, city_id: str) -> dict[str, Any]:
    country_name = data["country"]["name"] if country_code == data["country"]["code"] else country_code
    return {
        "available": False,
        "is_demo": True,
        "country_code": country_code,
        "country_name": country_name,
        "year": year,
        "quarter": quarter,
        "period_key": f"{year}-Q{quarter}",
        "inbound_visitors": 0,
        "inbound_total_visitors": 0,
        "outbound_visitors": 0,
        "city_visits": 0,
        "attraction_admissions": 0,
        "inbound_yoy_pct": None,
        "outbound_yoy_pct": None,
        "city_yoy_pct": None,
        "attraction_yoy_pct": None,
        "selected_market": market_code,
        "selected_city": city_id,
        "markets": [],
        "cities": [],
        "attractions": [],
        "trend": [],
        "source_label": data["source_label"],
        "message": (
            "当前最小演示仅包含日本。其他国家的数据接入后会在此展示。"
            if country_code != data["country"]["code"]
            else "所选季度暂无演示数据，请调整年份或季度。"
        ),
    }


def make_dashboard(
    country_code: str,
    year: int,
    quarter: int,
    market_code: str,
    city_id: str,
) -> dict[str, Any]:
    data = load_dataset()
    base_period = next(point for point in data["trend"] if point["period_key"] == data["base_period"])
    country_code = country_code.upper()
    market_code = market_code.upper() if market_code.lower() != "all" else "all"
    if country_code != data["country"]["code"]:
        return _empty_response(data, country_code, year, quarter, market_code, city_id)

    period = next(
        (point for point in data["trend"] if point["year"] == year and point["quarter"] == quarter),
        None,
    )
    if period is None:
        return _empty_response(data, country_code, year, quarter, market_code, city_id)

    inbound_ratio = period["inbound_visitors"] / base_period["inbound_visitors"]
    city_ratio = period["city_visits"] / base_period["city_visits"]
    attraction_ratio = period["attraction_admissions"] / base_period["attraction_admissions"]

    markets = []
    counted_visitors = 0
    raw_markets = data["markets"]
    for item in raw_markets[:-1]:
        visitors = _scale(item["visitors"], inbound_ratio)
        counted_visitors += visitors
        markets.append(
            {
                **item,
                "visitors": visitors,
                "share_pct": round(visitors / period["inbound_visitors"] * 100, 1),
            }
        )
    other = raw_markets[-1]
    other_visitors = max(0, period["inbound_visitors"] - counted_visitors)
    markets.append(
        {
            **other,
            "visitors": other_visitors,
            "share_pct": round(other_visitors / period["inbound_visitors"] * 100, 1),
        }
    )

    previous = next(
        (point for point in data["trend"] if point["year"] == year - 1 and point["quarter"] == quarter),
        None,
    )
    selected_market = next((item for item in markets if item["code"] == market_code), None)
    inbound_visitors = selected_market["visitors"] if selected_market else period["inbound_visitors"]
    inbound_previous = None
    if previous:
        inbound_previous = (
            _scale(inbound_visitors, previous["inbound_visitors"] / period["inbound_visitors"])
            if selected_market
            else previous["inbound_visitors"]
        )

    cities = [
        {**item, "visitors": _scale(item["visitors"], city_ratio)}
        for item in data["cities"]
        if city_id == "all" or item["id"] == city_id
    ]
    attractions = [
        {**item, "visitors": _scale(item["visitors"], attraction_ratio)}
        for item in data["attractions"]
        if city_id == "all" or item["city_id"] == city_id
    ]
    cities.sort(key=lambda item: item["visitors"], reverse=True)
    attractions.sort(key=lambda item: item["visitors"], reverse=True)

    city_visits = period["city_visits"] if city_id == "all" else sum(item["visitors"] for item in cities)
    attraction_admissions = (
        period["attraction_admissions"]
        if city_id == "all"
        else sum(item["visitors"] for item in attractions)
    )
    previous_city = previous["city_visits"] if previous else None
    previous_attractions = previous["attraction_admissions"] if previous else None
    if previous and city_id != "all":
        previous_city = _scale(city_visits, previous["city_visits"] / period["city_visits"])
        previous_attractions = _scale(
            attraction_admissions,
            previous["attraction_admissions"] / period["attraction_admissions"],
        )

    return {
        "available": True,
        "is_demo": True,
        "country_code": country_code,
        "country_name": data["country"]["name"],
        "year": year,
        "quarter": quarter,
        "period_key": period["period_key"],
        "inbound_visitors": inbound_visitors,
        "inbound_total_visitors": period["inbound_visitors"],
        "outbound_visitors": period["outbound_visitors"],
        "city_visits": city_visits,
        "attraction_admissions": attraction_admissions,
        "inbound_yoy_pct": _growth(inbound_visitors, inbound_previous),
        "outbound_yoy_pct": _growth(period["outbound_visitors"], previous["outbound_visitors"] if previous else None),
        "city_yoy_pct": _growth(city_visits, previous_city),
        "attraction_yoy_pct": _growth(attraction_admissions, previous_attractions),
        "selected_market": market_code,
        "selected_city": city_id,
        "markets": sorted(markets, key=lambda item: item["visitors"], reverse=True),
        "cities": cities,
        "attractions": attractions,
        "trend": data["trend"],
        "source_label": data["source_label"],
    }


@app.get("/api/v1/analytics/dashboard")
def get_dashboard(
    country_code: str = Query(default="JP", min_length=2, max_length=2),
    year: int = Query(default=2025, ge=2000, le=2100),
    quarter: int = Query(default=2, ge=1, le=4),
    market_code: str = Query(default="all", max_length=12),
    city_id: str = Query(default="all", max_length=32),
) -> dict[str, Any]:
    return make_dashboard(country_code, year, quarter, market_code, city_id)
