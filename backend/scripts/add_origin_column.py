"""
Add the origin column to the classifiers table (run once on an existing database).

Run this BEFORE deploying the code that has Classifier.origin: the app creates
missing tables on startup, but it does not add columns to tables that exist.

Usage: python scripts/add_origin_column.py   (reads DATABASE_URL from .env)
"""

import os
import time

import psycopg2
from dotenv import load_dotenv

load_dotenv()


def add_column():
    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        raise SystemExit("DATABASE_URL not found in environment variables")

    # On Railway's free plan the database sleeps; the first attempt wakes it, so retry.
    for attempt in range(1, 31):
        try:
            conn = psycopg2.connect(database_url, connect_timeout=10)
            break
        except psycopg2.OperationalError as e:
            if attempt == 30:
                raise
            print(f"Database not ready (attempt {attempt}), retrying: {str(e).splitlines()[0]}")
            time.sleep(2)
    try:
        with conn, conn.cursor() as cur:
            cur.execute("ALTER TABLE classifiers ADD COLUMN IF NOT EXISTS origin VARCHAR(255)")
        print("classifiers.origin is present")
    finally:
        conn.close()


if __name__ == "__main__":
    add_column()
