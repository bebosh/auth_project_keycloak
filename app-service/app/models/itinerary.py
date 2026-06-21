"""
Modello SQLAlchemy ORM per la tabella `itineraries`.

Un itinerario appartiene a un utente (via keycloak_uuid) e contiene
una lista ordinata di tappe (Stop). Lo stato (draft/published/archived)
controlla la visibilità e la modificabilità nel frontend.
"""

import enum
import uuid
from datetime import date, datetime, timezone

from sqlalchemy import Date, DateTime, Enum as SAEnum, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class ItineraryStatus(str, enum.Enum):
    """
    Ciclo di vita di un itinerario.

    Attributes:
        draft: Bozza — modificabile, non visibile pubblicamente.
        published: Pubblicato — visibile, ancora modificabile.
        archived: Archiviato — sola lettura, non compare nei filtri default.
    """

    draft = "draft"
    published = "published"
    archived = "archived"


class Itinerary(Base):
    """
    Itinerario di viaggio creato dall'utente.

    Attributes:
        id: Chiave primaria auto-incrementale.
        user_id: UUID Keycloak dell'utente proprietario (non FK al DB locale).
        title: Titolo dell'itinerario.
        description: Descrizione opzionale.
        start_date: Data di inizio viaggio.
        end_date: Data di fine viaggio.
        status: Stato del ciclo di vita (draft/published/archived).
        created_at: Timestamp di creazione.
        updated_at: Timestamp dell'ultimo aggiornamento.
        user: Relazione con il modello User locale (per query join).
        stops: Tappe ordinate per stop_order.
    """

    __tablename__ = "itineraries"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.keycloak_uuid"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[ItineraryStatus] = mapped_column(
        SAEnum(ItineraryStatus, name="itinerary_status", create_type=True),
        nullable=False,
        default=ItineraryStatus.draft,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now, onupdate=_now
    )

    user: Mapped["User"] = relationship("User", back_populates="itineraries")  # type: ignore[name-defined]  # noqa: F821
    stops: Mapped[list["Stop"]] = relationship(  # type: ignore[name-defined]  # noqa: F821
        "Stop",
        back_populates="itinerary",
        cascade="all, delete-orphan",
        order_by="Stop.stop_order",
    )
