"""
Schemi Pydantic per il profilo utente nell'App Service.

Il profilo è in sola lettura: i dati arrivano dal webhook di sync dell'Auth Service.
"""

import uuid
from datetime import datetime
from pydantic import BaseModel, ConfigDict


class UserProfileResponse(BaseModel):
    """
    Profilo utente restituito da GET /api/v1/users/me.

    I dati riflettono l'ultima sincronizzazione dal realm Keycloak
    via webhook dell'Auth Service.

    Attributes:
        keycloak_uuid: UUID Keycloak dell'utente.
        email: Indirizzo email.
        first_name: Nome.
        last_name: Cognome.
        username: Nome utente.
        is_active: True se l'account è abilitato.
        created_at: Timestamp della prima sincronizzazione nell'App DB.
        updated_at: Timestamp dell'ultimo aggiornamento.
    """

    keycloak_uuid: uuid.UUID
    email: str
    first_name: str
    last_name: str
    username: str
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class WebhookUserPayload(BaseModel):
    """
    Payload ricevuto dall'Auth Service via POST /api/v1/webhooks/users.

    Attributes:
        event: Tipo di evento ("user.created", "user.updated", "user.deleted").
        keycloak_uuid: UUID Keycloak dell'utente coinvolto.
        email: Email (None per eventi di delete).
        first_name: Nome (None per eventi di delete).
        last_name: Cognome (None per eventi di delete).
        username: Username (None per eventi di delete).
        is_active: Stato attivo (None per eventi di delete).
    """

    event: str
    keycloak_uuid: uuid.UUID
    email: str | None = None
    first_name: str | None = None
    last_name: str | None = None
    username: str | None = None
    is_active: bool | None = None
