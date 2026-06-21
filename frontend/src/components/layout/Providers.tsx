'use client';

/**
 * @fileoverview Wrapper globale per i Context Provider dell'applicazione.
 *
 * Ordine dei provider:
 * 1. QueryClientProvider — TanStack Query (caching dati)
 * 2. LocalizationProvider — MUI X DatePicker con AdapterDayjs
 * 3. AuthProvider — stato autenticazione (chiama /api/auth/me al mount)
 */

import { useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LocalizationProvider } from '@mui/x-date-pickers';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import 'dayjs/locale/it';
import { AuthProvider } from '@/lib/auth/next/hooks';

/**
 * Provider globale. Va inserito nel root layout (dentro ThemeRegistry).
 *
 * @param children - Albero React dell'applicazione.
 */
export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false },
          mutations: { retry: 0 },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="it">
        <AuthProvider>{children}</AuthProvider>
      </LocalizationProvider>
    </QueryClientProvider>
  );
}
