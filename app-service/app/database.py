"""
Configurazione del motore SQLAlchemy async e gestione delle sessioni DB.

Utilizza SQLAlchemy 2.0 con asyncpg per connessioni non-bloccanti.
La sessione viene iniettata nelle route tramite la dipendenza `get_db`.
"""

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.config import get_settings

settings = get_settings()

# Engine async — pool size ridotto per ambiente dev/demo
engine = create_async_engine(
    settings.database_url,
    pool_size=5,
    max_overflow=10,
    echo=False,
)

# Session factory async
AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
    autocommit=False,
)


class Base(DeclarativeBase):
    """
    Classe base per tutti i modelli SQLAlchemy ORM.

    Tutti i modelli della tabella devono ereditare da questa classe
    per essere rilevati da Alembic durante la generazione delle migrazioni.
    """
    pass
