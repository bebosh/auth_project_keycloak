"""
Router per la gestione utenti — /api/v1/users.

Espone endpoint per registrazione, profilo, aggiornamento, cancellazione
e reset password. Gli endpoint di lettura/scrittura su utenti specifici
richiedono autenticazione; la lista utenti richiede ruolo admin.
"""

from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.config import Settings, get_settings
from app.dependencies import get_current_user, get_keycloak_service, require_admin
from app.models.user import (
    ForgotPasswordRequest,
    UserCreate,
    UserListResponse,
    UserResponse,
    UserUpdate,
)
from app.services.app_service_client import (
    notify_user_created,
    notify_user_deleted,
    notify_user_updated,
)
from app.services.keycloak_service import KeycloakService

router = APIRouter(prefix="/users", tags=["users"])


def _map_keycloak_user(kc_user: dict, roles: list[str]) -> UserResponse:
    """
    Converte il dizionario restituito da Keycloak Admin API nel modello UserResponse.

    Args:
        kc_user: Dati utente raw da Keycloak.
        roles: Lista dei ruoli realm dell'utente.

    Returns:
        Istanza UserResponse pronta per la serializzazione.
    """
    created_ms: int | None = kc_user.get("createdTimestamp")
    created_at = (
        datetime.fromtimestamp(created_ms / 1000, tz=timezone.utc) if created_ms else None
    )
    return UserResponse(
        id=kc_user["id"],
        email=kc_user.get("email", ""),
        username=kc_user.get("username", ""),
        first_name=kc_user.get("firstName", ""),
        last_name=kc_user.get("lastName", ""),
        email_verified=kc_user.get("emailVerified", False),
        enabled=kc_user.get("enabled", True),
        roles=roles,
        created_at=created_at,
    )


# ── POST /api/v1/users — Registrazione ────────────────────────────────────────

