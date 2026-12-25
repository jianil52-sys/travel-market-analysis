CREATE TABLE IF NOT EXISTS demo_datasets (
  country_code CHAR(2) PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
