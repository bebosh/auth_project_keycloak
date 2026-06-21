/**
 * @fileoverview POST /api/itineraries/[id]/stops — Aggiunge una tappa.
 *
 * Proxy autenticato verso App Service `POST /api/v1/itineraries/{id}/stops`.
 */

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/next/adapter';
import { APP_SERVICE_URL } from '@/lib/clients';

interface RouteParams { params: { id: string } }

export async function POST(request: NextRequest, { params }: RouteParams): Promise<NextResponse> {
  const session = getSession(cookies());
  if (!session) return NextResponse.json({ detail: 'Non autenticato' }, { status: 401 });

  const body = await request.text();
  const response = await fetch(`${APP_SERVICE_URL}/api/v1/itineraries/${params.id}/stops`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.accessToken}` },
    body,
  });

  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}
