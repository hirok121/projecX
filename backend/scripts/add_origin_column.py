"""
Add the origin column to the classifiers table (run once on an existing database).

Run this BEFORE deploying the code that has Classifier.origin: the app creates
missing tables on startup, but it does not add columns to tables that exist.

Usage: python scripts/add_origin_column.py   (reads DATABASE_URL from .env)
"""

import os

import psycopg2
from dotenv import load_dotenv

load_dotenv()


def add_column():
    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        raise SystemExit("DATABASE_URL not found in environment variables")

    conn = psycopg2.connect(database_url)
    try:
        with conn, conn.cursor() as cur:
            cur.execute("ALTER TABLE classifiers ADD COLUMN IF NOT EXISTS origin VARCHAR(255)")
        print("classifiers.origin is present")
    finally:
        conn.close()


if __name__ == "__main__":
    add_column()
