/**
 * @fileoverview GET|PUT|DELETE /api/admin/users/[id] — Dettaglio utente (admin only).
 *
 * Proxy verso Auth Service `/api/v1/users/{id}` con verifica ruolo `admin`.
 *
 * GET: profilo completo utente.
 * PUT: aggiornamento (first_name, last_name, email, enabled).
 * DELETE: eliminazione permanente (cascade via webhook su App Service).
 */

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/next/adapter';
import { AUTH_SERVICE_URL } from '@/lib/clients';

interface RouteParams {
  params: { id: string };
}

function _requireAdmin() {
  const session = getSession(cookies());
  if (!session) return { error: NextResponse.json({ detail: 'Non autenticato' }, { status: 401 }), session: null };
  if (!session.roles.includes('admin')) return { error: NextResponse.json({ detail: 'Accesso negato' }, { status: 403 }), session: null };
  return { error: null, session };
}

/**
 * Handler GET `/api/admin/users/[id]`.
 *
 * @returns Profilo utente dall'Auth Service.
 */
export async function GET(_req: NextRequest, { params }: RouteParams): Promise<NextResponse> {
  const { error, session } = _requireAdmin();
  if (error) return error;

  const response = await fetch(`${AUTH_SERVICE_URL}/api/v1/users/${params.id}`, {
    headers: { Authorization: `Bearer ${session!.accessToken}` },
  });

  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}

/**
 * Handler PUT `/api/admin/users/[id]`.
 *
 * @param request - Body JSON con campi aggiornabili.
 * @returns Utente aggiornato.
 */
export async function PUT(request: NextRequest, { params }: RouteParams): Promise<NextResponse> {
  const { error, session } = _requireAdmin();
  if (error) return error;

  const body = await request.text();

  const response = await fetch(`${AUTH_SERVICE_URL}/api/v1/users/${params.id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session!.accessToken}`,
    },
    body,
  });

  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}

/**
 * Handler DELETE `/api/admin/users/[id]`.
 *
 * @returns 204 No Content in caso di successo.
 */
export async function DELETE(_req: NextRequest, { params }: RouteParams): Promise<NextResponse> {
  const { error, session } = _requireAdmin();
  if (error) return error;

  const response = await fetch(`${AUTH_SERVICE_URL}/api/v1/users/${params.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${session!.accessToken}` },
  });

  if (response.status === 204) return new NextResponse(null, { status: 204 });

  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}
