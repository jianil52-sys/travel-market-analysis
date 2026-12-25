"""Load the labelled demo dataset into the configured Postgres database."""
import json
import os
from pathlib import Path

import psycopg
from psycopg.types.json import Jsonb

root = Path(__file__).resolve().parent
data = json.loads((root / "data" / "demo-japan.json").read_text(encoding="utf-8"))
with psycopg.connect(os.environ["DATABASE_URL"], prepare_threshold=None) as connection:
    connection.execute((root / "migrations" / "001_demo_datasets.sql").read_text(encoding="utf-8"))
    connection.execute(
        "INSERT INTO demo_datasets (country_code, payload) VALUES (%s, %s) "
        "ON CONFLICT (country_code) DO UPDATE SET payload = EXCLUDED.payload, updated_at = now()",
        (data["country"]["code"], Jsonb(data)),
    )
