/**
 * @fileoverview GET|POST /api/admin/users — Lista e creazione utenti (admin only).
 *
 * Proxy verso Auth Service `/api/v1/users` con verifica ruolo `admin`.
 * Il ruolo viene verificato lato server prima di inviare la request al backend.
 *
 * GET: lista utenti paginata con ricerca opzionale (`?search=&first=&max_count=`).
 * POST: crea un nuovo utente (registrazione manuale da admin panel).
 */

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/next/adapter';
import { AUTH_SERVICE_URL } from '@/lib/clients';

function _requireAdmin() {
  const session = getSession(cookies());
  if (!session) return { error: NextResponse.json({ detail: 'Non autenticato' }, { status: 401 }), session: null };
  if (!session.roles.includes('admin')) return { error: NextResponse.json({ detail: 'Accesso negato' }, { status: 403 }), session: null };
  return { error: null, session };
}

/**
 * Handler GET `/api/admin/users`.
 *
 * @param request - Query params: `search`, `first`, `max_count`.
 * @returns Lista paginata utenti con totale.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const { error, session } = _requireAdmin();
  if (error) return error;

  const url = new URL(`${AUTH_SERVICE_URL}/api/v1/users`);
  request.nextUrl.searchParams.forEach((v, k) => url.searchParams.set(k, v));

  const response = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${session!.accessToken}` },
  });

  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}

/**
 * Handler POST `/api/admin/users`.
 *
 * @param request - Body JSON con `email`, `username`, `first_name`, `last_name`, `password`.
 * @returns Utente creato (201 Created).
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const { error, session } = _requireAdmin();
  if (error) return error;

  const body = await request.text();

  const response = await fetch(`${AUTH_SERVICE_URL}/api/v1/users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session!.accessToken}`,
    },
    body,
  });

  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}
