"""
Router per CRUD itinerari e tappe — /api/v1/itineraries.

Tutti gli endpoint richiedono un Bearer token valido.
Gli itinerari e le tappe sono di proprietà esclusiva dell'utente:
ogni operazione verifica che `user_id` corrisponda al token autenticato.
"""

import uuid
import logging
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.dependencies import get_current_user, get_db
from app.models.itinerary import Itinerary, ItineraryStatus
from app.models.stop import Stop
from app.schemas.itinerary import (
    ItineraryCreate,
    ItineraryListResponse,
    ItineraryResponse,
    ItineraryUpdate,
)
from app.schemas.stop import StopCreate, StopResponse, StopUpdate

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/itineraries", tags=["itineraries"])


# ── Helper ────────────────────────────────────────────────────────────────────

async def _get_owned_itinerary(
    itinerary_id: int,
    user_uuid: uuid.UUID,
    db: AsyncSession,
) -> Itinerary:
    """
    Recupera un itinerario verificando che appartenga all'utente corrente.

    Args:
        itinerary_id: ID dell'itinerario da recuperare.
        user_uuid: UUID Keycloak dell'utente autenticato.
        db: Sessione DB async.

    Returns:
        Istanza Itinerary con le tappe caricate (selectinload).

    Raises:
        HTTPException 404: Se l'itinerario non esiste.
        HTTPException 403: Se l'utente non è il proprietario.
    """
    result = await db.execute(
        select(Itinerary)
        .options(selectinload(Itinerary.stops))
        .where(Itinerary.id == itinerary_id)
    )
    itinerary = result.scalar_one_or_none()

    if itinerary is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Itinerario non trovato.")
    if itinerary.user_id != user_uuid:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Accesso non autorizzato.")

    return itinerary


# ── GET /api/v1/itineraries ───────────────────────────────────────────────────

