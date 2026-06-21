"""
Schemi Pydantic per le tappe degli itinerari (Stop).
"""

from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class StopCreate(BaseModel):
    """
    Payload per la creazione di una nuova tappa.

    Attributes:
        location_name: Nome del luogo o punto di interesse.
        address: Indirizzo testuale opzionale.
        latitude: Latitudine (−90 a +90, 8 decimali).
        longitude: Longitudine (−180 a +180, 8 decimali).
        stop_date: Data prevista di visita.
        stop_order: Posizione nella sequenza dell'itinerario (1-based).
        notes: Note libere opzionali.
    """

    location_name: str = Field(min_length=1, max_length=200)
    address: Optional[str] = Field(default=None, max_length=500)
    latitude: Optional[Decimal] = Field(default=None, ge=-90, le=90)
    longitude: Optional[Decimal] = Field(default=None, ge=-180, le=180)
    stop_date: Optional[date] = None
    stop_order: int = Field(default=0, ge=0)
    notes: Optional[str] = None


class StopUpdate(BaseModel):
    """
    Payload per l'aggiornamento parziale di una tappa (PATCH semantics).

    Tutti i campi sono opzionali: vengono aggiornati solo quelli forniti.
    """

    location_name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    address: Optional[str] = Field(default=None, max_length=500)
    latitude: Optional[Decimal] = Field(default=None, ge=-90, le=90)
    longitude: Optional[Decimal] = Field(default=None, ge=-180, le=180)
    stop_date: Optional[date] = None
    stop_order: Optional[int] = Field(default=None, ge=0)
    notes: Optional[str] = None


class StopResponse(BaseModel):
    """
    Rappresentazione pubblica di una tappa restituita dagli endpoint.

    Attributes:
        id: Chiave primaria della tappa.
        itinerary_id: ID dell'itinerario di appartenenza.
        location_name: Nome del luogo.
        address: Indirizzo testuale.
        latitude: Latitudine.
        longitude: Longitudine.
        stop_date: Data di visita.
        stop_order: Ordine nella sequenza.
        notes: Note.
        created_at: Timestamp creazione.
        updated_at: Timestamp ultimo aggiornamento.
    """

    id: int
    itinerary_id: int
    location_name: str
    address: Optional[str]
    latitude: Optional[Decimal]
    longitude: Optional[Decimal]
    stop_date: Optional[date]
    stop_order: int
    notes: Optional[str]
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
