# Flusso CRUD Itinerari e Tappe

Documento del flusso dati dal frontend al database per la gestione degli itinerari di viaggio.

---

## Architettura

```
Browser (React)
  │ fetch('/api/itineraries')
  │
Next.js BFF (API Routes)
  │ Authorization: Bearer <access_token> (dal cookie)
  │
App Service (FastAPI :8001)
  │ verifica JWT via Keycloak introspection
  │ filtra per user_id (UUID dal token)
  │
PostgreSQL (app-db)
  tabelle: itineraries, stops
```

Il **BFF** (Backend For Frontend) aggiunge il token Bearer server-side, così il browser non vede mai il token JWT.

---

## Schema Database

```sql
-- itineraries
id          SERIAL PRIMARY KEY
user_id     UUID                          -- UUID Keycloak (claim sub)
title       TEXT NOT NULL
description TEXT
start_date  DATE
end_date    DATE
status      TEXT  -- 'draft' | 'published' | 'archived'
created_at  TIMESTAMP
updated_at  TIMESTAMP

-- stops
id            SERIAL PRIMARY KEY
itinerary_id  INT REFERENCES itineraries(id) ON DELETE CASCADE
location_name TEXT NOT NULL
address       TEXT
latitude      DECIMAL(10,8)
longitude     DECIMAL(11,8)
stop_date     DATE
stop_order    INT NOT NULL
notes         TEXT
created_at    TIMESTAMP
updated_at    TIMESTAMP
```

---

## CRUD Itinerari

### Lista itinerari

```
GET /api/itineraries?status=draft

BFF → GET http://app-service:8001/api/v1/itineraries?status=draft
      Authorization: Bearer <JWT>

App Service:
  SELECT * FROM itineraries
  WHERE user_id = '<sub from JWT>'
    AND (status = :status OR :status IS NULL)
  ORDER BY updated_at DESC

Response: { items: [...], total: N }
```

Hook React:
```typescript
const { data, isLoading } = useItineraries('draft');
// data.items: Itinerary[]
// data.total: number
```

### Crea itinerario

```
POST /api/itineraries
Body: { title, description?, start_date?, end_date?, status: 'draft' }

BFF → POST http://app-service:8001/api/v1/itineraries
      Authorization: Bearer <JWT>

App Service:
  INSERT INTO itineraries (user_id, title, ...) VALUES ('<sub>', ...)
  RETURNING *

Response: Itinerary (201 Created)
```

Hook React:
```typescript
const { mutateAsync: create } = useCreateItinerary();
const itinerary = await create({ title: 'Toscana 2024', status: 'draft' });
router.push(`/dashboard/itineraries/${itinerary.id}`);
```

### Dettaglio itinerario (con tappe)

```
GET /api/itineraries/42

BFF → GET http://app-service:8001/api/v1/itineraries/42
      Authorization: Bearer <JWT>

App Service:
  SELECT * FROM itineraries WHERE id = 42
  -- SQLAlchemy selectinload(Itinerary.stops) → carica tappe in query separata
  -- Verifica user_id == sub dal JWT (403 se mismatch)

Response: Itinerary con stops[]
```

### Aggiorna itinerario

```
PUT /api/itineraries/42
Body: { title?, description?, start_date?, end_date?, status? }

App Service: UPDATE itineraries SET ... WHERE id = 42 AND user_id = '<sub>'
```

### Elimina itinerario

```
DELETE /api/itineraries/42

App Service: DELETE FROM itineraries WHERE id = 42 AND user_id = '<sub>'
-- Le stops vengono eliminate in cascade (ON DELETE CASCADE)
```

---

## CRUD Tappe

### Aggiungi tappa

```
POST /api/itineraries/42/stops
Body: {
  location_name: "Firenze",
  address: "Piazza del Duomo",
  latitude: 43.7731,
  longitude: 11.2559,
  stop_date: "2024-06-15",
  stop_order: 1,
  notes: "Visita al Duomo"
}

BFF → POST http://app-service:8001/api/v1/itineraries/42/stops

App Service:
  -- Verifica proprietà itinerario
  SELECT * FROM itineraries WHERE id = 42 AND user_id = '<sub>'
  -- Inserisce tappa
  INSERT INTO stops (itinerary_id, location_name, ...) VALUES (42, ...)
```

Hook React:
```typescript
const { mutateAsync: addStop } = useAddStop();
await addStop({ itineraryId: 42, payload: { location_name: 'Firenze', ... } });
// → invalida automaticamente la query del dettaglio itinerario
```

### Aggiorna tappa

```
PUT /api/itineraries/42/stops/7
Body: { location_name?, address?, stop_order?, ... }

App Service: UPDATE stops SET ... WHERE id = 7 AND itinerary_id = 42
             (con verifica ownership dell'itinerario)
```

### Elimina tappa

```
DELETE /api/itineraries/42/stops/7
Response: 204 No Content
```

---

## Filtro per stato

La pagina dashboard supporta filtro per stato tramite tab:

```typescript
// ItineraryList.tsx
const [filter, setFilter] = useState<'all' | ItineraryStatus>('all');
const { data } = useItineraries(filter === 'all' ? undefined : filter);
```

I tab disponibili: **Tutti** | **Bozze** | **Pubblicati** | **Archiviati**

---

## Validazione Zod (client + server)

**Client** (`src/lib/schemas/index.ts`):
```typescript
const itinerarySchema = z.object({
  title: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
  start_date: z.string().nullable().optional(),
  end_date: z.string().nullable().optional(),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
});

const stopSchema = z.object({
  location_name: z.string().min(1),
  address: z.string().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  stop_date: z.string().nullable().optional(),
  stop_order: z.number().int().min(1),
  notes: z.string().max(1000).optional(),
});
```

**Server** (App Service — Pydantic):
```python
class ItineraryCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    status: ItineraryStatus = ItineraryStatus.draft
```

---

## Ownership e sicurezza

L'App Service verifica sempre che l'itinerario appartenga all'utente corrente:

```python
# app-service/app/routes/itineraries.py
async def _get_owned_itinerary(itinerary_id, user_uuid, db):
    itinerary = await db.scalar(
        select(Itinerary)
        .options(selectinload(Itinerary.stops))
        .where(Itinerary.id == itinerary_id)
    )
    if itinerary is None:
        raise HTTPException(404)
    if itinerary.user_id != user_uuid:
        raise HTTPException(403)  # non rivela l'esistenza dell'itinerario
    return itinerary
```

Il `user_uuid` è estratto dal JWT (`sub` claim) — mai dal body della request.

---

## Invalidazione cache TanStack Query

Gli hook usano una **query key factory** per invalidazioni precise:

```typescript
const itineraryKeys = {
  all: ['itineraries'],
  list: (status?) => ['itineraries', 'list', status],
  detail: (id) => ['itineraries', 'detail', id],
};

// Dopo createItinerary → invalida tutte le liste
// Dopo updateItinerary → aggiorna il dettaglio + invalida le liste
// Dopo deleteItinerary → rimuove il dettaglio + invalida le liste
// Dopo addStop/updateStop/deleteStop → invalida solo il dettaglio
```
