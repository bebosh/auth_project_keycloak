"""
Router per il profilo utente — /api/v1/users/me.

L'App Service espone il profilo in sola lettura: i dati provengono
dalla sincronizzazione webhook dell'Auth Service. Non è possibile
modificare il profilo da questo endpoint (usare Auth Service).
"""

import uuid
import logging
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.dependencies import get_current_user, get_db
from app.models.user import User
from app.schemas.user import UserProfileResponse

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserProfileResponse)
async def get_my_profile(
    current_user: Annotated[dict[str, Any], Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> UserProfileResponse:
    """
    Restituisce il profilo dell'utente autenticato dalla tabella locale.

    I dati sono la copia locale sincronizzata da Keycloak tramite il webhook
    dell'Auth Service. Se l'utente non è ancora stato sincronizzato
    (es. primo accesso prima del webhook), restituisce 404.

    Args:
        current_user: Claims del token (user_id, email, roles).
        db: Sessione DB async.

    Returns:
        Profilo utente in sola lettura.

    Raises:
        HTTPException 404: Utente non ancora sincronizzato nel DB locale.
    """
    user_uuid = uuid.UUID(current_user["user_id"])

    result = await db.execute(
        select(User).where(User.keycloak_uuid == user_uuid)
    )
    user = result.scalar_one_or_none()

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profilo non trovato. La sincronizzazione potrebbe non essere ancora avvenuta.",
        )

    return UserProfileResponse.model_validate(user)
