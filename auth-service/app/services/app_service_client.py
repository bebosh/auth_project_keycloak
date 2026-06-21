"""
Client HTTP per la notifica degli eventi utente all'App Service.

Ogni operazione CRUD su un utente nel realm Keycloak viene propagata all'App Service
tramite una chiamata POST al webhook /api/v1/webhooks/users, mantenendo sincronizzata
la tabella `users` dell'App DB.
"""

import logging
import httpx

from app.config import Settings
from app.models.webhook import AppServiceUserPayload

logger = logging.getLogger(__name__)

_WEBHOOK_PATH = "/api/v1/webhooks/users"
_TIMEOUT_SECONDS = 5.0


async def notify_user_created(settings: Settings, user_id: str, email: str, first_name: str, last_name: str, username: str) -> None:
    """
    Notifica l'App Service della creazione di un nuovo utente.

    Args:
        settings: Configurazione con l'URL dell'App Service.
        user_id: UUID Keycloak dell'utente creato.
        email: Email dell'utente.
        first_name: Nome.
        last_name: Cognome.
        username: Username.
    """
    payload = AppServiceUserPayload(
        event="user.created",
        keycloak_uuid=user_id,
        email=email,
        first_name=first_name,
        last_name=last_name,
        username=username,
        is_active=True,
    )
    await _send(settings, payload)


async def notify_user_updated(settings: Settings, user_id: str, **fields: object) -> None:
    """
    Notifica l'App Service dell'aggiornamento di un utente.

    Args:
        settings: Configurazione con l'URL dell'App Service.
        user_id: UUID Keycloak dell'utente aggiornato.
        **fields: Campi aggiornati (email, first_name, last_name, is_active).
    """
    payload = AppServiceUserPayload(
        event="user.updated",
        keycloak_uuid=user_id,
        **fields,  # type: ignore[arg-type]
    )
    await _send(settings, payload)


async def notify_user_deleted(settings: Settings, user_id: str) -> None:
    """
    Notifica l'App Service dell'eliminazione di un utente.

    Args:
        settings: Configurazione con l'URL dell'App Service.
        user_id: UUID Keycloak dell'utente eliminato.
    """
    payload = AppServiceUserPayload(event="user.deleted", keycloak_uuid=user_id)
    await _send(settings, payload)


async def _send(settings: Settings, payload: AppServiceUserPayload) -> None:
    """
    Invia la notifica HTTP all'App Service. Gli errori sono loggati ma non
    propagati: il fallimento del webhook non deve far fallire l'operazione
    sull'utente (best-effort delivery).

    Args:
        settings: Configurazione con l'URL dell'App Service.
        payload: Corpo della notifica da inviare.
    """
    url = f"{settings.app_service_url}{_WEBHOOK_PATH}"
    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT_SECONDS) as client:
            response = await client.post(url, json=payload.model_dump())
            response.raise_for_status()
            logger.info("Webhook App Service [%s] → %s %s", payload.event, url, response.status_code)
    except httpx.HTTPError as exc:
        logger.error("Webhook App Service fallito [%s]: %s", payload.event, exc)
