"""
Modelli Pydantic per la gestione utenti.
Definisce i contratti di input/output degli endpoint /api/v1/users.
"""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, Field, field_validator
import re


class UserCreate(BaseModel):
    """
    Payload per la registrazione di un nuovo utente.

    Attributes:
        email: Indirizzo email univoco dell'utente.
        username: Nome utente (3-50 caratteri, alfanumerico + underscore).
        first_name: Nome.
        last_name: Cognome.
        password: Password in chiaro (validata lato client e Keycloak policy).
    """

    email: EmailStr
    username: str = Field(min_length=3, max_length=50)
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=8)

    @field_validator("username")
    @classmethod
    def username_alphanumeric(cls, v: str) -> str:
        """Verifica che lo username contenga solo caratteri alfanumerici e underscore."""
        if not re.match(r"^[a-zA-Z0-9_]+$", v):
            raise ValueError("username può contenere solo lettere, numeri e underscore")
        return v


class UserUpdate(BaseModel):
    """
    Payload per l'aggiornamento del profilo utente.
    Tutti i campi sono opzionali (PATCH semantics).

    Attributes:
        first_name: Nuovo nome.
        last_name: Nuovo cognome.
        email: Nuovo indirizzo email (richiede re-verifica).
        enabled: Stato attivo/disattivo dell'account (solo admin).
    """

    first_name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    last_name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    email: Optional[EmailStr] = None
    enabled: Optional[bool] = None


class UserResponse(BaseModel):
    """
    Rappresentazione pubblica di un utente restituita dagli endpoint.

    Attributes:
        id: UUID Keycloak dell'utente.
        email: Indirizzo email.
        username: Nome utente.
        first_name: Nome.
        last_name: Cognome.
        email_verified: True se l'email è stata verificata.
        enabled: True se l'account è attivo.
        roles: Lista dei ruoli realm assegnati all'utente.
        created_at: Timestamp di creazione account.
    """

    id: str
    email: str
    username: str
    first_name: str
    last_name: str
    email_verified: bool
    enabled: bool
    roles: list[str]
    created_at: Optional[datetime] = None


class ForgotPasswordRequest(BaseModel):
    """
    Payload per la richiesta di reset password.

    Attributes:
        email: Indirizzo email associato all'account.
    """

    email: EmailStr


class UserListResponse(BaseModel):
    """
    Risposta paginata per la lista utenti (endpoint admin).

    Attributes:
        users: Lista degli utenti.
        total: Numero totale di utenti nel realm.
    """

    users: list[UserResponse]
    total: int
