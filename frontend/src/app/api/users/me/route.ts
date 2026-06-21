/**
 * @fileoverview GET|PUT /api/users/me — Profilo utente corrente.
 *
 * Proxy verso Auth Service `/api/v1/users/{userId}`.
 * Richiede autenticazione: legge l'userId dall'access token JWT.
 *
 * GET: restituisce i dati profilo (sincronizzati da Keycloak via webhook).
 * PUT: aggiorna first_name, last_name, email su Keycloak.
 */

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/next/adapter';
import { AUTH_SERVICE_URL } from '@/lib/clients';

function _requireSession() {
  return getSession(cookies());
}

/**
 * Handler GET `/api/users/me`.
 *
 * @returns Profilo utente dall'Auth Service.
 */
export async function GET(): Promise<NextResponse> {
  const session = _requireSession();
  if (!session) return NextResponse.json({ detail: 'Non autenticato' }, { status: 401 });

  const response = await fetch(`${AUTH_SERVICE_URL}/api/v1/users/${session.userId}`, {
    headers: { Authorization: `Bearer ${session.accessToken}` },
  });

  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}

/**
 * Handler PUT `/api/users/me`.
 *
 * @param request - Body JSON con campi aggiornabili (first_name, last_name, email).
 * @returns Profilo aggiornato dall'Auth Service.
 */
export async function PUT(request: NextRequest): Promise<NextResponse> {
  const session = _requireSession();
  if (!session) return NextResponse.json({ detail: 'Non autenticato' }, { status: 401 });

  const body = await request.text();

  const response = await fetch(`${AUTH_SERVICE_URL}/api/v1/users/${session.userId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.accessToken}`,
    },
    body,
  });

  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}
