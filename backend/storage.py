"""Database utilities; SQL identifiers are repository-controlled and never request-derived."""
import os
from pathlib import Path
import psycopg
from psycopg.rows import dict_row

BASE = Path(__file__).resolve().parent.parent

def connect():
    dsn = os.getenv("DATABASE_URL")
    if dsn:
        return psycopg.connect(dsn, row_factory=dict_row, connect_timeout=10)
    return psycopg.connect(host=os.getenv("PGHOST", "localhost"), port=int(os.getenv("PGPORT", "5432")),
        user=os.getenv("PGUSER", "grantmatrix"), password=os.environ.get("PGPASSWORD", ""),
        dbname=os.getenv("PGDATABASE", "grantmatrix"), row_factory=dict_row, connect_timeout=10)

def setup():
    schema = (BASE / "backend" / "schema.sql").read_text(encoding="utf-8")
    migrations = sorted((BASE / "backend" / "migrations").glob("*.sql"))
    with connect() as db:
        db.execute(schema)
        db.execute("CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())")
        for migration in migrations:
            version = migration.name
            if db.execute("SELECT 1 FROM schema_migrations WHERE version=%s", (version,)).fetchone():
                continue
            db.execute(migration.read_text(encoding="utf-8"))
            db.execute("INSERT INTO schema_migrations(version) VALUES(%s)", (version,))

def jsonify(rows):
    return [dict(row) for row in rows]
