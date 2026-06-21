"""
Router per la ricezione degli eventi Keycloak — /api/v1/webhooks.

Keycloak può essere configurato con un event listener custom che invia
gli eventi di sistema (REGISTER, DELETE_ACCOUNT, ecc.) a questo endpoint.
L'Auth Service processa gli eventi e propaga le modifiche all'App Service.
"""

import hashlib
import hmac
import logging
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status

from app.config import Settings, get_settings
from app.models.webhook import KeycloakEventPayload
from app.services.app_service_client import notify_user_deleted
from app.services.keycloak_service import KeycloakService
from app.dependencies import get_keycloak_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/webhooks", tags=["webhooks"])

# Mappa degli eventi Keycloak rilevanti per la sincronizzazione utenti
_HANDLED_EVENTS = {"DELETE_ACCOUNT", "REGISTER"}


@router.post("/keycloak-events", status_code=status.HTTP_204_NO_CONTENT)
async def receive_keycloak_event(
    request: Request,
    payload: KeycloakEventPayload,
    settings: Annotated[Settings, Depends(get_settings)],
    kc: Annotated[KeycloakService, Depends(get_keycloak_service)],
    x_webhook_secret: Annotated[str | None, Header()] = None,
) -> None:
    """
    Riceve e processa gli eventi di sistema inviati da Keycloak.

    Keycloak deve essere configurato con un event listener HTTP (via SPI o extension)
    che POST-a gli eventi a questo endpoint. La firma HMAC-SHA256 viene verificata
    tramite l'header X-Webhook-Secret per garantire che la richiesta provenga
    realmente da Keycloak.

    Eventi gestiti:
    - DELETE_ACCOUNT: l'utente si è auto-eliminato → notifica App Service.
    - REGISTER: evento informativo, la creazione utente avviene già via /api/v1/users.

    Args:
        request: Richiesta HTTP raw (per accesso agli header).
        payload: Corpo dell'evento Keycloak deserializzato.
        settings: Configurazione applicazione.
        kc: Servizio Keycloak (per recupero dati utente se necessario).
        x_webhook_secret: Header di autenticazione HMAC opzionale.

    Raises:
        HTTPException 401: Se il webhook_secret è configurato ma il header non corrisponde.
    """
    _verify_webhook_secret(settings, x_webhook_secret)

    if payload.type not in _HANDLED_EVENTS:
        logger.debug("Evento Keycloak ignorato: %s", payload.type)
        return

    logger.info("Evento Keycloak ricevuto: %s per userId=%s", payload.type, payload.userId)

    if payload.type == "DELETE_ACCOUNT" and payload.userId:
        await notify_user_deleted(settings, payload.userId)


def _verify_webhook_secret(settings: Settings, provided: str | None) -> None:
    """
    Verifica che l'header X-Webhook-Secret corrisponda al segreto configurato.

    Se il webhook_secret nell'applicazione è vuoto, la verifica è disabilitata
    (utile in sviluppo locale). In produzione il segreto deve essere impostato.

    Args:
        settings: Configurazione con il webhook_secret atteso.
        provided: Valore dell'header X-Webhook-Secret della richiesta.

    Raises:
        HTTPException 401: Se il segreto non corrisponde.
    """
    if not settings.webhook_secret:
        return

    if not provided or not hmac.compare_digest(settings.webhook_secret, provided):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Webhook secret non valido.",
        )
