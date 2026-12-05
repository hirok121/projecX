import logging
import time

from sqlalchemy import create_engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from app.core.config import settings

# Create database engine
engine = create_engine(
    settings.database_url, pool_size=5, max_overflow=10, pool_pre_ping=True, echo=False
)

# Create session factory
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Create base class for models
Base = declarative_base()


def get_db():
    """Database dependency for FastAPI."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Initialize database tables."""
    # Import all models here to ensure they are registered with SQLAlchemy
    from app.models import user  # noqa: F401
    from app.models import disease  # noqa: F401
    from app.models import classifier  # noqa: F401
    from app.models import blog  # noqa: F401

    # On Railway's free plan the database sleeps; the first connection wakes it, so retry.
    for attempt in range(1, 31):
        try:
            Base.metadata.create_all(bind=engine)
            return
        except OperationalError as e:
            if attempt == 30:
                raise
            logging.getLogger(__name__).warning(
                f"Database not ready (attempt {attempt}), retrying: {str(e).splitlines()[0]}"
            )
            time.sleep(2)
