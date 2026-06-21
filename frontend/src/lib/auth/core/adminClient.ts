/**
 * @fileoverview Client per le operazioni amministrative sugli utenti.
 *
 * Fornisce un'interfaccia tipizzata per le chiamate all'Auth Service Admin API
 * (CRUD utenti, lista con paginazione). Questo modulo fa parte del pacchetto
 * estraibile auth-core: la logica admin è framework-agnostic e può essere usata
 * in qualsiasi contesto che abbia accesso all'access token e a `fetch`.
 *
 * Le API admin richiedono che l'utente autenticato abbia il ruolo Keycloak `admin`.
 * La verifica del ruolo avviene lato Auth Service: un token senza ruolo admin
 * riceverà una risposta 403.
 *
 * @see docs/admin-panel.md
 */

import {
  AdminApiError,
  type CreateUserPayload,
  type UpdateUserPayload,
  type UserListResponse,
  type UserResponse,
} from './types';

/**
 * Client per il pannello amministrativo — CRUD utenti tramite Auth Service.
 *
 * Tutte le operazioni richiedono un `accessToken` valido con ruolo `admin`.
 * Il client non gestisce internamente l'autenticazione: il token deve essere
 * fornito dal chiamante (Next.js adapter, hooks, o API route).
 *
 * @example
 * const admin = new AdminClient('http://auth-service:8000');
 *
 * // In un Server Component o API Route:
 * const session = await getSession();
 * const users = await admin.listUsers(session.accessToken);
 */
export class AdminClient {
  /**
   * @param authServiceUrl - URL base dell'Auth Service (senza trailing slash).
   *   Es: `http://auth-service:8000` (Docker interno) o `http://localhost:8000` (dev locale).
   */
  constructor(private readonly authServiceUrl: string) {}

  // ── Lista utenti ──────────────────────────────────────────────────────────

  /**
   * Recupera la lista paginata degli utenti del realm (solo admin).
   *
   * @param accessToken - Token JWT dell'utente admin autenticato.
   * @param params.search - Filtra per email, username o nome (opzionale).
   * @param params.first - Offset per la paginazione (default 0).
   * @param params.maxCount - Numero massimo di risultati (default 50, max 200).
   * @returns Promise con la lista utenti e il conteggio totale.
   * @throws {@link AdminApiError} Se la risposta non è 2xx (es. 403 se non admin).
   *
   * @example
   * const { users, total } = await admin.listUsers(token, { search: 'mario', first: 0, maxCount: 20 });
   */
  async listUsers(
    accessToken: string,
    params?: { search?: string; first?: number; maxCount?: number },
  ): Promise<UserListResponse> {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.first !== undefined) qs.set('first', String(params.first));
    if (params?.maxCount !== undefined) qs.set('max_count', String(params.maxCount));

