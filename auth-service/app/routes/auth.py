"""
Router per la validazione dei token OAuth2 — /api/v1/auth.

Espone l'endpoint di token introspection usato dall'App Service per verificare
i Bearer token nelle richieste in ingresso alle sue route protette.
"""

from typing import Annotated

from fastapi import APIRouter, Depends

from app.dependencies import get_keycloak_service
from app.models.auth import TokenValidateRequest, TokenValidateResponse
from app.services.keycloak_service import KeycloakService

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/validate", response_model=TokenValidateResponse)
async def validate_token(
    body: TokenValidateRequest,
    kc: Annotated[KeycloakService, Depends(get_keycloak_service)],
) -> TokenValidateResponse:
    """
    Valida un access token JWT tramite Keycloak token introspection.

    Chiamato dall'App Service (non dal frontend) per verificare che il token
    Bearer nelle richieste dei client sia valido prima di eseguire le operazioni.

    Il risultato include i claims principali dell'utente (sub, email, username, ruoli)
    necessari all'App Service per associare la richiesta all'utente corretto.

    Args:
        body: Oggetto con il campo `token` (access token JWT da validare).
        kc: Servizio Keycloak per la token introspection.

    Returns:
        TokenValidateResponse con `valid=True` e claims utente se il token è attivo,
        oppure `valid=False` se scaduto o non valido.

    Example:
        POST /api/v1/auth/validate
        { "token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9..." }

        → { "valid": true, "user_id": "uuid", "email": "user@example.com", ... }
    """
    result = await kc.introspect_token(body.token)

    if not result.get("active", False):
        return TokenValidateResponse(valid=False)

    realm_roles: list[str] = result.get("realm_access", {}).get("roles", [])

    return TokenValidateResponse(
        valid=True,
        user_id=result.get("sub"),
        email=result.get("email"),
        username=result.get("preferred_username"),
        roles=realm_roles,
    )
