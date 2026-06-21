/**
 * @fileoverview PUT|DELETE /api/itineraries/[id]/stops/[stop_id] — Modifica/elimina tappa.
 *
 * Proxy autenticato verso App Service.
 */

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/next/adapter';
import { APP_SERVICE_URL } from '@/lib/clients';

interface RouteParams { params: { id: string; stop_id: string } }

export async function PUT(request: NextRequest, { params }: RouteParams): Promise<NextResponse> {
  const session = getSession(cookies());
  if (!session) return NextResponse.json({ detail: 'Non autenticato' }, { status: 401 });

  const body = await request.text();
  const response = await fetch(`${APP_SERVICE_URL}/api/v1/itineraries/${params.id}/stops/${params.stop_id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.accessToken}` },
    body,
  });

  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}

export async function DELETE(_req: NextRequest, { params }: RouteParams): Promise<NextResponse> {
  const session = getSession(cookies());
  if (!session) return NextResponse.json({ detail: 'Non autenticato' }, { status: 401 });

  const response = await fetch(`${APP_SERVICE_URL}/api/v1/itineraries/${params.id}/stops/${params.stop_id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${session.accessToken}` },
  });

  if (response.status === 204) return new NextResponse(null, { status: 204 });
  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}
