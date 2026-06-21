"""
Configurazione centralizzata dell'App Service tramite variabili d'ambiente.
"""

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """
    Impostazioni caricate da variabili d'ambiente o file .env.

    Attributes:
        database_url: URL di connessione async PostgreSQL per SQLAlchemy + asyncpg.
        auth_service_url: URL base dell'Auth Service per la validazione token.
    """

    database_url: str = "postgresql+asyncpg://travel_user:app_dev_secret@app-db:5432/travel_app"
    auth_service_url: str = "http://auth-service:8000"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")


@lru_cache
def get_settings() -> Settings:
    """
    Restituisce l'istanza singleton delle impostazioni (cached).

    Returns:
        Settings: Configurazione validata dell'applicazione.
    """
    return Settings()
