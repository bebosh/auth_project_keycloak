"""
Configurazione Alembic per migrazioni async con SQLAlchemy 2.0 + asyncpg.

Alembic è sincrono per natura, ma supporta SQLAlchemy async tramite
asyncio.run() nell'hook run_migrations_online. Il DATABASE_URL viene
letto dalla configurazione dell'applicazione per coerenza con l'app.
"""

import asyncio
from logging.config import fileConfig

from alembic import context
from sqlalchemy.ext.asyncio import async_engine_from_config
from sqlalchemy import pool

from app.config import get_settings
from app.database import Base

# Importa tutti i modelli per far rilevare le tabelle ad Alembic autogenerate
from app.models import user, itinerary, stop  # noqa: F401

alembic_config = context.config

if alembic_config.config_file_name is not None:
    fileConfig(alembic_config.config_file_name)

# Inietta il DATABASE_URL dalla configurazione dell'app
settings = get_settings()
alembic_config.set_main_option("sqlalchemy.url", settings.database_url)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    """
    Esegue le migrazioni in modalità offline (senza connessione DB attiva).

    Genera SQL puro che può essere revisionato e applicato manualmente.
    Utile per ambienti in cui l'accesso diretto al DB non è disponibile.
    """
    url = alembic_config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection) -> None:
    """
    Corpo sincrono delle migrazioni, eseguito all'interno della connessione async.

    Args:
        connection: Connessione sincrona ottenuta da run_sync().
    """
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        context.run_migrations()


async def run_migrations_online() -> None:
    """
    Esegue le migrazioni in modalità online con connessione async a PostgreSQL.

    Usa async_engine_from_config per creare un engine asyncpg,
    poi esegue le migrazioni all'interno di run_sync() per compatibilità
    con l'API sincrona di Alembic.
    """
    connectable = async_engine_from_config(
        alembic_config.get_section(alembic_config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)

    await connectable.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    asyncio.run(run_migrations_online())
