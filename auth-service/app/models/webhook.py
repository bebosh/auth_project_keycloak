"""
Modelli Pydantic per gli eventi webhook di Keycloak e le notifiche verso App Service.
"""

from typing import Any, Optional
from pydantic import BaseModel


class KeycloakEventPayload(BaseModel):
    """
    Struttura generica degli eventi inviati da Keycloak al listener webhook.

    Keycloak può inviare eventi di tipo: REGISTER, LOGIN, LOGOUT, UPDATE_PROFILE,
    UPDATE_EMAIL, VERIFY_EMAIL, RESET_PASSWORD, DELETE_ACCOUNT, ecc.

    Attributes:
        type: Tipo di evento Keycloak (es. "REGISTER", "LOGIN").
        realmId: ID del realm di origine.
        clientId: Client che ha generato l'evento.
        userId: UUID Keycloak dell'utente coinvolto.
        sessionId: ID della sessione (può essere assente).
        details: Dizionario con dettagli specifici per tipo di evento.
    """

    type: str
    realmId: Optional[str] = None
    clientId: Optional[str] = None
    userId: Optional[str] = None
    sessionId: Optional[str] = None
    details: Optional[dict[str, Any]] = None


class AppServiceUserPayload(BaseModel):
    """
    Payload inviato dall'Auth Service all'App Service per la sincronizzazione utenti.

    Attributes:
        event: Tipo di operazione ("user.created", "user.updated", "user.deleted").
        keycloak_uuid: UUID Keycloak dell'utente.
        email: Email dell'utente (None per eventi di delete).
        first_name: Nome (None per eventi di delete).
        last_name: Cognome (None per eventi di delete).
        username: Username (None per eventi di delete).
        is_active: Stato attivo dell'account (None per eventi di delete).
    """

    event: str
    keycloak_uuid: str
    email: Optional[str] = None
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    username: Optional[str] = None
    is_active: Optional[bool] = None
