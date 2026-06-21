"""
Dipendenze FastAPI per sessione DB e autenticazione.

Fornisce:
- `get_db`: sessione SQLAlchemy async per ogni request.
- `get_current_user`: valida il Bearer token e restituisce i claims utente.
"""

import logging
from typing import Annotated, Any, AsyncGenerator

from fastapi import Depends, HTTPException, Security, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings, get_settings
from app.database import AsyncSessionLocal
from app.services.auth_client import validate_token

logger = logging.getLogger(__name__)

_bearer_scheme = HTTPBearer(auto_error=False)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """
    Dependency che fornisce una sessione SQLAlchemy async per request.

    La sessione viene aperta all'inizio della request e chiusa (con rollback
    automatico in caso di eccezione) al termine, garantendo pulizia delle risorse.

    Yields:
        AsyncSession: Sessione DB pronta per l'uso.
    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


async def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Security(_bearer_scheme)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, Any]:
    """
    Valida il Bearer token delegando all'Auth Service e restituisce i claims.

    Args:
        credentials: Header Authorization (può essere None se assente).
        settings: Configurazione con l'URL dell'Auth Service.

    Returns:
        Claims utente: { user_id, email, username, roles }.

    Raises:
        HTTPException 401: Se il token è assente o non valido.
    """
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token di autenticazione mancante.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return await validate_token(settings, credentials.credentials)
