"""
Entry point dell'Auth Service.

Servizio FastAPI responsabile della gestione centralizzata degli utenti
e della validazione dei token OAuth2 per l'intero ecosistema travel-app.

Architettura:
    - Keycloak è l'Identity Provider (IdP): gestisce autenticazione e sessioni.
    - Auth Service è il layer applicativo sopra Keycloak: espone API RESTful
      per CRUD utenti e validazione token, usate da Next.js BFF e App Service.
    - La comunicazione con Keycloak avviene tramite Admin REST API
      usando le credenziali del service account `auth-service`.

Endpoints principali:
    POST   /api/v1/users              → Registrazione utente
    GET    /api/v1/users              → Lista utenti (admin)
    GET    /api/v1/users/{id}         → Profilo utente
    PUT    /api/v1/users/{id}         → Aggiornamento profilo
    DELETE /api/v1/users/{id}         → Eliminazione account
    POST   /api/v1/users/forgot-password → Reset password via email
    POST   /api/v1/auth/validate      → Token introspection
    POST   /api/v1/webhooks/keycloak-events → Ricezione eventi Keycloak
"""

import logging
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routes import auth, users, webhooks

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
    """
    Gestisce il ciclo di vita dell'applicazione FastAPI.

    All'avvio logga la configurazione attiva. Alla chiusura esegue
    il cleanup delle risorse (connessioni, pool, ecc.).

    Args:
        _app: Istanza FastAPI richiesta dalla firma del lifespan (non usata direttamente).
    """
    settings = get_settings()
    logger.info(
        "Auth Service avviato — Keycloak: %s, Realm: %s",
        settings.keycloak_url,
        settings.keycloak_realm,
    )
    yield
    logger.info("Auth Service in chiusura.")


app = FastAPI(
    title="Auth Service",
    description="Servizio di autenticazione centralizzata per travel-app.",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# ── CORS ──────────────────────────────────────────────────────────────────────
# In produzione limitare origins al dominio del frontend.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Router ────────────────────────────────────────────────────────────────────
app.include_router(users.router, prefix="/api/v1")
app.include_router(auth.router, prefix="/api/v1")
app.include_router(webhooks.router, prefix="/api/v1")


# ── Health check ──────────────────────────────────────────────────────────────
@app.get("/health", tags=["health"])
async def health() -> dict[str, str]:
    """
    Endpoint di health check per Docker e load balancer.

    Returns:
        Dizionario con status "ok".
    """
    return {"status": "ok"}
