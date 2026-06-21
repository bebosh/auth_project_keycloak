"""
Router per la sincronizzazione utenti — /api/v1/webhooks/users.

Riceve notifiche dall'Auth Service ogni volta che un utente viene
creato, aggiornato o eliminato nel realm Keycloak. Mantiene la tabella
`users` locale allineata con il realm.
"""

import logging
from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies import get_db
from app.models.user import User
from app.schemas.user import WebhookUserPayload

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/webhooks", tags=["webhooks"])


@router.post("/users", status_code=status.HTTP_204_NO_CONTENT)
async def sync_user(
    payload: WebhookUserPayload,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """
    Sincronizza la tabella `users` locale in base all'evento ricevuto dall'Auth Service.

    Gestisce tre tipi di evento:
    - user.created: crea il record locale se non esiste già.
    - user.updated: aggiorna i campi modificati nel record locale.
    - user.deleted: elimina il record locale e a cascata tutti gli itinerari.

    La chiamata è best-effort dall'Auth Service: in caso di errore il webhook
    verrà loggato ma la risposta sarà comunque 204 per evitare retry infiniti.

    Args:
        payload: Dati dell'evento con keycloak_uuid, tipo e dati aggiornati.
        db: Sessione DB async.

    Example:
        POST /api/v1/webhooks/users
        {
          "event": "user.created",
          "keycloak_uuid": "...",
          "email": "user@example.com",
          "first_name": "Mario",
          "last_name": "Rossi",
          "username": "mrossi",
          "is_active": true
        }
    """
    logger.info("Webhook utente ricevuto: %s per uuid=%s", payload.event, payload.keycloak_uuid)

    result = await db.execute(
        select(User).where(User.keycloak_uuid == payload.keycloak_uuid)
    )
    existing = result.scalar_one_or_none()

    if payload.event == "user.created":
        if existing is None:
            user = User(
                keycloak_uuid=payload.keycloak_uuid,
                email=payload.email or "",
                first_name=payload.first_name or "",
                last_name=payload.last_name or "",
                username=payload.username or "",
                is_active=payload.is_active if payload.is_active is not None else True,
            )
            db.add(user)
            logger.info("Utente creato nel DB locale: %s", payload.keycloak_uuid)
        else:
            logger.warning("Utente già esistente, ignorato: %s", payload.keycloak_uuid)

    elif payload.event == "user.updated" and existing is not None:
        if payload.email is not None:
            existing.email = payload.email
        if payload.first_name is not None:
            existing.first_name = payload.first_name
        if payload.last_name is not None:
            existing.last_name = payload.last_name
        if payload.username is not None:
            existing.username = payload.username
        if payload.is_active is not None:
            existing.is_active = payload.is_active
        logger.info("Utente aggiornato nel DB locale: %s", payload.keycloak_uuid)

    elif payload.event == "user.deleted" and existing is not None:
        await db.delete(existing)
        logger.info("Utente eliminato dal DB locale: %s", payload.keycloak_uuid)

    else:
        logger.warning("Evento non gestito o utente non trovato: %s", payload.event)

    await db.commit()
