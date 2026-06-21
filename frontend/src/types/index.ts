/** Stato di un itinerario. */
export type ItineraryStatus = 'draft' | 'published' | 'archived';

/** Tappa di un itinerario. */
export interface Stop {
  id: number;
  itinerary_id: number;
  location_name: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  stop_date?: string | null;
  stop_order: number;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

/** Itinerario con le sue tappe. */
export interface Itinerary {
  id: number;
  user_id: string;
  title: string;
  description?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  status: ItineraryStatus;
  stops: Stop[];
  created_at: string;
  updated_at: string;
}

/** Dati per la creazione di un itinerario. */
export interface CreateItineraryPayload {
  title: string;
  description?: string;
  start_date?: string | null;
  end_date?: string | null;
  status?: ItineraryStatus;
}

/** Dati per l'aggiornamento di un itinerario. */
export type UpdateItineraryPayload = Partial<CreateItineraryPayload>;

/** Dati per la creazione/aggiornamento di una tappa. */
export interface StopPayload {
  location_name: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  stop_date?: string | null;
  stop_order: number;
  notes?: string;
}

/** Risposta paginata lista itinerari. */
export interface ItineraryListResponse {
  items: Itinerary[];
  total: number;
}