    const query = qs.toString() ? `?${qs.toString()}` : '';
    return this._request<UserListResponse>(`/api/v1/users${query}`, { method: 'GET' }, accessToken);
  }

  // ── Singolo utente ────────────────────────────────────────────────────────

  /**
   * Recupera il profilo di un utente specifico tramite il suo UUID Keycloak.
   *
   * @param accessToken - Token JWT dell'utente admin autenticato.
   * @param userId - UUID Keycloak dell'utente da recuperare.
   * @returns Promise con il profilo utente completo.
   * @throws {@link AdminApiError} 404 se l'utente non esiste, 403 se non admin.
   *
   * @example
   * const user = await admin.getUser(token, '550e8400-e29b-41d4-a716-446655440000');
   */
  async getUser(accessToken: string, userId: string): Promise<UserResponse> {
    return this._request<UserResponse>(`/api/v1/users/${userId}`, { method: 'GET' }, accessToken);
  }

  // ── Creazione utente ──────────────────────────────────────────────────────

  /**
   * Crea un nuovo utente nel realm Keycloak tramite Auth Service.
   *
   * L'Auth Service crea l'utente in Keycloak, invia l'email di verifica
   * e notifica l'App Service per la sincronizzazione.
   *
   * @param accessToken - Token JWT dell'utente admin autenticato.
   * @param payload - Dati del nuovo utente (email, username, password, nome, cognome).
   * @returns Promise con il profilo del nuovo utente.
   * @throws {@link AdminApiError} 409 se email o username già esistono.
   *
   * @example
   * const newUser = await admin.createUser(token, {
   *   email: 'nuovo@example.com',
   *   username: 'nuovo_utente',
   *   first_name: 'Nuovo',
   *   last_name: 'Utente',
   *   password: 'Passw0rd!',
   * });
   */
  async createUser(accessToken: string, payload: CreateUserPayload): Promise<UserResponse> {
    return this._request<UserResponse>(
      '/api/v1/users',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      accessToken,
    );
  }

  // ── Aggiornamento utente ──────────────────────────────────────────────────

  /**
   * Aggiorna i dati di un utente esistente.
   *
   * Solo i campi presenti nel payload vengono aggiornati (PATCH semantics).
   * Il campo `enabled` è modificabile solo tramite questo metodo (admin only).
   *
   * @param accessToken - Token JWT dell'utente admin autenticato.
   * @param userId - UUID Keycloak dell'utente da aggiornare.
   * @param payload - Campi da aggiornare (tutti opzionali).
   * @returns Promise con il profilo utente aggiornato.
   * @throws {@link AdminApiError} 404 se l'utente non esiste.
   *
   * @example
   * // Disabilita un account
   * await admin.updateUser(token, userId, { enabled: false });
   */
  async updateUser(
    accessToken: string,
    userId: string,
    payload: UpdateUserPayload,
  ): Promise<UserResponse> {
    return this._request<UserResponse>(
      `/api/v1/users/${userId}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      accessToken,
    );
  }

  // ── Eliminazione utente ───────────────────────────────────────────────────

  /**
   * Elimina permanentemente un utente dal realm Keycloak.
   *
   * L'operazione è irreversibile. L'Auth Service notifica l'App Service
   * tramite webhook per rimuovere i dati locali (itinerari inclusi, cascade).
   *
   * @param accessToken - Token JWT dell'utente admin autenticato.
   * @param userId - UUID Keycloak dell'utente da eliminare.
   * @returns Promise<void> (204 No Content).
   * @throws {@link AdminApiError} 404 se l'utente non esiste.
   *
   * @example
   * await admin.deleteUser(token, userId);
   */
  async deleteUser(accessToken: string, userId: string): Promise<void> {
    return this._request<void>(
      `/api/v1/users/${userId}`,
      { method: 'DELETE' },
      accessToken,
    );
  }

  // ── Privati ───────────────────────────────────────────────────────────────

  /**
   * Esegue una request HTTP autenticata verso l'Auth Service.
   *
   * Aggiunge automaticamente `Content-Type: application/json` e il header
   * `Authorization: Bearer <token>`. Gestisce le risposte 204 (no body) e
   * converte le risposte di errore in {@link AdminApiError}.
   *
   * @param path - Path relativo dell'endpoint (es. `/api/v1/users`).
   * @param init - Opzioni fetch (method, body, ecc.).
   * @param accessToken - Token JWT dell'utente autenticato.
   * @returns Promise con il corpo della risposta deserializzato, o undefined per 204.
   * @throws {@link AdminApiError} Per qualsiasi risposta non-2xx.
   */
  private async _request<T>(path: string, init: RequestInit, accessToken: string): Promise<T> {
    const response = await fetch(`${this.authServiceUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        ...(init.headers ?? {}),
      },
    });

    if (response.status === 204) {
      return undefined as T;
    }

    if (!response.ok) {
      const body = await response.json().catch(() => ({ detail: response.statusText }));
      const message = typeof body?.detail === 'string' ? body.detail : 'Admin API error';
      throw new AdminApiError(message, response.status);
    }

    return response.json() as Promise<T>;
  }
}
