# Travel App — Sistema di Autenticazione Centralizzata

Sistema fullstack dimostrativo di autenticazione centralizzata multi-applicazione con **Auth SDK estraibile come pacchetto npm**, OAuth2 + PKCE e pannello admin integrato.

---

## Stack

| Layer | Tecnologia |
|-------|-----------|
| Frontend | Next.js 14 (App Router) + TypeScript strict + Material UI 5 |
| Auth SDK | Vanilla TS (auth-core) + adapter Next.js (auth-next) |
| Auth Service | FastAPI 0.111 + python-keycloak |
| App Service | FastAPI 0.111 + SQLAlchemy 2.0 async + Alembic |
| Identity Provider | Keycloak 25 (Quarkus) |
| Database | PostgreSQL 16 |
| Dev email | MailHog |

---

## Prerequisiti

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) ≥ 25
- [Docker Compose](https://docs.docker.com/compose/) v2 (incluso in Docker Desktop)
- [Node.js](https://nodejs.org/) ≥ 20 (solo per sviluppo locale frontend)
- [Make](https://www.gnu.org/software/make/) (su macOS: `xcode-select --install`)

---

## Avvio rapido

### 1. Variabili d'ambiente

```bash
cp .env.example .env   # oppure rinomina il file .env esistente
```

Il file `.env` contiene i segreti per lo sviluppo locale (già precompilato):

```env
KC_DB_PASSWORD=keycloak_db_pass
KC_ADMIN_PASSWORD=admin
AUTH_SERVICE_CLIENT_SECRET=auth-service-secret
WEBHOOK_SECRET=webhook-secret-dev
APP_DB_NAME=app_db
APP_DB_USER=app_user
APP_DB_PASSWORD=app_db_pass
```

### 2. Avvio infrastruttura (Keycloak + DB + MailHog)

```bash
make start-infra
```

Attendi che Keycloak sia pronto (~30-60 secondi):

```bash
make logs-infra  # segui i log; pronto quando vedi "Keycloak 25.x.x on JVM started"
```

### 3. Import del realm Keycloak

Al primo avvio il realm `travel-app` viene importato automaticamente tramite il volume:

```yaml
volumes:
  - ./keycloak/realm-export.json:/opt/keycloak/data/import/realm-export.json
```

Verifica: apri `http://localhost:8080` → Admin Console (admin/admin) → realm `travel-app` deve essere presente.

### 4. Avvio servizi applicativi

```bash
make start-app
```

Attendi che le migrazioni Alembic vengano eseguite:

```bash
make logs-app   # cerca "INFO  [alembic.runtime.migration] Running upgrade"
```

### 5. Frontend (sviluppo locale)

```bash
cd frontend
npm install
npm run dev
```

Oppure con Docker (produzione):

```bash
docker compose -f docker-compose.app.yml up frontend
```

---

## Avvio completo (tutto in una volta)

```bash
make start-all
```

Equivale a `start-infra` + `start-app` in sequenza.

---

## URL dei servizi

| Servizio | URL | Credenziali |
|----------|-----|-------------|
| Frontend | http://localhost:3000 | — |
| Auth Service | http://localhost:8000/docs | — |
| App Service | http://localhost:8001/docs | — |
| Keycloak Admin | http://localhost:8080 | admin / admin |
| MailHog | http://localhost:8025 | — |

---

## Comandi Make

```bash
make start-infra       # Keycloak + keycloak-db + MailHog
make stop-infra        # ferma infrastruttura
make start-app         # auth-service + app-service + app-db
make stop-app          # ferma servizi applicativi
make start-all         # tutto insieme
make stop-all          # ferma tutto
make logs-infra        # log infrastruttura (follow)
make logs-app          # log servizi applicativi (follow)
make logs-all          # tutti i log (follow)
make ps                # stato container
make migrate           # esegui migrazioni Alembic
make migrate-generate  # genera nuova migrazione (MSG=<nome>)
make migrate-down      # rollback ultima migrazione
make clean             # rimuove container + volumi (reset completo)
```

---

## Primo utente admin

Dopo il primo avvio, crea un utente admin tramite Keycloak Admin Console:

1. Apri `http://localhost:8080` → Admin Console → realm `travel-app`
2. Users → Add user → compila email, username
3. Credentials → Set Password (disabilita "Temporary")
4. Role Mappings → Assign Role → `admin`

Oppure registrati normalmente su `http://localhost:3000/register` e poi assegna il ruolo admin da Keycloak.

---

## Sviluppo

### Reset database

```bash
make clean           # rimuove tutti i volumi
make start-all       # riparte da zero
```

### Nuova migrazione Alembic

```bash
make migrate-generate MSG="add_column_to_itineraries"
# oppure direttamente:
docker compose -f docker-compose.app.yml exec app-service alembic revision --autogenerate -m "..."
```

### Type check frontend

```bash
cd frontend && npm run type-check
```

### Linting frontend

```bash
cd frontend && npm run lint
```

---

## Architettura

```
┌──────────────────────────────────────────────────────────────────┐
│  Docker Network: auth-network                                    │
│  ┌──────────────┐    ┌──────────────────┐    ┌────────────────┐ │
│  │  Keycloak    │◄──►│  Auth Service    │◄──►│  Keycloak DB   │ │
│  │  :8080       │    │  FastAPI :8000   │    │  PostgreSQL    │ │
│  └──────────────┘    └──────────────────┘    └────────────────┘ │
└──────────────────────────────────────────────────────────────────┘
                               │ Webhook + Bridge
┌──────────────────────────────────────────────────────────────────┐
│  Docker Network: app-network                                     │
│  ┌──────────────┐    ┌──────────────────┐    ┌────────────────┐ │
│  │  Next.js 14  │◄──►│  App Service     │◄──►│  App DB        │ │
│  │  :3000       │    │  FastAPI :8001   │    │  PostgreSQL    │ │
│  └──────────────┘    └──────────────────┘    └────────────────┘ │
└──────────────────────────────────────────────────────────────────┘
```

### Flussi principali

- **Login**: Next.js genera PKCE → redirect Keycloak → callback → token in HTTP-only cookies
- **API calls**: Browser → Next.js BFF → Backend Service (Bearer token aggiunto server-side)
- **Refresh**: Middleware + AuthProvider rilevano scadenza e rinnovano il token silenziosamente
- **Sync utenti**: Auth Service notifica App Service via webhook su ogni CRUD utente

---

## Documentazione

| File | Contenuto |
|------|-----------|
| [docs/auth-flow.md](docs/auth-flow.md) | Flusso OAuth2+PKCE end-to-end con diagrammi |
| [docs/auth-sdk.md](docs/auth-sdk.md) | Architettura Auth SDK, utilizzo, estrazione npm |
| [docs/user-sync.md](docs/user-sync.md) | Flusso webhook sincronizzazione utenti |
| [docs/admin-panel.md](docs/admin-panel.md) | Pannello admin, ruoli, protezione route |
| [docs/itineraries-flow.md](docs/itineraries-flow.md) | CRUD itinerari e tappe dal FE al DB |

---

## Struttura progetto

```
progetto_auth/
├── .env                        # segreti sviluppo (non committare in produzione)
├── Makefile                    # comandi di gestione
├── docker-compose.infra.yml    # Keycloak + DB + MailHog
├── docker-compose.app.yml      # Auth Service + App Service + App DB + Frontend
├── keycloak/
│   └── realm-export.json       # configurazione realm travel-app
├── auth-service/               # FastAPI — gestione utenti e token
├── app-service/                # FastAPI — itinerari e tappe
├── frontend/                   # Next.js 14 App Router
│   └── src/
│       ├── lib/auth/
│       │   ├── core/           # Auth SDK core (estraibile npm)
│       │   └── next/           # Auth adapter Next.js
│       ├── app/                # pagine e API routes BFF
│       ├── components/         # componenti MUI
│       └── hooks/              # hook TanStack Query
└── docs/                       # documentazione tecnica
```

---

## Problemi comuni

### Keycloak non risponde

```bash
make logs-infra   # controlla i log
# Se "ERROR  Error obtaining the lock": database non pronto, riavvia
docker compose -f docker-compose.infra.yml restart keycloak
```

### "Token exchange failed" nel callback

Assicurati che il realm `travel-app` sia importato correttamente e che il client `travel-app` abbia PKCE abilitato (verificabile in Keycloak Admin → Clients → travel-app → Settings → Advanced → Proof Key for Code Exchange Code Challenge Method: S256).

### Migrazioni non eseguite

```bash
make migrate
# oppure
docker compose -f docker-compose.app.yml exec app-service alembic upgrade head
```

### Frontend CORS errors

Assicurati che `NEXT_PUBLIC_KEYCLOAK_URL` in `frontend/.env.local` punti a `http://localhost:8080` (non all'indirizzo interno Docker).