@router.get("", response_model=ItineraryListResponse)
async def list_itineraries(
    current_user: Annotated[dict[str, Any], Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    status_filter: ItineraryStatus | None = Query(default=None, alias="status"),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
) -> ItineraryListResponse:
    """
    Restituisce la lista paginata degli itinerari dell'utente autenticato.

    Args:
        current_user: Claims del token (user_id, email, roles).
        db: Sessione DB async.
        status_filter: Filtra per stato (draft/published/archived). Se None, restituisce tutti.
        offset: Offset per la paginazione.
        limit: Numero massimo di risultati per pagina.

    Returns:
        Lista itinerari con tappe e conteggio totale per la paginazione.
    """
    user_uuid = uuid.UUID(current_user["user_id"])

    base_query = (
        select(Itinerary)
        .options(selectinload(Itinerary.stops))
        .where(Itinerary.user_id == user_uuid)
    )
    if status_filter is not None:
        base_query = base_query.where(Itinerary.status == status_filter)

    count_result = await db.execute(
        select(func.count()).select_from(base_query.subquery())
    )
    total: int = count_result.scalar_one()

    result = await db.execute(
        base_query.order_by(Itinerary.created_at.desc()).offset(offset).limit(limit)
    )
    itineraries = list(result.scalars().all())

    return ItineraryListResponse(
        itineraries=[ItineraryResponse.model_validate(it) for it in itineraries],
        total=total,
    )


# ── POST /api/v1/itineraries ──────────────────────────────────────────────────

@router.post("", response_model=ItineraryResponse, status_code=status.HTTP_201_CREATED)
async def create_itinerary(
    body: ItineraryCreate,
    current_user: Annotated[dict[str, Any], Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ItineraryResponse:
    """
    Crea un nuovo itinerario, con le tappe incluse inline se fornite.

    Args:
        body: Dati dell'itinerario (titolo, date, stato) e tappe opzionali.
        current_user: Claims del token autenticato.
        db: Sessione DB async.

    Returns:
        Itinerario creato con le tappe.
    """
    user_uuid = uuid.UUID(current_user["user_id"])

    itinerary = Itinerary(
        user_id=user_uuid,
        title=body.title,
        description=body.description,
        start_date=body.start_date,
        end_date=body.end_date,
        status=body.status,
    )
    db.add(itinerary)
    await db.flush()  # Ottiene l'ID prima di creare le tappe

    for i, stop_data in enumerate(body.stops):
        stop = Stop(
            itinerary_id=itinerary.id,
            location_name=stop_data.location_name,
            address=stop_data.address,
            latitude=stop_data.latitude,
            longitude=stop_data.longitude,
            stop_date=stop_data.stop_date,
            stop_order=stop_data.stop_order if stop_data.stop_order else i + 1,
            notes=stop_data.notes,
        )
        db.add(stop)

    await db.commit()
    await db.refresh(itinerary)

    # Ricarica con le tappe per la risposta
    result = await db.execute(
        select(Itinerary)
        .options(selectinload(Itinerary.stops))
        .where(Itinerary.id == itinerary.id)
    )
    itinerary = result.scalar_one()
    return ItineraryResponse.model_validate(itinerary)


# ── GET /api/v1/itineraries/{id} ──────────────────────────────────────────────

@router.get("/{itinerary_id}", response_model=ItineraryResponse)
async def get_itinerary(
    itinerary_id: int,
    current_user: Annotated[dict[str, Any], Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ItineraryResponse:
    """
    Restituisce il dettaglio di un itinerario con tutte le sue tappe.

    Args:
        itinerary_id: ID dell'itinerario.
        current_user: Claims del token autenticato.
        db: Sessione DB async.

    Returns:
        Itinerario con tappe ordinate per stop_order.

    Raises:
        HTTPException 404: Itinerario non trovato.
        HTTPException 403: L'utente non è il proprietario.
    """
    user_uuid = uuid.UUID(current_user["user_id"])
    itinerary = await _get_owned_itinerary(itinerary_id, user_uuid, db)
    return ItineraryResponse.model_validate(itinerary)


# ── PUT /api/v1/itineraries/{id} ──────────────────────────────────────────────

@router.put("/{itinerary_id}", response_model=ItineraryResponse)
async def update_itinerary(
    itinerary_id: int,
    body: ItineraryUpdate,
    current_user: Annotated[dict[str, Any], Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ItineraryResponse:
    """
    Aggiorna i metadati di un itinerario (PATCH semantics).

    Aggiorna solo i campi forniti nel body. Le tappe vengono gestite
    separatamente tramite gli endpoint /stops.

    Args:
        itinerary_id: ID dell'itinerario da aggiornare.
        body: Campi da aggiornare (tutti opzionali).
        current_user: Claims del token autenticato.
        db: Sessione DB async.

    Returns:
        Itinerario aggiornato con le tappe.

    Raises:
        HTTPException 404: Itinerario non trovato.
        HTTPException 403: L'utente non è il proprietario.
    """
    user_uuid = uuid.UUID(current_user["user_id"])
    itinerary = await _get_owned_itinerary(itinerary_id, user_uuid, db)

    for field, value in body.model_dump(exclude_none=True).items():
        setattr(itinerary, field, value)

    await db.commit()

    result = await db.execute(
        select(Itinerary)
        .options(selectinload(Itinerary.stops))
        .where(Itinerary.id == itinerary_id)
    )
    return ItineraryResponse.model_validate(result.scalar_one())


# ── DELETE /api/v1/itineraries/{id} ───────────────────────────────────────────

@router.delete("/{itinerary_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_itinerary(
    itinerary_id: int,
    current_user: Annotated[dict[str, Any], Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """
    Elimina un itinerario e tutte le sue tappe (cascade delete).

    Args:
        itinerary_id: ID dell'itinerario da eliminare.
        current_user: Claims del token autenticato.
        db: Sessione DB async.

    Raises:
        HTTPException 404: Itinerario non trovato.
        HTTPException 403: L'utente non è il proprietario.
    """
    user_uuid = uuid.UUID(current_user["user_id"])
    itinerary = await _get_owned_itinerary(itinerary_id, user_uuid, db)
    await db.delete(itinerary)
    await db.commit()


# ── POST /api/v1/itineraries/{id}/stops ───────────────────────────────────────

@router.post("/{itinerary_id}/stops", response_model=StopResponse, status_code=status.HTTP_201_CREATED)
async def add_stop(
    itinerary_id: int,
    body: StopCreate,
    current_user: Annotated[dict[str, Any], Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> StopResponse:
    """
    Aggiunge una nuova tappa a un itinerario esistente.

    Se stop_order non è specificato, la tappa viene aggiunta in coda
    (stop_order = numero tappe esistenti + 1).

    Args:
        itinerary_id: ID dell'itinerario di destinazione.
        body: Dati della nuova tappa.
        current_user: Claims del token autenticato.
        db: Sessione DB async.

    Returns:
        Tappa creata.

    Raises:
        HTTPException 404: Itinerario non trovato.
        HTTPException 403: L'utente non è il proprietario.
    """
    user_uuid = uuid.UUID(current_user["user_id"])
    itinerary = await _get_owned_itinerary(itinerary_id, user_uuid, db)

    order = body.stop_order if body.stop_order else len(itinerary.stops) + 1

    stop = Stop(
        itinerary_id=itinerary_id,
        location_name=body.location_name,
        address=body.address,
        latitude=body.latitude,
        longitude=body.longitude,
        stop_date=body.stop_date,
        stop_order=order,
        notes=body.notes,
    )
    db.add(stop)
    await db.commit()
    await db.refresh(stop)
    return StopResponse.model_validate(stop)


# ── PUT /api/v1/itineraries/{id}/stops/{stop_id} ──────────────────────────────

@router.put("/{itinerary_id}/stops/{stop_id}", response_model=StopResponse)
async def update_stop(
    itinerary_id: int,
    stop_id: int,
    body: StopUpdate,
    current_user: Annotated[dict[str, Any], Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> StopResponse:
    """
    Aggiorna i dati di una tappa esistente (PATCH semantics).

    Verifica che la tappa appartenga all'itinerario e che l'itinerario
    sia di proprietà dell'utente autenticato.

    Args:
        itinerary_id: ID dell'itinerario contenitore.
        stop_id: ID della tappa da aggiornare.
        body: Campi da aggiornare (tutti opzionali).
        current_user: Claims del token autenticato.
        db: Sessione DB async.

    Returns:
        Tappa aggiornata.

    Raises:
        HTTPException 404: Itinerario o tappa non trovati.
        HTTPException 403: Accesso non autorizzato.
    """
    user_uuid = uuid.UUID(current_user["user_id"])
    await _get_owned_itinerary(itinerary_id, user_uuid, db)

    result = await db.execute(
        select(Stop).where(Stop.id == stop_id, Stop.itinerary_id == itinerary_id)
    )
    stop = result.scalar_one_or_none()
    if stop is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tappa non trovata.")

    for field, value in body.model_dump(exclude_none=True).items():
        setattr(stop, field, value)

    await db.commit()
    await db.refresh(stop)
    return StopResponse.model_validate(stop)


# ── DELETE /api/v1/itineraries/{id}/stops/{stop_id} ───────────────────────────

@router.delete("/{itinerary_id}/stops/{stop_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_stop(
    itinerary_id: int,
    stop_id: int,
    current_user: Annotated[dict[str, Any], Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """
    Elimina una tappa da un itinerario.

    Args:
        itinerary_id: ID dell'itinerario contenitore.
        stop_id: ID della tappa da eliminare.
        current_user: Claims del token autenticato.
        db: Sessione DB async.

    Raises:
        HTTPException 404: Itinerario o tappa non trovati.
        HTTPException 403: Accesso non autorizzato.
    """
    user_uuid = uuid.UUID(current_user["user_id"])
    await _get_owned_itinerary(itinerary_id, user_uuid, db)

    result = await db.execute(
        select(Stop).where(Stop.id == stop_id, Stop.itinerary_id == itinerary_id)
    )
    stop = result.scalar_one_or_none()
    if stop is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tappa non trovata.")

    await db.delete(stop)
    await db.commit()
