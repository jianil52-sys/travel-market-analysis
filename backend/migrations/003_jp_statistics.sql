CREATE TABLE IF NOT EXISTS public.jp_series (
  code text PRIMARY KEY,
  original_label text NOT NULL,
  display_name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('total','market','group'))
);
CREATE TABLE IF NOT EXISTS public.jp_monthly (
  year smallint NOT NULL,
  month smallint NOT NULL CHECK (month BETWEEN 1 AND 12),
  code text NOT NULL REFERENCES public.jp_series(code),
  people integer CHECK (people >= 0),
  estimated boolean NOT NULL,
  source_sha text NOT NULL REFERENCES jp_archive.files(sha256),
  PRIMARY KEY (year, month, code),
  CHECK (NOT estimated OR people IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS public.jp_annual (
  year smallint PRIMARY KEY,
  inbound integer NOT NULL CHECK (inbound >= 0),
  outbound integer NOT NULL CHECK (outbound >= 0),
  source_sha text NOT NULL REFERENCES jp_archive.files(sha256)
);
CREATE OR REPLACE VIEW public.jp_periods AS
  SELECT year, (month - 1) / 3 + 1 AS quarter, code,
         CASE WHEN count(people) = 3 THEN sum(people) END AS people,
         count(people) AS months, bool_or(estimated) AS estimated
    FROM public.jp_monthly GROUP BY year, (month - 1) / 3 + 1, code
  UNION ALL
  SELECT year, 0, code, CASE WHEN count(people) = 12 THEN sum(people) END,
         count(people), bool_or(estimated)
    FROM public.jp_monthly WHERE code NOT IN ('ALL','OUT') GROUP BY year, code
  UNION ALL
  SELECT year, 0, 'ALL', inbound, 12, false FROM public.jp_annual
  UNION ALL
  SELECT year, 0, 'OUT', outbound, 12, false FROM public.jp_annual;
GRANT SELECT ON public.jp_series,public.jp_monthly,public.jp_annual,public.jp_periods TO travel_dashboard_reader;
