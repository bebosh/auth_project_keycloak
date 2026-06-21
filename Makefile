.PHONY: help start-infra stop-infra start-app stop-app start-all stop-all \
        logs-infra logs-app logs-all ps migrate migrate-generate migrate-down clean

COMPOSE_INFRA = docker compose -f docker-compose.infra.yml --env-file .env
COMPOSE_APP   = docker compose -f docker-compose.app.yml   --env-file .env

# ─── Help ─────────────────────────────────────────────────────────────────────
help:
	@echo ""
	@echo "  make start-infra   Avvia Keycloak, Keycloak DB e MailHog"
	@echo "  make stop-infra    Ferma infrastruttura auth"
	@echo "  make start-app     Avvia App DB (+ servizi app quando disponibili)"
	@echo "  make stop-app      Ferma servizi app"
	@echo "  make start-all          Avvia tutto"
	@echo "  make stop-all           Ferma tutto"
	@echo "  make logs-infra         Tail log infrastruttura"
	@echo "  make logs-app           Tail log app"
	@echo "  make logs-all           Tail tutti i log"
	@echo "  make ps                 Stato container"
	@echo "  make migrate            Applica migrazioni Alembic (upgrade head)"
	@echo "  make migrate-generate   Genera nuova migrazione Alembic"
	@echo "  make migrate-down       Rollback ultima migrazione"
	@echo "  make clean              Rimuove container e volumi (DISTRUTTIVO)"
	@echo ""
	@echo "  URL utili dopo start-infra:"
	@echo "    Keycloak Admin:  http://localhost:8080  (admin / vedi .env KC_ADMIN_PASSWORD)"
	@echo "    MailHog UI:      http://localhost:8025"
	@echo ""

# ─── Infrastruttura ───────────────────────────────────────────────────────────
start-infra:
	$(COMPOSE_INFRA) up -d
	@echo ""
	@echo "  → Keycloak (avvio ~60s): http://localhost:8080"
	@echo "  → MailHog:               http://localhost:8025"
	@echo ""
	@echo "  Attendi che Keycloak sia healthy prima di avviare i servizi app."
	@echo "  Controlla con: make ps"

stop-infra:
	$(COMPOSE_INFRA) down

logs-infra:
	$(COMPOSE_INFRA) logs -f

# ─── Servizi App ──────────────────────────────────────────────────────────────
start-app:
	$(COMPOSE_APP) up -d

stop-app:
	$(COMPOSE_APP) down

logs-app:
	$(COMPOSE_APP) logs -f

# ─── Tutto ────────────────────────────────────────────────────────────────────
start-all: start-infra start-app

stop-all: stop-app stop-infra

logs-all:
	$(COMPOSE_INFRA) logs -f &
	$(COMPOSE_APP) logs -f

# ─── Migrazioni DB ────────────────────────────────────────────────────────────
migrate:
	docker exec app-service alembic upgrade head

migrate-generate:
	@read -p "Nome migrazione: " name; \
	docker exec app-service alembic revision --autogenerate -m "$$name"

migrate-down:
	docker exec app-service alembic downgrade -1

# ─── Stato ────────────────────────────────────────────────────────────────────
ps:
	@echo "\n── Infra ──────────────────────────────────────────────"
	@$(COMPOSE_INFRA) ps
	@echo "\n── App ────────────────────────────────────────────────"
	@$(COMPOSE_APP) ps

# ─── Pulizia (DISTRUTTIVO) ────────────────────────────────────────────────────
clean:
	@echo "ATTENZIONE: questo rimuove container E volumi (dati persi)."
	@read -p "Confermi? [y/N] " yn; [ "$$yn" = "y" ] || exit 1
	$(COMPOSE_INFRA) down -v
	$(COMPOSE_APP) down -v
