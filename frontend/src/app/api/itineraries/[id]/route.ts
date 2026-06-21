/**
 * @fileoverview GET|PUT|DELETE /api/itineraries/[id] — Dettaglio itinerario.
 *
 * Proxy autenticato verso App Service `/api/v1/itineraries/{id}`.
 * L'App Service verifica che l'itinerario appartenga all'utente corrente
 * (confronto `user_id` con `sub` dal token) e restituisce 403 altrimenti.
 *
 * GET: dettaglio con tutte le tappe.
 * PUT: aggiornamento parziale (titolo, date, stato, tappe).
 * DELETE: eliminazione permanente itinerario e tappe.
 */

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/next/adapter';
import { APP_SERVICE_URL } from '@/lib/clients';

interface RouteParams {
  params: { id: string };
}

function _authHeaders(accessToken: string) {
  return { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' };
}

/**
 * Handler GET `/api/itineraries/[id]`.
 *
 * @returns Dettaglio itinerario con tappe.
 */
export async function GET(_req: NextRequest, { params }: RouteParams): Promise<NextResponse> {
  const session = getSession(cookies());
  if (!session) return NextResponse.json({ detail: 'Non autenticato' }, { status: 401 });

  const response = await fetch(`${APP_SERVICE_URL}/api/v1/itineraries/${params.id}`, {
    headers: { Authorization: `Bearer ${session.accessToken}` },
  });

  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}

/**
 * Handler PUT `/api/itineraries/[id]`.
 *
 * @param request - Body JSON con campi aggiornabili.
 * @returns Itinerario aggiornato.
 */
export async function PUT(request: NextRequest, { params }: RouteParams): Promise<NextResponse> {
  const session = getSession(cookies());
  if (!session) return NextResponse.json({ detail: 'Non autenticato' }, { status: 401 });

  const body = await request.text();

  const response = await fetch(`${APP_SERVICE_URL}/api/v1/itineraries/${params.id}`, {
    method: 'PUT',
    headers: _authHeaders(session.accessToken),
    body,
  });

  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}

/**
 * Handler DELETE `/api/itineraries/[id]`.
 *
 * @returns 204 No Content in caso di successo.
 */
export async function DELETE(_req: NextRequest, { params }: RouteParams): Promise<NextResponse> {
  const session = getSession(cookies());
  if (!session) return NextResponse.json({ detail: 'Non autenticato' }, { status: 401 });

  const response = await fetch(`${APP_SERVICE_URL}/api/v1/itineraries/${params.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${session.accessToken}` },
  });

  if (response.status === 204) return new NextResponse(null, { status: 204 });

  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}
