"""
Dipendenze FastAPI riutilizzabili per autenticazione e autorizzazione.

Iniettate tramite Depends() negli endpoint che richiedono un utente autenticato
o un ruolo specifico. Validano il Bearer token in entrata usando Keycloak introspection.
"""

import logging
from typing import Annotated

from fastapi import Depends, HTTPException, Security, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import Settings, get_settings
from app.services.keycloak_service import KeycloakService

logger = logging.getLogger(__name__)

_bearer_scheme = HTTPBearer(auto_error=False)


def get_keycloak_service(settings: Annotated[Settings, Depends(get_settings)]) -> KeycloakService:
    """
    Dependency factory: restituisce un'istanza di KeycloakService configurata.

    Args:
        settings: Impostazioni applicazione iniettate da FastAPI.

    Returns:
        KeycloakService pronto all'uso.
    """
    return KeycloakService(settings)


async def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Security(_bearer_scheme)],
    kc: Annotated[KeycloakService, Depends(get_keycloak_service)],
) -> dict:
    """
    Valida il Bearer token nella richiesta e restituisce i claims dell'utente.

    Esegue token introspection su Keycloak. Se il token è assente, malformato
    o scaduto, restituisce 401.

    Args:
        credentials: Header Authorization con Bearer token (può essere None).
        kc: Istanza del servizio Keycloak.

    Returns:
        Dizionario con i claims del token (sub, email, preferred_username, roles, ecc.).

    Raises:
        HTTPException 401: Se il token è assente o non valido.
    """
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token di autenticazione mancante.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    result = await kc.introspect_token(credentials.credentials)

    if not result.get("active", False):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token non valido o scaduto.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return result


async def require_admin(
    current_user: Annotated[dict, Depends(get_current_user)],
) -> dict:
    """
    Verifica che l'utente autenticato abbia il ruolo realm 'admin'.

    Da usare come dipendenza sugli endpoint riservati al pannello amministrativo.

    Args:
        current_user: Claims del token iniettati da get_current_user.

    Returns:
        Gli stessi claims, passati attraverso per uso nel body dell'endpoint.

    Raises:
        HTTPException 403: Se l'utente non ha il ruolo 'admin'.
    """
    realm_roles: list[str] = current_user.get("realm_access", {}).get("roles", [])
    if "admin" not in realm_roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Accesso riservato agli amministratori.",
        )
    return current_user
