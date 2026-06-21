# Sincronizzazione Utenti via Webhook

Il sistema mantiene una copia locale degli utenti nell'**App Service** (PostgreSQL) sincronizzata con **Keycloak** tramite webhook HTTP. Questo permette all'App Service di fare JOIN tra utenti e itinerari senza chiamare Keycloak ad ogni request.

---

## Flusso di sincronizzazione

```
Admin/User         Auth Service           Keycloak         App Service
    │                    │                    │                  │
    │── POST /api/v1/users ──►│                    │                  │
    │  (registrazione)   │── create user ────►│                  │
    │                    │◄─ { id, email, ...}│                  │
    │                    │                    │                  │
    │                    │── POST /api/v1/webhooks/users ───────►│
    │                    │   { event: "user.created",           │
    │                    │     user_id: "uuid",                 │
    │                    │     email, username, ... }           │
    │                    │◄─ 200 OK ─────────────────────────────│
    │◄─ 201 Created ──────│                    │                  │
```

---

## Eventi webhook

L'Auth Service invia all'App Service i seguenti eventi:

| Evento | Trigger | Payload |
|--------|---------|---------|
| `user.created` | POST /api/v1/users (registrazione) | user_id, email, username, first_name, last_name |
| `user.updated` | PUT /api/v1/users/{id} | user_id, campi aggiornati |
| `user.deleted` | DELETE /api/v1/users/{id} | user_id |

### Payload webhook

```json
{
  "event": "user.created",
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "mario@example.com",
  "username": "mario_rossi",
  "first_name": "Mario",
  "last_name": "Rossi",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

---

## Sicurezza webhook

Il webhook è autenticato tramite **shared secret** (`WEBHOOK_SECRET` in `.env`):

```
POST /api/v1/webhooks/users
X-Webhook-Secret: <WEBHOOK_SECRET>
Content-Type: application/json
```

L'App Service verifica il secret prima di processare l'evento. Request senza secret o con secret errato ricevono `403 Forbidden`.

---

## Schema tabella `users` (App Service)

```sql
CREATE TABLE users (
  id           SERIAL PRIMARY KEY,
  keycloak_uuid UUID UNIQUE NOT NULL,  -- FK logica verso Keycloak
  email        TEXT,
  first_name   TEXT,
  last_name    TEXT,
  username     TEXT,
  is_active    BOOLEAN DEFAULT true,
  created_at   TIMESTAMP DEFAULT NOW(),
  updated_at   TIMESTAMP DEFAULT NOW()
);
```

Il campo `keycloak_uuid` è la chiave di correlazione tra i due sistemi.

---

## App Service: endpoint webhook

```
POST /api/v1/webhooks/users
```

Handler in `app-service/app/routes/webhooks.py`:

```python
@router.post("/webhooks/users")
async def sync_user(event: UserWebhookEvent, db: AsyncSession):
    match event.event:
        case "user.created":
            await user_service.create_or_update(db, event)
        case "user.updated":
            await user_service.update(db, event)
        case "user.deleted":
            await user_service.deactivate(db, event.user_id)
```

---

## Idempotenza

Il webhook `user.created` usa **upsert**: se l'utente esiste già (es. retry), aggiorna i dati invece di creare un duplicato. Il campo `keycloak_uuid` è UNIQUE, quindi il DB garantisce idempotenza.

---

## Keycloak Events (futuro)

Oltre al webhook esplicito dall'Auth Service, è possibile configurare Keycloak per inviare eventi direttamente tramite **Event Listener SPI**:

```
POST /api/v1/webhooks/keycloak-events
(gestito da auth-service/app/routes/webhooks.py)
```

Questo coprirebbe eventi come il reset password diretto da Keycloak Admin Console, senza passare dall'Auth Service. L'endpoint è già presente ma attualmente non è la via principale di sincronizzazione.

---

## Flusso delete (cascade)

```
Admin → DELETE /api/admin/users/{id}
  → BFF → Auth Service DELETE /api/v1/users/{id}
  → Auth Service: delete da Keycloak
  → Auth Service: POST webhook user.deleted → App Service
  → App Service: is_active = false (soft delete)
     (gli itinerari rimangono nel DB ma non sono accessibili)
```

Il soft delete preserva i dati storici degli itinerari pur rendendo l'utente inattivo.
