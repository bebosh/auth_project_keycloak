'use client';

/**
 * @fileoverview Hook e Context Provider React per l'autenticazione lato client.
 *
 * Fornisce `AuthProvider` e `useAuth()` per gestire lo stato dell'autenticazione
 * nei Client Components seguendo il pattern BFF: il client non ha mai accesso
 * diretto ai token (HTTP-only cookies), ma comunica con le Next.js API Routes
 * che leggono e rinnovano i token server-side.
 *
 * Flusso auth client-side:
 * 1. `AuthProvider` monta → chiama `GET /api/auth/me` per caricare il profilo.
 * 2. Controlla il cookie `token_expires_at` (non-httpOnly) per sapere quando fare refresh.
 * 3. Prima della scadenza (buffer 1 min) chiama `POST /api/auth/refresh` in background.
 * 4. `login()` reindirizza a `/api/auth/login` (server avvia il flusso PKCE).
 * 5. `logout()` chiama `POST /api/auth/logout` e reindirizza a home.
 *
 * @module auth/next/hooks
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from 'react';

// ─── Tipi ─────────────────────────────────────────────────────────────────────

/**
 * Profilo dell'utente autenticato disponibile lato client.
 * Deriva dai claim del token restituiti da `/api/auth/me`.
 */
export interface AuthUser {
  /** UUID Keycloak. */
  sub: string;
  /** Email. */
  email: string;
  /** Username. */
  username: string;
  /** Nome. */
  firstName?: string;
  /** Cognome. */
  lastName?: string;
  /** Ruoli realm. */
  roles: string[];
  /** True se l'utente ha il ruolo `admin`. */
  isAdmin: boolean;
}

/**
 * Valore del Context di autenticazione esposto da `useAuth()`.
 */
export interface AuthContextValue {
  /** Profilo utente, null se non autenticato o caricamento in corso. */
  user: AuthUser | null;
  /** True durante il caricamento iniziale del profilo. */
  isLoading: boolean;
  /** True se l'utente è autenticato (user !== null). */
  isAuthenticated: boolean;
  /**
   * Reindirizza a `/api/auth/login`, che avvia il flusso PKCE verso Keycloak.
   * @param returnTo - URL a cui tornare dopo il login (default: pagina corrente).
   */
  login: (returnTo?: string) => void;
  /**
   * Chiama `POST /api/auth/logout` per revocare i token e reindirizza a home.
   * @returns Promise che si risolve dopo il logout.
   */
  logout: () => Promise<void>;
  /**
   * Ricarica il profilo utente da `/api/auth/me`.
   * Utile dopo un aggiornamento del profilo.
   */
  refresh: () => Promise<void>;
}

// ─── Buffer prima della scadenza per il refresh proattivo ─────────────────────
const REFRESH_BUFFER_MS = 60_000;

// ─── Context ──────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextValue | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────

/**
 * Context Provider che gestisce lo stato di autenticazione per tutta l'applicazione.
 *
 * Va posizionato vicino alla radice del layout (es. in `app/layout.tsx`) dopo
 * `QueryClientProvider` e `ThemeProvider`. Non può essere in un Server Component:
 * usa `'use client'` e dipende da `useEffect`.
 *
 * @param children - Albero React figlio.
 *
 * @example
 * // In app/layout.tsx
 * export default function RootLayout({ children }: { children: ReactNode }) {
 *   return (
 *     <html>
 *       <body>
 *         <Providers>{children}</Providers>
 *       </body>
 *     </html>
 *   );
 * }
 *
 * // In components/layout/Providers.tsx
 * 'use client';
 * export function Providers({ children }: { children: ReactNode }) {
 *   return (
 *     <QueryClientProvider client={queryClient}>
 *       <ThemeProvider theme={theme}>
 *         <AuthProvider>{children}</AuthProvider>
 *       </ThemeProvider>
 *     </QueryClientProvider>
 *   );
 * }
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /** Recupera il profilo utente dall'endpoint BFF `/api/auth/me`. */
  const fetchUser = useCallback(async (): Promise<void> => {
    try {
      const response = await fetch('/api/auth/me');
      if (response.ok) {
        const data = (await response.json()) as AuthUser;
        setUser({ ...data, isAdmin: data.roles?.includes('admin') ?? false });
        _scheduleRefresh(refreshTimerRef, handleRefresh);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Esegue il refresh silenzioso dei token e ricarica il profilo. */
  const handleRefresh = useCallback(async (): Promise<void> => {
    try {
      const response = await fetch('/api/auth/refresh', { method: 'POST' });
      if (response.ok) {
        await fetchUser();
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    }
  }, [fetchUser]);

  // Caricamento iniziale al mount
  useEffect(() => {
    fetchUser();
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, [fetchUser]);

  const login = useCallback((returnTo?: string): void => {
    const url = returnTo
      ? `/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`
      : '/api/auth/login';
    window.location.href = url;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (response.ok) {
        const { logoutUrl } = (await response.json()) as { logoutUrl?: string };
        setUser(null);
        window.location.href = logoutUrl ?? '/';
        return;
      }
    } catch { /* ignore */ }
    setUser(null);
    window.location.href = '/';
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    await fetchUser();
  }, [fetchUser]);

  const value: AuthContextValue = {
    user,
    isLoading,
    isAuthenticated: user !== null,
    login,
    logout,
    refresh,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

/**
 * Hook per accedere allo stato e alle azioni di autenticazione.
 *
 * Deve essere usato all'interno di un albero React avvolto da `AuthProvider`.
 *
 * @returns Stato autenticazione e helpers (login, logout, refresh).
 * @throws Error se usato fuori da `AuthProvider`.
 *
 * @example
 * 'use client';
 * export function Navbar() {
 *   const { user, isAuthenticated, login, logout } = useAuth();
 *   if (!isAuthenticated) return <Button onClick={() => login()}>Accedi</Button>;
 *   return (
 *     <Box>
 *       <span>{user?.email}</span>
 *       <Button onClick={logout}>Esci</Button>
 *     </Box>
 *   );
 * }
 */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (ctx === null) {
    throw new Error('useAuth deve essere usato all\'interno di <AuthProvider>.');
  }
  return ctx;
}

// ─── Privati ──────────────────────────────────────────────────────────────────

/**
 * Legge il cookie `token_expires_at` (non-httpOnly) e pianifica un refresh
 * silenzioso 1 minuto prima della scadenza.
 *
 * Il cookie è scritto da `setTokenCookies()` senza `httpOnly`, quindi accessibile
 * da `document.cookie`. Usa `setTimeout` lato browser.
 *
 * @param timerRef - Ref per annullare il timer precedente.
 * @param onRefresh - Callback da invocare prima della scadenza.
 */
function _scheduleRefresh(
  timerRef: MutableRefObject<ReturnType<typeof setTimeout> | undefined>,
  onRefresh: () => Promise<void>,
): void {
  if (timerRef.current) clearTimeout(timerRef.current);

  const expiresAtRaw = _readCookie('token_expires_at');
  if (!expiresAtRaw) return;

  const delay = Number(expiresAtRaw) - Date.now() - REFRESH_BUFFER_MS;
  if (delay <= 0) {
    void onRefresh();
    return;
  }

  timerRef.current = setTimeout(() => void onRefresh(), delay);
}

/**
 * Legge il valore di un cookie da `document.cookie`.
 *
 * @param name - Nome del cookie da leggere.
 * @returns Valore decodificato, o null se non presente.
 */
function _readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}=([^;]*)`),
  );
  return match ? decodeURIComponent(match[1]) : null;
}
