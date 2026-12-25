WITH release AS (SELECT %s::jsonb AS data),
labels AS (
  INSERT INTO public.jp_series(code, original_label, display_name, kind)
  SELECT key, value->>0, value->>1, value->>2 FROM release, jsonb_each(data->'labels')
  ON CONFLICT (code) DO UPDATE SET original_label=excluded.original_label,
    display_name=excluded.display_name, kind=excluded.kind RETURNING code
), years AS (
  INSERT INTO public.jp_annual(year,inbound,outbound,source_sha)
  SELECT (a->>0)::int,(a->>1)::int,(a->>2)::int,data->'hashes'->>'annual'
    FROM release, jsonb_array_elements(data->'annual') AS a
  ON CONFLICT (year) DO UPDATE SET inbound=excluded.inbound,outbound=excluded.outbound,
    source_sha=excluded.source_sha RETURNING year
)
INSERT INTO public.jp_monthly(year,month,code,people,estimated,source_sha)
SELECT (s->>0)::int, m.num, s->>1, m.val::int, (s->4) @> to_jsonb(m.num), data->'hashes'->>(s->>2)
  FROM release, jsonb_array_elements(data->'series') AS s,
       jsonb_array_elements_text(s->3) WITH ORDINALITY m(val,num)
ON CONFLICT (year,month,code) DO UPDATE SET people=excluded.people,
  estimated=excluded.estimated, source_sha=excluded.source_sha;
