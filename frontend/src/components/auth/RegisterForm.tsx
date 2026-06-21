'use client';

/**
 * @fileoverview Form di registrazione utente.
 *
 * Invia i dati a `POST /api/users` (BFF → Auth Service).
 * Validazione client-side con React Hook Form + Zod prima dell'invio.
 * Password policy: min 8 char, 1 maiuscola, 1 numero, 1 speciale (Keycloak).
 */

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Link,
  TextField,
  Typography,
} from '@mui/material';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { registerSchema, type RegisterFormData } from '@/lib/schemas';
import { Snackbar } from '@/components/common/Snackbar';

/**
 * Form di registrazione con validazione e invio a BFF.
 */
export function RegisterForm() {
  const router = useRouter();
  const [snack, setSnack] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
    open: false, message: '', severity: 'success',
  });

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (data: RegisterFormData) => {
    const { confirm_password: _, ...payload } = data;
    const response = await fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (response.ok) {
      setSnack({ open: true, message: 'Registrazione completata! Controlla la tua email per la verifica.', severity: 'success' });
      setTimeout(() => router.push('/login'), 2500);
    } else {
      const body = await response.json().catch(() => ({}));
      setSnack({ open: true, message: String(body?.detail ?? 'Errore durante la registrazione'), severity: 'error' });
    }
  };

  return (
    <Card sx={{ width: '100%', maxWidth: 480, mx: 2 }}>
      <CardContent sx={{ p: 4 }}>
        <Typography variant="h5" fontWeight={700} mb={1} color="primary">
          Crea account
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={3}>
          Compila i campi per registrarti
        </Typography>

        <Box component="form" onSubmit={handleSubmit(onSubmit)} display="flex" flexDirection="column" gap={2}>
          <Box display="grid" gridTemplateColumns="1fr 1fr" gap={2}>
            <TextField
              label="Nome"
              {...register('first_name')}
              error={!!errors.first_name}
              helperText={errors.first_name?.message}
            />
            <TextField
              label="Cognome"
              {...register('last_name')}
              error={!!errors.last_name}
              helperText={errors.last_name?.message}
            />
          </Box>

          <TextField
            label="Email"
            type="email"
            {...register('email')}
            error={!!errors.email}
            helperText={errors.email?.message}
          />

          <TextField
            label="Username"
            {...register('username')}
            error={!!errors.username}
            helperText={errors.username?.message}
          />

          <TextField
            label="Password"
            type="password"
            {...register('password')}
            error={!!errors.password}
            helperText={errors.password?.message}
          />

          <TextField
            label="Conferma password"
            type="password"
            {...register('confirm_password')}
            error={!!errors.confirm_password}
            helperText={errors.confirm_password?.message}
          />

          <Button
            type="submit"
            fullWidth
            variant="contained"
            size="large"
            disabled={isSubmitting}
            startIcon={isSubmitting ? <CircularProgress size={18} color="inherit" /> : null}
          >
            Registrati
          </Button>
        </Box>

        <Box mt={3} textAlign="center">
          <Typography variant="body2">
            Hai già un account?{' '}
            <Link component={NextLink} href="/login">
              Accedi
            </Link>
          </Typography>
        </Box>
      </CardContent>

      <Snackbar
        open={snack.open}
        message={snack.message}
        severity={snack.severity}
        onClose={() => setSnack((s) => ({ ...s, open: false }))}
      />
    </Card>
  );
}
