"""
Modello SQLAlchemy ORM per la tabella `users`.

Gli utenti non sono creati direttamente dall'App Service: vengono sincronizzati
dal webhook dell'Auth Service ogni volta che Keycloak notifica un evento CRUD.
Questa tabella è una cache locale degli utenti Keycloak, necessaria per le
foreign key logiche degli itinerari.
"""

import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, String
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    """
    Rappresentazione locale di un utente Keycloak.

    Attributes:
        id: Chiave primaria auto-incrementale locale.
        keycloak_uuid: UUID univoco assegnato da Keycloak — chiave naturale.
        email: Indirizzo email dell'utente.
        first_name: Nome.
        last_name: Cognome.
        username: Nome utente.
        is_active: False se l'account è stato disabilitato.
        created_at: Timestamp di prima sincronizzazione.
        updated_at: Timestamp dell'ultimo aggiornamento da webhook.
        itineraries: Relazione lazy con gli itinerari creati dall'utente.
    """

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    keycloak_uuid: Mapped[uuid.UUID] = mapped_column(
        PGUUID(as_uuid=True), unique=True, nullable=False, index=True
    )
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    first_name: Mapped[str] = mapped_column(String(100), nullable=False, default="")
    last_name: Mapped[str] = mapped_column(String(100), nullable=False, default="")
    username: Mapped[str] = mapped_column(String(50), nullable=False, default="")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now, onupdate=_now
    )

    itineraries: Mapped[list["Itinerary"]] = relationship(  # type: ignore[name-defined]  # noqa: F821
        "Itinerary", back_populates="user", cascade="all, delete-orphan"
    )
