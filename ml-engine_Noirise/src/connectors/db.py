from __future__ import annotations

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker

from src.config.settings import settings


def create_db_engine(database_url: str | None = None) -> Engine:
    """Create SQLAlchemy engine using psycopg v3 (matching back-end_Noirise)."""
    url = database_url or settings.database_url
    return create_engine(
        url,
        pool_pre_ping=True,
        future=True,
    )


def create_session_factory(database_url: str | None = None) -> sessionmaker:
    engine = create_db_engine(database_url)
    return sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
