'use client';

/**
 * @fileoverview Form di reset password.
 *
 * Invia l'email a `POST /api/users/forgot-password`.
 * L'endpoint risponde sempre 200 (anti-enumerazione) — non rivela
 * se l'email è registrata o meno.
 */

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, Button, Card, CardContent, CircularProgress, Link, TextField, Typography } from '@mui/material';
import NextLink from 'next/link';
import { forgotPasswordSchema, type ForgotPasswordFormData } from '@/lib/schemas';
import { Snackbar } from '@/components/common/Snackbar';

/**
 * Form con campo email per richiedere il reset della password.
 */
export function ForgotPasswordForm() {
  const [submitted, setSubmitted] = useState(false);
  const [snack, setSnack] = useState({ open: false, message: '' });

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const onSubmit = async (data: ForgotPasswordFormData) => {
    await fetch('/api/users/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <Card sx={{ width: '100%', maxWidth: 440, mx: 2 }}>
        <CardContent sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="h6" mb={2}>Email inviata</Typography>
          <Typography variant="body2" color="text.secondary" mb={3}>
            Se l&apos;email è registrata, riceverai le istruzioni per reimpostare la password.
          </Typography>
          <Link component={NextLink} href="/login" variant="body2">
            Torna al login
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card sx={{ width: '100%', maxWidth: 440, mx: 2 }}>
      <CardContent sx={{ p: 4 }}>
        <Typography variant="h5" fontWeight={700} mb={1} color="primary">
          Reset password
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={3}>
          Inserisci la tua email e ti invieremo le istruzioni per reimpostare la password.
        </Typography>

        <Box component="form" onSubmit={handleSubmit(onSubmit)} display="flex" flexDirection="column" gap={2}>
          <TextField
            label="Email"
            type="email"
            {...register('email')}
            error={!!errors.email}
            helperText={errors.email?.message}
          />
          <Button
            type="submit"
            fullWidth
            variant="contained"
            size="large"
            disabled={isSubmitting}
            startIcon={isSubmitting ? <CircularProgress size={18} color="inherit" /> : null}
          >
            Invia email di reset
          </Button>
        </Box>

        <Box mt={3} textAlign="center">
          <Link component={NextLink} href="/login" variant="body2">
            Torna al login
          </Link>
        </Box>
      </CardContent>

      <Snackbar
        open={snack.open}
        message={snack.message}
        severity="error"
        onClose={() => setSnack({ open: false, message: '' })}
      />
    </Card>
  );
}
