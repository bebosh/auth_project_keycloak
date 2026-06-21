"""
Configurazione centralizzata dell'Auth Service tramite variabili d'ambiente.
Usa pydantic-settings per la validazione automatica dei valori.
"""

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """
    Impostazioni dell'applicazione caricate da variabili d'ambiente o file .env.

    Attributes:
        keycloak_url: URL base di Keycloak raggiungibile dall'interno di Docker (auth-network).
        keycloak_realm: Nome del realm Keycloak.
        keycloak_client_id: Client ID del service account Auth Service.
        keycloak_client_secret: Client secret del service account.
        app_service_url: URL base dell'App Service per le notifiche webhook.
        webhook_secret: Segreto HMAC condiviso per autenticare gli eventi in entrata da Keycloak.
    """

    keycloak_url: str = "http://keycloak:8080"
    keycloak_realm: str = "travel-app"
    keycloak_client_id: str = "auth-service"
    keycloak_client_secret: str = "auth-service-secret"
    app_service_url: str = "http://app-service:8001"
    webhook_secret: str = "change-me-in-production"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")


@lru_cache
def get_settings() -> Settings:
    """
    Restituisce l'istanza singleton delle impostazioni (cached dopo la prima chiamata).

    Returns:
        Settings: Istanza validata delle impostazioni applicazione.
    """
    return Settings()
