"""
Modello SQLAlchemy ORM per la tabella `stops` (tappe dell'itinerario).

Ogni tappa appartiene a un itinerario e include posizione geografica,
data di visita e ordine di visualizzazione nella mappa/lista.
"""

from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import Date, DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Stop(Base):
    """
    Tappa di un itinerario di viaggio.

    Attributes:
        id: Chiave primaria auto-incrementale.
        itinerary_id: FK verso l'itinerario di appartenenza (cascade delete).
        location_name: Nome del luogo o punto di interesse.
        address: Indirizzo testuale della tappa.
        latitude: Latitudine geografica (precisione 8 decimali).
        longitude: Longitudine geografica (precisione 8 decimali).
        stop_date: Data prevista di visita.
        stop_order: Ordine di visualizzazione nella lista/mappa (1-based).
        notes: Note libere opzionali sulla tappa.
        created_at: Timestamp di creazione.
        updated_at: Timestamp dell'ultimo aggiornamento.
        itinerary: Relazione inversa con l'itinerario.
    """

    __tablename__ = "stops"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    itinerary_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("itineraries.id", ondelete="CASCADE"), nullable=False, index=True
    )
    location_name: Mapped[str] = mapped_column(String(200), nullable=False)
    address: Mapped[str | None] = mapped_column(String(500), nullable=True)
    latitude: Mapped[Decimal | None] = mapped_column(Numeric(10, 8), nullable=True)
    longitude: Mapped[Decimal | None] = mapped_column(Numeric(11, 8), nullable=True)
    stop_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    stop_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now, onupdate=_now
    )

    itinerary: Mapped["Itinerary"] = relationship("Itinerary", back_populates="stops")  # type: ignore[name-defined]  # noqa: F821