@router.post("", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def create_user(
    body: UserCreate,
    kc: Annotated[KeycloakService, Depends(get_keycloak_service)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> UserResponse:
    """
    Registra un nuovo utente nel realm Keycloak.

    Crea l'account, invia l'email di verifica tramite MailHog (dev) e notifica
    l'App Service per la sincronizzazione della tabella `users`.

    Args:
        body: Dati di registrazione (email, username, password, nome, cognome).
        kc: Servizio Keycloak.
        settings: Configurazione applicazione.

    Returns:
        Profilo completo dell'utente appena creato.

    Raises:
        HTTPException 409: Email o username già in uso.
        HTTPException 400: Password non conforme alla policy.
    """
    user_id = await kc.create_user(
        email=body.email,
        username=body.username,
        first_name=body.first_name,
        last_name=body.last_name,
        password=body.password,
    )

    kc_user = await kc.get_user(user_id)
    roles = await kc.get_user_roles(user_id)

    await notify_user_created(
        settings,
        user_id=user_id,
        email=body.email,
        first_name=body.first_name,
        last_name=body.last_name,
        username=body.username,
    )

    return _map_keycloak_user(kc_user, roles)


# ── GET /api/v1/users — Lista utenti (admin) ──────────────────────────────────

@router.get("", response_model=UserListResponse)
async def list_users(
    _admin: Annotated[dict, Depends(require_admin)],
    kc: Annotated[KeycloakService, Depends(get_keycloak_service)],
    search: str = Query(default="", description="Filtra per email, username o nome"),
    first: int = Query(default=0, ge=0, description="Offset paginazione"),
    max_count: int = Query(default=50, ge=1, le=200, description="Risultati per pagina"),
) -> UserListResponse:
    """
    Restituisce la lista paginata degli utenti del realm (solo admin).

    Args:
        _admin: Claims admin iniettati dalla dipendenza require_admin.
        kc: Servizio Keycloak.
        search: Stringa di ricerca opzionale.
        first: Offset per la paginazione.
        max_count: Numero massimo di risultati.

    Returns:
        Lista utenti con conteggio totale.
    """
    kc_users = await kc.get_users(search=search, first=first, max_count=max_count)

    users = []
    for kc_user in kc_users:
        roles = await kc.get_user_roles(kc_user["id"])
        users.append(_map_keycloak_user(kc_user, roles))

    return UserListResponse(users=users, total=len(users))


# ── POST /api/v1/users/forgot-password — Reset password ───────────────────────
# IMPORTANTE: dichiarata PRIMA di /{id} per evitare che "forgot-password"
# venga interpretato come un {id} con metodo GET.

@router.post("/forgot-password", status_code=status.HTTP_204_NO_CONTENT)
async def forgot_password(
    body: ForgotPasswordRequest,
    kc: Annotated[KeycloakService, Depends(get_keycloak_service)],
) -> None:
    """
    Invia l'email di reset password all'indirizzo fornito (se esiste un account).

    Non espone se l'email è registrata o meno (anti email-enumeration).

    Args:
        body: Oggetto con il campo email.
        kc: Servizio Keycloak.
    """
    await kc.send_reset_password_email(body.email)


# ── GET /api/v1/users/{id} — Profilo utente ───────────────────────────────────

@router.get("/{user_id}", response_model=UserResponse)
async def get_user(
    user_id: str,
    current_user: Annotated[dict, Depends(get_current_user)],
    kc: Annotated[KeycloakService, Depends(get_keycloak_service)],
) -> UserResponse:
    """
    Restituisce il profilo di un utente.

    Un utente può leggere solo il proprio profilo. Un admin può leggere qualsiasi profilo.

    Args:
        user_id: UUID Keycloak dell'utente.
        current_user: Claims del token autenticato.
        kc: Servizio Keycloak.

    Returns:
        Profilo utente completo.

    Raises:
        HTTPException 403: Se l'utente tenta di accedere al profilo altrui senza essere admin.
        HTTPException 404: Se l'utente non esiste.
    """
    realm_roles: list[str] = current_user.get("realm_access", {}).get("roles", [])
    is_admin = "admin" in realm_roles
    is_self = current_user.get("sub") == user_id

    if not is_admin and not is_self:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Non hai i permessi per accedere a questo profilo.",
        )

    kc_user = await kc.get_user(user_id)
    roles = await kc.get_user_roles(user_id)
    return _map_keycloak_user(kc_user, roles)


# ── PUT /api/v1/users/{id} — Aggiornamento utente ─────────────────────────────

@router.put("/{user_id}", response_model=UserResponse)
async def update_user(
    user_id: str,
    body: UserUpdate,
    current_user: Annotated[dict, Depends(get_current_user)],
    kc: Annotated[KeycloakService, Depends(get_keycloak_service)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> UserResponse:
    """
    Aggiorna i dati del profilo utente.

    Solo il proprietario o un admin possono modificare il profilo.
    Il campo `enabled` è modificabile solo da un admin.

    Args:
        user_id: UUID Keycloak dell'utente da aggiornare.
        body: Campi da aggiornare (tutti opzionali).
        current_user: Claims del token autenticato.
        kc: Servizio Keycloak.
        settings: Configurazione applicazione per il webhook.

    Returns:
        Profilo aggiornato.

    Raises:
        HTTPException 403: Accesso non autorizzato o tentativo di modifica `enabled` senza admin.
        HTTPException 404: Utente non trovato.
    """
    realm_roles: list[str] = current_user.get("realm_access", {}).get("roles", [])
    is_admin = "admin" in realm_roles
    is_self = current_user.get("sub") == user_id

    if not is_admin and not is_self:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Non hai i permessi per modificare questo profilo.",
        )
    if body.enabled is not None and not is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo un admin può modificare lo stato enabled.",
        )

    kc_payload: dict = {}
    if body.first_name is not None:
        kc_payload["firstName"] = body.first_name
    if body.last_name is not None:
        kc_payload["lastName"] = body.last_name
    if body.email is not None:
        kc_payload["email"] = body.email
        kc_payload["emailVerified"] = False
    if body.enabled is not None:
        kc_payload["enabled"] = body.enabled

    if kc_payload:
        await kc.update_user(user_id, kc_payload)

    kc_user = await kc.get_user(user_id)
    roles = await kc.get_user_roles(user_id)

    notify_fields = {
        k: v for k, v in {
            "email": body.email,
            "first_name": body.first_name,
            "last_name": body.last_name,
            "is_active": body.enabled,
        }.items() if v is not None
    }
    if notify_fields:
        await notify_user_updated(settings, user_id, **notify_fields)

    return _map_keycloak_user(kc_user, roles)


# ── DELETE /api/v1/users/{id} — Cancellazione utente ─────────────────────────

@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(
    user_id: str,
    current_user: Annotated[dict, Depends(get_current_user)],
    kc: Annotated[KeycloakService, Depends(get_keycloak_service)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    """
    Elimina un utente dal realm Keycloak e notifica l'App Service.

    Solo il proprietario o un admin possono eliminare l'account.

    Args:
        user_id: UUID Keycloak dell'utente da eliminare.
        current_user: Claims del token autenticato.
        kc: Servizio Keycloak.
        settings: Configurazione per il webhook verso App Service.

    Raises:
        HTTPException 403: Accesso non autorizzato.
        HTTPException 404: Utente non trovato.
    """
    realm_roles: list[str] = current_user.get("realm_access", {}).get("roles", [])
    is_admin = "admin" in realm_roles
    is_self = current_user.get("sub") == user_id

    if not is_admin and not is_self:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Non hai i permessi per eliminare questo account.",
        )

    await kc.delete_user(user_id)
    await notify_user_deleted(settings, user_id)
