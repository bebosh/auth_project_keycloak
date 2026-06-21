'use client';

/**
 * @fileoverview Hook TanStack Query per la gestione degli itinerari.
 *
 * Fornisce query e mutation per il CRUD di itinerari e tappe tramite le BFF
 * API Routes. Segue lo stesso pattern dei hook admin (adminHooks.ts).
 *
 * @module hooks/useItineraries
 * @see docs/itineraries-flow.md
 */

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import type { CreateItineraryPayload, Itinerary, ItineraryListResponse, ItineraryStatus, StopPayload, Stop, UpdateItineraryPayload } from '@/types';

// ─── Query Keys ───────────────────────────────────────────────────────────────

const itineraryKeys = {
  all: ['itineraries'] as const,
  list: (status?: ItineraryStatus) => [...itineraryKeys.all, 'list', status] as const,
  detail: (id: number) => [...itineraryKeys.all, 'detail', id] as const,
};

// ─── Helper HTTP ──────────────────────────────────────────────────────────────

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (response.status === 204) return undefined as T;
  if (!response.ok) {
    const body = await response.json().catch(() => ({ detail: response.statusText }));
    throw new Error(typeof body?.detail === 'string' ? body.detail : 'Errore API');
  }
  return response.json() as Promise<T>;
}

// ─── Query: Lista itinerari ───────────────────────────────────────────────────

/**
 * Hook per la lista degli itinerari dell'utente corrente.
 *
 * @param status - Filtro opzionale per stato (draft | published | archived).
 * @returns UseQueryResult con `data: ItineraryListResponse | undefined`.
 *
 * @example
 * const { data, isLoading } = useItineraries('draft');
 */
export function useItineraries(status?: ItineraryStatus): UseQueryResult<ItineraryListResponse> {
  return useQuery({
    queryKey: itineraryKeys.list(status),
    queryFn: () => {
      const qs = status ? `?status=${status}` : '';
      return apiFetch<ItineraryListResponse>(`/api/itineraries${qs}`);
    },
    staleTime: 30_000,
  });
}

// ─── Query: Singolo itinerario ────────────────────────────────────────────────

/**
 * Hook per il dettaglio di un itinerario (con le sue tappe).
 *
 * @param id - ID dell'itinerario.
 * @returns UseQueryResult con `data: Itinerary | undefined`.
 */
export function useItinerary(id: number): UseQueryResult<Itinerary> {
  return useQuery({
    queryKey: itineraryKeys.detail(id),
    queryFn: () => apiFetch<Itinerary>(`/api/itineraries/${id}`),
    enabled: id > 0,
    staleTime: 30_000,
  });
}

// ─── Mutation: Crea itinerario ────────────────────────────────────────────────

/**
 * Hook per creare un nuovo itinerario.
 *
 * @returns UseMutationResult. Chiamare `.mutate(payload)`.
 */
export function useCreateItinerary(): UseMutationResult<Itinerary, Error, CreateItineraryPayload> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) =>
      apiFetch<Itinerary>('/api/itineraries', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: itineraryKeys.all });
    },
  });
}

// ─── Mutation: Aggiorna itinerario ────────────────────────────────────────────

/**
 * Hook per aggiornare un itinerario esistente.
 *
 * @returns UseMutationResult. Chiamare `.mutate({ id, payload })`.
 */
export function useUpdateItinerary(): UseMutationResult<Itinerary, Error, { id: number; payload: UpdateItineraryPayload }> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) =>
      apiFetch<Itinerary>(`/api/itineraries/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
    onSuccess: (data) => {
      queryClient.setQueryData(itineraryKeys.detail(data.id), data);
      void queryClient.invalidateQueries({ queryKey: itineraryKeys.list() });
    },
  });
}

// ─── Mutation: Elimina itinerario ─────────────────────────────────────────────

/**
 * Hook per eliminare un itinerario e tutte le sue tappe.
 *
 * @returns UseMutationResult. Chiamare `.mutate(id)`.
 */
export function useDeleteItinerary(): UseMutationResult<void, Error, number> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => apiFetch<void>(`/api/itineraries/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: itineraryKeys.detail(id) });
      void queryClient.invalidateQueries({ queryKey: itineraryKeys.list() });
    },
  });
}

// ─── Mutation: Aggiungi tappa ─────────────────────────────────────────────────

/**
 * Hook per aggiungere una tappa a un itinerario.
 *
 * @returns UseMutationResult. Chiamare `.mutate({ itineraryId, payload })`.
 */
export function useAddStop(): UseMutationResult<Stop, Error, { itineraryId: number; payload: StopPayload }> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itineraryId, payload }) =>
      apiFetch<Stop>(`/api/itineraries/${itineraryId}/stops`, { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: (_, { itineraryId }) => {
      void queryClient.invalidateQueries({ queryKey: itineraryKeys.detail(itineraryId) });
    },
  });
}

// ─── Mutation: Aggiorna tappa ─────────────────────────────────────────────────

/**
 * Hook per aggiornare una tappa esistente.
 *
 * @returns UseMutationResult. Chiamare `.mutate({ itineraryId, stopId, payload })`.
 */
export function useUpdateStop(): UseMutationResult<Stop, Error, { itineraryId: number; stopId: number; payload: StopPayload }> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itineraryId, stopId, payload }) =>
      apiFetch<Stop>(`/api/itineraries/${itineraryId}/stops/${stopId}`, { method: 'PUT', body: JSON.stringify(payload) }),
    onSuccess: (_, { itineraryId }) => {
      void queryClient.invalidateQueries({ queryKey: itineraryKeys.detail(itineraryId) });
    },
  });
}

// ─── Mutation: Elimina tappa ──────────────────────────────────────────────────

/**
 * Hook per eliminare una tappa.
 *
 * @returns UseMutationResult. Chiamare `.mutate({ itineraryId, stopId })`.
 */
export function useDeleteStop(): UseMutationResult<void, Error, { itineraryId: number; stopId: number }> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itineraryId, stopId }) =>
      apiFetch<void>(`/api/itineraries/${itineraryId}/stops/${stopId}`, { method: 'DELETE' }),
    onSuccess: (_, { itineraryId }) => {
      void queryClient.invalidateQueries({ queryKey: itineraryKeys.detail(itineraryId) });
    },
  });
}
