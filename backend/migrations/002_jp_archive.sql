CREATE SCHEMA IF NOT EXISTS jp_archive;
REVOKE ALL ON SCHEMA jp_archive FROM PUBLIC;
CREATE TABLE IF NOT EXISTS jp_archive.files (
    sha256 text PRIMARY KEY,
    source_key text NOT NULL,
    publisher text NOT NULL,
    url text NOT NULL,
    filename text NOT NULL,
    fetched_at timestamptz NOT NULL,
    body bytea NOT NULL,
    CHECK (sha256 = encode(sha256(body), 'hex')),
    CHECK (octet_length(body) > 0)
);
