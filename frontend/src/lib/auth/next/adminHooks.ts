'use client';

/**
 * @fileoverview Hook TanStack Query per il pannello amministrativo.
 *
 * Fornisce query e mutation per la gestione utenti (CRUD) tramite le BFF
 * API Routes `/api/admin/users`. I hook usano TanStack Query per:
 * - Caching e sincronizzazione automatica dei dati
 * - Invalidazione della cache dopo le mutation
 * - Gestione centralizzata di loading e error state
 *
 * Tutti gli hook richiedono che l'utente autenticato abbia il ruolo `admin`.
 * La verifica del ruolo avviene lato server nelle API Routes BFF, non nel hook.
 *
 * @module auth/next/adminHooks
 * @see docs/admin-panel.md
 */

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type {
  CreateUserPayload,
  UpdateUserPayload,
  UserListResponse,
  UserResponse,
} from '../core/types';

// ─── Query Keys ───────────────────────────────────────────────────────────────

/** Query key factory per i dati admin. Centralizzata per coerenza nelle invalidazioni. */
const adminKeys = {
  all: ['admin'] as const,
  users: () => [...adminKeys.all, 'users'] as const,
  userList: (params?: UserListParams) => [...adminKeys.users(), 'list', params] as const,
  userDetail: (id: string) => [...adminKeys.users(), 'detail', id] as const,
};

// ─── Tipi parametri ───────────────────────────────────────────────────────────

/** Parametri di ricerca e paginazione per la lista utenti. */
export interface UserListParams {
  search?: string;
  first?: number;
  maxCount?: number;
}

// ─── Helper HTTP ──────────────────────────────────────────────────────────────

/**
 * Esegue una request verso le BFF admin API con gestione centralizzata degli errori.
 *
 * @param path - Path relativo dell'endpoint (es. `/api/admin/users`).
 * @param init - Opzioni fetch (method, body, ecc.).
 * @returns Promise con il corpo della risposta deserializzato.
 * @throws Error con il messaggio di dettaglio dell'API per stati non-2xx.
 */
async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });

  if (response.status === 204) return undefined as T;

  if (!response.ok) {
    const body = await response.json().catch(() => ({ detail: response.statusText }));
    throw new Error(typeof body?.detail === 'string' ? body.detail : 'Errore Admin API');
  }

  return response.json() as Promise<T>;
}

// ─── Query: Lista utenti ──────────────────────────────────────────────────────

/**
 * Hook per recuperare la lista paginata degli utenti del realm (admin only).
 *
 * Esegue `GET /api/admin/users` con parametri di ricerca e paginazione opzionali.
 * La cache viene invalidata automaticamente dopo ogni mutation su utenti.
 *
 * @param params - Parametri opzionali (search, first, maxCount).
 * @returns UseQueryResult con `data: UserListResponse | undefined`.
 *
 * @example
 * const { data, isLoading, error } = useUsers({ search: 'mario', first: 0, maxCount: 20 });
 * if (isLoading) return <Skeleton />;
 * return <UserList users={data?.users ?? []} total={data?.total ?? 0} />;
 */
export function useUsers(params?: UserListParams): UseQueryResult<UserListResponse> {
  return useQuery({
    queryKey: adminKeys.userList(params),
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (params?.search) qs.set('search', params.search);
      if (params?.first !== undefined) qs.set('first', String(params.first));
      if (params?.maxCount !== undefined) qs.set('max_count', String(params.maxCount));

      const query = qs.toString() ? `?${qs.toString()}` : '';
      return adminFetch<UserListResponse>(`/api/admin/users${query}`);
    },
    staleTime: 30_000,
  });
}

// ─── Query: Singolo utente ────────────────────────────────────────────────────

/**
 * Hook per recuperare il profilo di un singolo utente tramite UUID Keycloak.
 *
 * La query è disabilitata se `userId` è una stringa vuota.
 *
 * @param userId - UUID Keycloak dell'utente.
 * @returns UseQueryResult con `data: UserResponse | undefined`.
 *
 * @example
 * const { data: user, isLoading } = useUser(params.id);
 */
export function useUser(userId: string): UseQueryResult<UserResponse> {
  return useQuery({
    queryKey: adminKeys.userDetail(userId),
    queryFn: () => adminFetch<UserResponse>(`/api/admin/users/${userId}`),
    enabled: userId.length > 0,
    staleTime: 30_000,
  });
}

// ─── Mutation: Crea utente ────────────────────────────────────────────────────

/**
 * Hook per creare un nuovo utente tramite Auth Service.
 *
 * In caso di successo, invalida la cache della lista utenti per forzare
 * un ricaricamento con il nuovo record.
 *
 * @returns UseMutationResult. Chiamare `.mutate(payload)` per eseguire la creazione.
 *
 * @example
 * const { mutate: createUser, isPending, error } = useCreateUser();
 * const onSubmit = (data: CreateUserPayload) => createUser(data, {
 *   onSuccess: () => router.push('/admin/users'),
 * });
 */
export function useCreateUser(): UseMutationResult<UserResponse, Error, CreateUserPayload> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateUserPayload) =>
      adminFetch<UserResponse>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.users() });
    },
  });
}

// ─── Mutation: Aggiorna utente ────────────────────────────────────────────────

/**
 * Hook per aggiornare i dati di un utente esistente.
 *
 * In caso di successo, invalida la cache del dettaglio utente e della lista.
 *
 * @returns UseMutationResult. Chiamare `.mutate({ userId, payload })`.
 *
 * @example
 * const { mutate: updateUser, isPending } = useUpdateUser();
 * updateUser({ userId: '...', payload: { enabled: false } });
 */
export function useUpdateUser(): UseMutationResult<
  UserResponse,
  Error,
  { userId: string; payload: UpdateUserPayload }
> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ userId, payload }) =>
      adminFetch<UserResponse>(`/api/admin/users/${userId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(adminKeys.userDetail(data.id), data);
      void queryClient.invalidateQueries({ queryKey: adminKeys.users() });
    },
  });
}

// ─── Mutation: Elimina utente ─────────────────────────────────────────────────

/**
 * Hook per eliminare permanentemente un utente dal realm Keycloak.
 *
 * ⚠️ Operazione irreversibile. Elimina anche tutti i dati associati
 * nell'App Service (itinerari, tappe) tramite cascade webhook.
 *
 * In caso di successo, rimuove l'utente dalla cache e invalida la lista.
 *
 * @returns UseMutationResult. Chiamare `.mutate(userId)`.
 *
 * @example
 * const { mutate: deleteUser, isPending } = useDeleteUser();
 * const onConfirm = () => deleteUser(userId, {
 *   onSuccess: () => router.push('/admin/users'),
 * });
 */
export function useDeleteUser(): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) =>
      adminFetch<void>(`/api/admin/users/${userId}`, { method: 'DELETE' }),
    onSuccess: (_, userId) => {
      queryClient.removeQueries({ queryKey: adminKeys.userDetail(userId) });
      void queryClient.invalidateQueries({ queryKey: adminKeys.users() });
    },
  });
}
