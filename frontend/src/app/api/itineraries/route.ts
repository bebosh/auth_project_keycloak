/**
 * @fileoverview GET|POST /api/itineraries — Lista e creazione itinerari.
 *
 * Proxy autenticato verso App Service `/api/v1/itineraries`.
 * L'App Service filtra automaticamente gli itinerari per l'utente corrente
 * leggendo il `sub` dall'access token Bearer.
 *
 * GET: lista itinerari con filtro opzionale `?status=draft|published|archived`.
 * POST: crea un nuovo itinerario (con tappe opzionali nel body).
 */

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/next/adapter';
import { APP_SERVICE_URL } from '@/lib/clients';

/**
 * Handler GET `/api/itineraries`.
 *
 * @param request - Query params opzionali: `status`, `page`, `limit`.
 * @returns Lista itinerari dell'utente corrente.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const session = getSession(cookies());
  if (!session) return NextResponse.json({ detail: 'Non autenticato' }, { status: 401 });

  const url = new URL(`${APP_SERVICE_URL}/api/v1/itineraries`);
  request.nextUrl.searchParams.forEach((v, k) => url.searchParams.set(k, v));

  const response = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${session.accessToken}` },
  });

  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}

/**
 * Handler POST `/api/itineraries`.
 *
 * @param request - Body JSON con `title`, `description`, `start_date`, `end_date`, `stops[]`.
 * @returns Itinerario creato (201 Created).
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = getSession(cookies());
  if (!session) return NextResponse.json({ detail: 'Non autenticato' }, { status: 401 });

  const body = await request.text();

  const response = await fetch(`${APP_SERVICE_URL}/api/v1/itineraries`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.accessToken}`,
    },
    body,
  });

  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}
