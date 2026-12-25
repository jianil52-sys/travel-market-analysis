"""Archive and normalize the pinned JNTO and e-Stat release. Run from the repository root."""
import argparse
from datetime import datetime, timezone
from hashlib import sha256
from io import BytesIO
import json
import os
from pathlib import Path
import re
from urllib.request import urlopen

from openpyxl import load_workbook
from pypdf import PdfReader
import xlrd

HERE = Path(__file__).resolve().parent
RAW = HERE.parents[1] / "data" / "japan-raw"
SOURCES = json.loads((HERE / "sources.json").read_text(encoding="utf8"))
MARKETS = {
    jp: (code, zh) for jp, code, zh in (line.split() for line in """
韓国 KR 韩国
中国 CN 中国
台湾 TW 中国台湾
香港 HK 中国香港
マカオ MO 中国澳门
モンゴル MN 蒙古
タイ TH 泰国
シンガポール SG 新加坡
マレーシア MY 马来西亚
インドネシア ID 印度尼西亚
フィリピン PH 菲律宾
ベトナム VN 越南
インド IN 印度
イスラエル IL 以色列
トルコ TR 土耳其
英国 GB 英国
フランス FR 法国
ドイツ DE 德国
イタリア IT 意大利
スペイン ES 西班牙
ロシア RU 俄罗斯
スウェーデン SE 瑞典
デンマーク DK 丹麦
ノルウェー NO 挪威
フィンランド FI 芬兰
オランダ NL 荷兰
スイス CH 瑞士
ベルギー BE 比利时
ポーランド PL 波兰
オーストリア AT 奥地利
ポルトガル PT 葡萄牙
アイルランド IE 爱尔兰
米国 US 美国
カナダ CA 加拿大
メキシコ MX 墨西哥
ブラジル BR 巴西
豪州 AU 澳大利亚
ニュージーランド NZ 新西兰
""".strip().splitlines())
}


def verify(meta, body):
    if len(body) != meta["size"] or sha256(body).hexdigest() != meta["sha"]:
        raise ValueError(f"Source revision or damaged file: {meta['filename']}")
    return body


def read_local(download=False):
    RAW.mkdir(parents=True, exist_ok=True)
    result = {}
    for meta in SOURCES:
        path = RAW / meta["filename"]
        if download and not path.exists():
            with urlopen(meta["url"], timeout=60) as response:
                path.write_bytes(verify(meta, response.read()))
        result[meta["key"]] = verify(meta, path.read_bytes())
    return result


def count(value):
    if type(value) not in (int, float) or int(value) != value or value < 0:
        raise ValueError(f"Unexpected count: {value!r}")
    return int(value)


def outgoing(body):
    if body.startswith(b"PK"):
        rows = list(load_workbook(BytesIO(body), read_only=True, data_only=True).worksheets[0].values)
    else:
        sheet = xlrd.open_workbook(file_contents=body).sheet_by_index(0)
        rows = [sheet.row_values(i) for i in range(sheet.nrows)]
    if "出国日本人" not in rows[0][0]:
        raise ValueError("Not the departures table")
    header = next(r for r in rows if "1月" in r)
    total = next(r for r in rows if "".join(str(r[0]).split()) == "総数")
    values = [count(total[header.index(f"{m}月")]) for m in range(1, 13)]
    if sum(values) != count(total[header.index("総数")]):
        raise ValueError("e-Stat month sum mismatch")
    return values


def extract(files):
    for meta in SOURCES:
        verify(meta, files[meta["key"]])
    annual = {}
    for line in PdfReader(BytesIO(files["annual"])).pages[0].extract_text().splitlines():
        if re.match(r"^\d{4}\s", line):
            incoming, out = re.findall(r"[0-9]+(?:,[0-9]{3})+", line)
            annual[int(line[:4])] = [int(n.replace(",", "")) for n in (incoming, out)]
    if set(annual) != set(range(1964, 2026)):
        raise ValueError("Incomplete JNTO annual reference")
    series, labels = [], {}
    book = load_workbook(BytesIO(files["inbound"]), read_only=True, data_only=True)
    if set(book.sheetnames) != {str(y) for y in range(2003, 2027)}:
        raise ValueError("Unexpected JNTO release")
    for sheet in book:
        year = int(sheet.title)
        rows = list(sheet.rows)
        header = [c.value for c in rows[3]]
        cols = [header.index(f"{m}月") for m in range(1, 13)]
        for row in rows[4:]:
            label = "".join(str(c.value or "") for c in row[:cols[0]]).strip()
            if label.startswith("注"):
                break
            if not label:
                continue
            if label == "総数":
                code, name, kind = "ALL", "访日外客", "total"
            elif label in MARKETS:
                code, name = MARKETS[label]
                kind = "market"
            elif label.endswith(("計", "地域")) or label.startswith("その他") or label in ("GCC6か国", "無国籍・その他"):
                code, name, kind = "group:" + label, label, "group"
            else:
                raise ValueError(f"Unmapped market {label}")
            labels[code] = [label, name, kind]
            values = [None if row[i].value is None else count(row[i].value) for i in cols]
            estimates = [m for m, i in enumerate(cols, 1) if values[m-1] is not None and row[i].font.italic]
            if year in annual and code == "ALL" and (None in values or sum(values) != annual[year][0]):
                raise ValueError(f"JNTO inbound mismatch {year}")
            series.append([year, code, "inbound", values, estimates])
    labels["OUT"] = ["出国日本人", "日本人出境", "total"]
    for year in range(2006, 2026):
        key = f"out-{year}"
        values = outgoing(files[key])
        if sum(values) != annual[year][1]:
            raise ValueError(f"JNTO vs e-Stat mismatch {year}")
        series.append([year, "OUT", key, values, []])
    return {"labels": labels, "series": series, "annual": [[y, *v] for y, v in annual.items()],
            "hashes": {s["key"]: s["sha"] for s in SOURCES}}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--import-db", action="store_true")
    args = parser.parse_args()
    files = read_local(args.download)
    if args.import_db:
        import psycopg
        from psycopg.types.json import Jsonb
        migrations = HERE.parent / "migrations"
        with psycopg.connect(os.environ["DATABASE_URL"], prepare_threshold=None) as conn:
            conn.execute((migrations / "002_jp_archive.sql").read_text(encoding="utf8"))
            for meta in SOURCES:
                when = datetime.fromtimestamp((RAW / meta["filename"]).stat().st_mtime, timezone.utc)
                conn.execute("INSERT INTO jp_archive.files (sha256,source_key,publisher,url,filename,fetched_at,body) "
                             "VALUES (%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (sha256) DO NOTHING",
                             (meta["sha"],meta["key"],meta["publisher"],meta["url"],meta["filename"],when,files[meta["key"]]))
            conn.commit()
            files = {k: bytes(b) for k, b in conn.execute("SELECT source_key,body FROM jp_archive.files WHERE sha256 = ANY(%s)",
                                                          ([s["sha"] for s in SOURCES],))}
            data = extract(files)
            conn.execute((migrations / "003_jp_statistics.sql").read_text(encoding="utf8"))
            conn.execute((HERE / "publish.sql").read_text(encoding="utf8"), (Jsonb(data),))
    else:
        data = extract(files)
    (RAW / "validated.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    print(f"{len(files)} verified sources, {len(data['annual'])} years, {len(data['series'])} monthly series")


if __name__ == "__main__":
    main()
