"""
Client HTTP per la validazione dei token Bearer tramite Auth Service.

L'App Service non valida i JWT localmente: delega interamente all'Auth Service
tramite l'endpoint /api/v1/auth/validate. Questo centralizza la logica di
introspection e mantiene l'App Service disaccoppiato da Keycloak.
"""

import logging
from typing import Any

import httpx
from fastapi import HTTPException, status

from app.config import Settings

logger = logging.getLogger(__name__)

_VALIDATE_PATH = "/api/v1/auth/validate"
_TIMEOUT_SECONDS = 5.0


async def validate_token(settings: Settings, token: str) -> dict[str, Any]:
    """
    Valida un access token chiamando Auth Service /api/v1/auth/validate.

    Args:
        settings: Configurazione con l'URL dell'Auth Service.
        token: Access token JWT da validare.

    Returns:
        Dizionario con i claims del token se valido:
        { valid, user_id, email, username, roles }.

    Raises:
        HTTPException 401: Se il token non è valido o è scaduto.
        HTTPException 503: Se Auth Service non è raggiungibile.
    """
    url = f"{settings.auth_service_url}{_VALIDATE_PATH}"
    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT_SECONDS) as client:
            response = await client.post(url, json={"token": token})
            response.raise_for_status()
            data: dict[str, Any] = response.json()
    except httpx.HTTPStatusError as exc:
        logger.error("Auth Service HTTP error durante la validazione: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Auth Service non disponibile.",
        )
    except httpx.HTTPError as exc:
        logger.error("Auth Service irraggiungibile: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Auth Service non raggiungibile.",
        )

    if not data.get("valid", False):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token non valido o scaduto.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return data
