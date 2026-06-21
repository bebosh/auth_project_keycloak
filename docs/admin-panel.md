# Pannello Admin

Il pannello admin è integrato nel frontend Next.js sotto `/admin/*` e richiede il ruolo **`admin`** in Keycloak. La logica di business (CRUD utenti) è estratta nell'Auth SDK per mantenere il codice estraibile come pacchetto npm.

---

## Protezione a doppio livello

### Livello 1: Middleware Next.js

`src/middleware.ts` intercetta ogni request verso `/admin/*`:

```
Request /admin/users
  │
  ├─ Verifica access_token (presente e non scaduto)
  ├─ Se scaduto → refresh inline tramite Keycloak
  └─ Se nessun token → redirect /login?returnTo=/admin/users
```

Il middleware NON verifica il ruolo `admin`: garantisce solo che l'utente sia **autenticato**.

### Livello 2: BFF API Routes

Ogni route `/api/admin/*` verifica esplicitamente il ruolo prima di inviare la request al backend:

```typescript
// src/app/api/admin/users/route.ts
const session = getSession(cookies());
if (!session) return 401;
if (!session.roles.includes('admin')) return 403;
// → forward to Auth Service
```

### Livello 3: Auth Service

L'Auth Service verifica il ruolo `admin` nel JWT per ogni operazione admin:

```python
# auth-service/app/dependencies.py
async def require_admin(current_user: dict) -> dict:
    realm_roles = current_user.get("realm_access", {}).get("roles", [])
    if "admin" not in realm_roles:
        raise HTTPException(403)
    return current_user
```

---

## Route admin

| Route UI | Componente | Descrizione |
|----------|------------|-------------|
| `/admin` | Redirect → `/admin/users` | |
| `/admin/users` | `UserList` | DataGrid con ricerca e paginazione |
| `/admin/users/new` | `UserForm (create)` | Crea utente manualmente |
| `/admin/users/[id]` | `UserForm (edit)` | Modifica, disabilita/riattiva |

| BFF Route | Metodo | Backend |
|-----------|--------|---------|
| `/api/admin/users` | GET | Auth Service `GET /api/v1/users` |
| `/api/admin/users` | POST | Auth Service `POST /api/v1/users` |
| `/api/admin/users/[id]` | GET | Auth Service `GET /api/v1/users/{id}` |
| `/api/admin/users/[id]` | PUT | Auth Service `PUT /api/v1/users/{id}` |
| `/api/admin/users/[id]` | DELETE | Auth Service `DELETE /api/v1/users/{id}` |

---

## Hook TanStack Query

La logica admin è in `src/lib/auth/next/adminHooks.ts` (parte dell'Auth SDK):

```typescript
import {
  useUsers,
  useUser,
  useCreateUser,
  useUpdateUser,
  useDeleteUser,
} from '@/lib/auth/next';

// Lista con ricerca e paginazione
const { data, isLoading } = useUsers({ search: 'mario', first: 0, maxCount: 20 });

// Singolo utente
const { data: user } = useUser(userId);

// Mutations
const { mutateAsync: createUser } = useCreateUser();
const { mutateAsync: updateUser } = useUpdateUser();
const { mutateAsync: deleteUser } = useDeleteUser();
```

Tutti gli hook invalidano automaticamente la cache dopo le mutation.

---

## AdminClient (auth-core)

La comunicazione con l'Auth Service Admin API è incapsulata in `AdminClient`:

```typescript
// src/lib/auth/core/adminClient.ts
const admin = new AdminClient('http://auth-service:8000');

// Tutti i metodi richiedono l'access token (Bearer)
const users = await admin.listUsers(accessToken, { search: 'mario' });
const user = await admin.getUser(accessToken, userId);
const created = await admin.createUser(accessToken, {
  email, username, first_name, last_name, password,
});
await admin.updateUser(accessToken, userId, { enabled: false });
await admin.deleteUser(accessToken, userId);
```

---

## Assegnazione ruolo admin

Il ruolo `admin` si assegna tramite:

1. **Keycloak Admin Console** (`http://localhost:8080`):
   - Admin → Realm `travel-app` → Users → seleziona utente → Role Mappings → `admin`

2. **API Auth Service** (PUT `/api/v1/users/{id}`):
   ```json
   { "roles": ["user", "admin"] }
   ```

3. **Realm export** (`keycloak/realm-export.json`): il ruolo `user` è assegnato di default a tutti i nuovi utenti.

---

## Visibilità link Admin in Navbar

Il link `/admin` nella Navbar è visibile solo se `user.isAdmin === true`:

```typescript
// components/layout/Navbar.tsx
{user?.isAdmin && (
  <Button component={NextLink} href="/admin">Admin</Button>
)}
```

`isAdmin` è derivato da `user.roles.includes('admin')` nell'`AuthProvider` dopo aver chiamato `/api/auth/me`.

---

## Operazioni disponibili

| Operazione | Descrizione | Note |
|-----------|-------------|------|
| Lista utenti | Tutti gli utenti del realm con ricerca | Paginazione server-side |
| Crea utente | Registrazione manuale senza email verification | Admin bypass |
| Modifica utente | Nome, cognome, email | Password reset via forgot-password |
| Disabilita/Riabilita | `enabled: false/true` | Account bloccato ma dati preservati |
| Elimina utente | Eliminazione permanente da Keycloak | Soft-delete nell'App Service (is_active=false) |
