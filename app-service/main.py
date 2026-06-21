"""
Entry point dell'App Service.

Servizio FastAPI che gestisce la logica applicativa di travel-app:
itinerari, tappe e profilo utente. La validazione dei token OAuth2
è delegata all'Auth Service; la persistenza avviene su PostgreSQL
tramite SQLAlchemy 2.0 async.

Architettura:
    - App Service NON comunica direttamente con Keycloak.
    - Ogni request autenticata porta un Bearer token che viene validato
      chiamando Auth Service /api/v1/auth/validate.
    - Gli utenti vengono sincronizzati dal webhook Auth Service → App Service.
    - Le migrazioni DB sono gestite da Alembic: `alembic upgrade head`.

Endpoints principali:
    GET    /api/v1/itineraries               → Lista itinerari utente
    POST   /api/v1/itineraries               → Crea itinerario + tappe
    GET    /api/v1/itineraries/{id}          → Dettaglio itinerario
    PUT    /api/v1/itineraries/{id}          → Aggiorna itinerario
    DELETE /api/v1/itineraries/{id}          → Elimina itinerario
    POST   /api/v1/itineraries/{id}/stops    → Aggiungi tappa
    PUT    /api/v1/itineraries/{id}/stops/{stop_id} → Aggiorna tappa
    DELETE /api/v1/itineraries/{id}/stops/{stop_id} → Elimina tappa
    GET    /api/v1/users/me                  → Profilo utente (read-only)
    POST   /api/v1/webhooks/users            → Sync utente da Auth Service
"""

import logging
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routes import itineraries, users, webhooks

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
    """
    Gestisce il ciclo di vita dell'App Service.

    All'avvio logga la configurazione attiva.
    Le migrazioni Alembic vanno eseguite separatamente prima dell'avvio
    tramite `alembic upgrade head` (target Makefile: make migrate).

    Args:
        _app: Istanza FastAPI richiesta dalla firma del lifespan.
    """
    settings = get_settings()
    logger.info(
        "App Service avviato — DB: %s, Auth Service: %s",
        settings.database_url.split("@")[-1],  # Logga solo host/db, non le credenziali
        settings.auth_service_url,
    )
    yield
    logger.info("App Service in chiusura.")


app = FastAPI(
    title="App Service",
    description="Servizio applicativo travel-app: itinerari, tappe, profilo utente.",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# ── CORS ──────────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Router ────────────────────────────────────────────────────────────────────
app.include_router(itineraries.router, prefix="/api/v1")
app.include_router(users.router, prefix="/api/v1")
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
