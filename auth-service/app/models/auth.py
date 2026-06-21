"""
Modelli Pydantic per la validazione dei token OAuth2.
Usati dall'endpoint /api/v1/auth/validate chiamato dall'App Service.
"""

from typing import Optional
from pydantic import BaseModel


class TokenValidateRequest(BaseModel):
    """
    Payload per la richiesta di validazione token.

    Attributes:
        token: Access token JWT da validare tramite Keycloak introspection.
    """

    token: str


class TokenValidateResponse(BaseModel):
    """
    Risposta della validazione token.

    Attributes:
        valid: True se il token è attivo e non scaduto.
        user_id: UUID Keycloak del proprietario del token (None se non valido).
        email: Email dell'utente (None se non valido).
        username: Username dell'utente (None se non valido).
        roles: Ruoli realm dell'utente (None se non valido).
    """

    valid: bool
    user_id: Optional[str] = None
    email: Optional[str] = None
    username: Optional[str] = None
    roles: Optional[list[str]] = None
