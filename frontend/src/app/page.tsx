import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/next/adapter';

/** Home — reindirizza alla dashboard se autenticato, altrimenti al login. */
export default function Home() {
  const session = getSession(cookies());
  if (session) redirect('/dashboard');
  redirect('/login');
}
