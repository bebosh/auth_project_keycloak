'use client';

/**
 * @fileoverview Form di login — avvia il flusso OAuth2+PKCE verso Keycloak.
 *
 * Non gestisce credenziali localmente: al click su "Accedi" redirige a
 * `/api/auth/login`, che genera i parametri PKCE e fa il redirect a Keycloak.
 */

import { useState } from 'react';
import { Box, Button, Card, CardContent, CircularProgress, Divider, Link, Typography } from '@mui/material';
import NextLink from 'next/link';
import { useAuth } from '@/lib/auth/next/hooks';

/**
 * Card con pulsante login e link alla registrazione/reset password.
 *
 * @example
 * // In /login/page.tsx
 * export default function LoginPage() { return <LoginForm />; }
 */
export function LoginForm() {
  const { login } = useAuth();
  const [loading, setLoading] = useState(false);

  const handleLogin = () => {
    setLoading(true);
    login('/dashboard');
  };

  return (
    <Card sx={{ width: '100%', maxWidth: 440, mx: 2 }}>
      <CardContent sx={{ p: 4 }}>
        <Typography variant="h5" fontWeight={700} mb={1} color="primary">
          Travel App
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={3}>
          Pianifica i tuoi itinerari di viaggio
        </Typography>

        <Button
          fullWidth
          variant="contained"
          size="large"
          onClick={handleLogin}
          disabled={loading}
          startIcon={loading ? <CircularProgress size={18} color="inherit" /> : null}
        >
          Accedi con Keycloak
        </Button>

        <Divider sx={{ my: 3 }} />

        <Box display="flex" flexDirection="column" gap={1} alignItems="center">
          <Typography variant="body2">
            Non hai un account?{' '}
            <Link component={NextLink} href="/register">
              Registrati
            </Link>
          </Typography>
          <Link component={NextLink} href="/forgot-password" variant="body2">
            Password dimenticata?
          </Link>
        </Box>
      </CardContent>
    </Card>
  );
}
