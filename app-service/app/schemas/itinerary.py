"""
Schemi Pydantic per gli itinerari.
"""

import uuid
from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.itinerary import ItineraryStatus
from app.schemas.stop import StopCreate, StopResponse


class ItineraryCreate(BaseModel):
    """
    Payload per la creazione di un nuovo itinerario.

    Le tappe possono essere incluse inline al momento della creazione
    per ridurre il numero di roundtrip HTTP dal frontend.

    Attributes:
        title: Titolo dell'itinerario (1-200 caratteri).
        description: Descrizione libera opzionale.
        start_date: Data di inizio viaggio.
        end_date: Data di fine viaggio (deve essere >= start_date).
        status: Stato iniziale (default: draft).
        stops: Tappe da creare insieme all'itinerario (opzionale).
    """

    title: str = Field(min_length=1, max_length=200)
    description: Optional[str] = None
    start_date: date
    end_date: date
    status: ItineraryStatus = ItineraryStatus.draft
    stops: list[StopCreate] = Field(default_factory=list)

    @model_validator(mode="after")
    def end_after_start(self) -> "ItineraryCreate":
        """Verifica che la data di fine sia uguale o successiva alla data di inizio."""
        if self.end_date < self.start_date:
            raise ValueError("end_date deve essere >= start_date")
        return self


class ItineraryUpdate(BaseModel):
    """
    Payload per l'aggiornamento parziale di un itinerario (PATCH semantics).
    """

    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    status: Optional[ItineraryStatus] = None

    @model_validator(mode="after")
    def end_after_start(self) -> "ItineraryUpdate":
        """Se entrambe le date sono presenti, verifica che end_date >= start_date."""
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("end_date deve essere >= start_date")
        return self


class ItineraryResponse(BaseModel):
    """
    Rappresentazione pubblica di un itinerario con le sue tappe.

    Attributes:
        id: Chiave primaria.
        user_id: UUID Keycloak del proprietario.
        title: Titolo.
        description: Descrizione.
        start_date: Data inizio.
        end_date: Data fine.
        status: Stato ciclo di vita.
        stops: Lista tappe ordinate per stop_order.
        created_at: Timestamp creazione.
        updated_at: Timestamp ultimo aggiornamento.
    """

    id: int
    user_id: uuid.UUID
    title: str
    description: Optional[str]
    start_date: date
    end_date: date
    status: ItineraryStatus
    stops: list[StopResponse]
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ItineraryListResponse(BaseModel):
    """
    Risposta paginata per la lista itinerari.

    Attributes:
        itineraries: Lista degli itinerari (senza tappe per performance).
        total: Numero totale di itinerari (per paginazione frontend).
    """

    itineraries: list[ItineraryResponse]
    total: int
