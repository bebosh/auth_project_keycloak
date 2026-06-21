'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Breadcrumbs, Container, Link, Paper, Typography } from '@mui/material';
import NextLink from 'next/link';
import { UserForm } from '@/components/admin/UserForm';
import { useCreateUser } from '@/lib/auth/next/adminHooks';
import { Snackbar } from '@/components/common/Snackbar';
import type { CreateUserAdminFormData } from '@/lib/schemas';

export default function NewUserPage() {
  const router = useRouter();
  const { mutateAsync: createUser } = useCreateUser();
  const [error, setError] = useState('');

  const handleSubmit = async (data: CreateUserAdminFormData) => {
    try {
      await createUser(data);
      router.push('/admin/users');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Errore creazione utente');
    }
  };

  return (
    <Container maxWidth="sm">
      <Box py={4}>
        <Breadcrumbs sx={{ mb: 3 }}>
          <Link component={NextLink} href="/admin/users" underline="hover" color="inherit">Utenti</Link>
          <Typography color="text.primary">Nuovo utente</Typography>
        </Breadcrumbs>
        <Typography variant="h5" fontWeight={700} mb={3}>Nuovo utente</Typography>
        <Paper sx={{ p: 3 }}>
          <UserForm mode="create" onSubmit={handleSubmit} />
        </Paper>
      </Box>
      <Snackbar open={!!error} message={error} severity="error" onClose={() => setError('')} />
    </Container>
  );
}
