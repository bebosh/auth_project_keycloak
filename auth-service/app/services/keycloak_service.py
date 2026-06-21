"""
Servizio di integrazione con Keycloak Admin REST API.

Centralizza tutte le operazioni su utenti e token delegando a python-keycloak.
Tutte le chiamate bloccanti sono eseguite in un thread pool tramite asyncio.to_thread
per non bloccare l'event loop di FastAPI.
"""

import asyncio
import logging
from typing import Any

from keycloak import KeycloakAdmin, KeycloakOpenID
from keycloak.exceptions import (
    KeycloakAuthenticationError,
    KeycloakDeleteError,
    KeycloakGetError,
    KeycloakPostError,
    KeycloakPutError,
)
from fastapi import HTTPException, status

from app.config import Settings

logger = logging.getLogger(__name__)


class KeycloakService:
    """
    Wrapper asincrono attorno a python-keycloak per la gestione utenti e token.

    Espone metodi async che internamente eseguono le operazioni Keycloak
    (sincrone) in un thread pool, compatibili con l'event loop di FastAPI.

    Attributes:
        _admin: Istanza KeycloakAdmin per Admin REST API (CRUD utenti, ruoli).
        _openid: Istanza KeycloakOpenID per operazioni OpenID Connect (introspection).
    """

    def __init__(self, settings: Settings) -> None:
        """
        Inizializza il client Keycloak con le credenziali del service account.

        Args:
            settings: Configurazione applicazione con URL, realm e credenziali Keycloak.
        """
        self._admin = KeycloakAdmin(
            server_url=settings.keycloak_url,
            realm_name=settings.keycloak_realm,
            client_id=settings.keycloak_client_id,
            client_secret_key=settings.keycloak_client_secret,
            verify=False,
        )
        self._openid = KeycloakOpenID(
            server_url=settings.keycloak_url,
            realm_name=settings.keycloak_realm,
            client_id=settings.keycloak_client_id,
            client_secret_key=settings.keycloak_client_secret,
            verify=False,
        )

    # ── Utenti ────────────────────────────────────────────────────────────────

    async def create_user(
        self,
        email: str,
        username: str,
        first_name: str,
        last_name: str,
        password: str,
    ) -> str:
        """
        Crea un nuovo utente in Keycloak e invia l'email di verifica.

        Il nuovo utente viene creato con emailVerified=False e una credenziale
        temporanea. Keycloak invierà automaticamente l'email di verifica
        tramite il listener SMTP configurato nel realm (MailHog in dev).

        Args:
            email: Indirizzo email univoco.
            username: Nome utente univoco.
            first_name: Nome.
            last_name: Cognome.
            password: Password in chiaro (Keycloak applica la password policy del realm).

        Returns:
            UUID Keycloak dell'utente appena creato.

        Raises:
            HTTPException 409: Se email o username sono già in uso.
            HTTPException 400: Se la password non rispetta la policy del realm.
            HTTPException 503: Se Keycloak non è raggiungibile.
        """
        payload: dict[str, Any] = {
            "email": email,
            "username": username,
            "firstName": first_name,
            "lastName": last_name,
            "enabled": True,
            "emailVerified": False,
            "credentials": [
                {
                    "type": "password",
                    "value": password,
                    "temporary": False,
                }
            ],
        }

        try:
            user_id: str = await asyncio.to_thread(
                self._admin.create_user, payload, exist_ok=False
            )
        except KeycloakPostError as exc:
            logger.warning("Keycloak create_user error: %s", exc)
            if exc.response_code == 409:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Email o username già in uso.",
                )
            if exc.response_code == 400:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Password non conforme alla policy del realm.",
                )
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))

        await self._send_verify_email(user_id)
        return user_id

    async def get_user(self, user_id: str) -> dict[str, Any]:
        """
        Recupera i dati di un utente tramite il suo UUID Keycloak.

        Args:
            user_id: UUID Keycloak dell'utente.

        Returns:
            Dizionario con i dati utente restituiti da Keycloak Admin API.

        Raises:
            HTTPException 404: Se l'utente non esiste nel realm.
            HTTPException 503: Se Keycloak non è raggiungibile.
        """
        try:
            user: dict[str, Any] = await asyncio.to_thread(self._admin.get_user, user_id)
        except KeycloakGetError as exc:
            if exc.response_code == 404:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Utente {user_id} non trovato.",
                )
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
        return user

    async def get_users(self, search: str = "", first: int = 0, max_count: int = 50) -> list[dict[str, Any]]:
        """
        Recupera la lista paginata degli utenti del realm (endpoint admin).

        Args:
            search: Stringa di ricerca opzionale (filtra per email/username/nome).
            first: Indice del primo risultato (paginazione offset).
            max_count: Numero massimo di risultati da restituire.

        Returns:
            Lista di dizionari utente.

        Raises:
            HTTPException 503: Se Keycloak non è raggiungibile.
        """
        query: dict[str, Any] = {"search": search, "first": first, "max": max_count}
        try:
            users: list[dict[str, Any]] = await asyncio.to_thread(
                self._admin.get_users, query
            )
        except KeycloakGetError as exc:
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
        return users

    async def update_user(self, user_id: str, payload: dict[str, Any]) -> None:
        """
        Aggiorna i dati di un utente esistente in Keycloak.

        Args:
            user_id: UUID Keycloak dell'utente da aggiornare.
            payload: Dizionario con i campi da aggiornare (formato Keycloak Admin API).

        Raises:
            HTTPException 404: Se l'utente non esiste.
            HTTPException 503: Se Keycloak non è raggiungibile.
        """
        try:
            await asyncio.to_thread(self._admin.update_user, user_id, payload)
        except KeycloakPutError as exc:
            if exc.response_code == 404:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Utente {user_id} non trovato.",
                )
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))

    async def delete_user(self, user_id: str) -> None:
        """
        Elimina un utente dal realm Keycloak.

        La cancellazione è permanente e irreversibile. L'App Service viene
        notificato separatamente tramite webhook.

        Args:
            user_id: UUID Keycloak dell'utente da eliminare.

        Raises:
            HTTPException 404: Se l'utente non esiste.
            HTTPException 503: Se Keycloak non è raggiungibile.
        """
        try:
            await asyncio.to_thread(self._admin.delete_user, user_id)
        except KeycloakDeleteError as exc:
            if exc.response_code == 404:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Utente {user_id} non trovato.",
                )
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))

    async def send_reset_password_email(self, email: str) -> None:
        """
        Invia l'email di reset password all'utente identificato dall'email.

        Cerca l'utente per email, poi invia tramite Keycloak l'email con il
        link di reset (azione UPDATE_PASSWORD). Se l'email non corrisponde
        ad alcun account, non viene sollevato errore (sicurezza anti-enumeration).

        Args:
            email: Indirizzo email dell'utente che ha richiesto il reset.

        Raises:
            HTTPException 503: Se Keycloak non è raggiungibile.
        """
        try:
            users: list[dict[str, Any]] = await asyncio.to_thread(
                self._admin.get_users, {"email": email, "exact": True}
            )
        except KeycloakGetError as exc:
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))

        if not users:
            # Nessun errore esposto: previene l'email enumeration attack
            logger.info("Reset password richiesto per email non trovata: %s", email)
            return

        user_id: str = users[0]["id"]
        try:
            await asyncio.to_thread(
                self._admin.send_update_account,
                user_id=user_id,
                payload=["UPDATE_PASSWORD"],
            )
        except (KeycloakPutError, KeycloakPostError) as exc:
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))

    async def get_user_roles(self, user_id: str) -> list[str]:
        """
        Recupera la lista dei nomi dei ruoli realm assegnati all'utente.

        Args:
            user_id: UUID Keycloak dell'utente.

        Returns:
            Lista dei nomi dei ruoli (es. ["user", "admin"]).

        Raises:
            HTTPException 503: Se Keycloak non è raggiungibile.
        """
        try:
            roles: list[dict[str, Any]] = await asyncio.to_thread(
                self._admin.get_realm_roles_of_user, user_id
            )
        except KeycloakGetError as exc:
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
        return [r["name"] for r in roles]

    # ── Token ─────────────────────────────────────────────────────────────────

    async def introspect_token(self, token: str) -> dict[str, Any]:
        """
        Esegue la token introspection su Keycloak per validare un access token.

        Chiama l'endpoint Keycloak /protocol/openid-connect/token/introspect
        usando le credenziali del service account. La risposta include il campo
        `active` (bool) e i claims del token se attivo.

        Args:
            token: Access token JWT da validare.

        Returns:
            Dizionario con la risposta di introspection Keycloak
            (include `active`, `sub`, `email`, `realm_access`, ecc.).

        Raises:
            HTTPException 503: Se Keycloak non è raggiungibile.
        """
        try:
            result: dict[str, Any] = await asyncio.to_thread(
                self._openid.introspect, token
            )
        except KeycloakAuthenticationError as exc:
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
        return result

    # ── Privati ───────────────────────────────────────────────────────────────

    async def _send_verify_email(self, user_id: str) -> None:
        """
        Invia l'email di verifica account all'utente appena registrato.

        In caso di errore logga il problema ma non propaga l'eccezione:
        la registrazione è già avvenuta e l'utente può richiedere un nuovo invio.

        Args:
            user_id: UUID Keycloak dell'utente a cui inviare la verifica.
        """
        try:
            await asyncio.to_thread(self._admin.send_verify_email, user_id)
        except Exception as exc:
            logger.error("Impossibile inviare email di verifica per %s: %s", user_id, exc)
