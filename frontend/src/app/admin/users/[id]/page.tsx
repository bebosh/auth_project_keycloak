'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Box, Breadcrumbs, Button, Chip, Container, Link, Paper, Skeleton, Stack, Typography } from '@mui/material';
import NextLink from 'next/link';
import { Delete } from '@mui/icons-material';
import { useDeleteUser, useUpdateUser, useUser } from '@/lib/auth/next/adminHooks';
import { UserForm } from '@/components/admin/UserForm';
import { Snackbar } from '@/components/common/Snackbar';
import type { UpdateUserAdminFormData } from '@/lib/schemas';

export default function AdminUserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const { data: user, isLoading, error } = useUser(id);
  const { mutateAsync: updateUser } = useUpdateUser();
  const { mutateAsync: deleteUser } = useDeleteUser();

  const [snack, setSnack] = useState({ open: false, message: '', severity: 'success' as 'success' | 'error' });
  const showSnack = (message: string, severity: 'success' | 'error' = 'success') =>
    setSnack({ open: true, message, severity });

  const handleUpdate = async (data: UpdateUserAdminFormData) => {
    try {
      await updateUser({ userId: id, payload: data });
      showSnack('Utente aggiornato');
    } catch (e) {
      showSnack(e instanceof Error ? e.message : 'Errore aggiornamento', 'error');
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Eliminare definitivamente l'utente ${user?.email}?`)) return;
    try {
      await deleteUser(id);
      router.push('/admin/users');
    } catch (e) {
      showSnack(e instanceof Error ? e.message : 'Errore eliminazione', 'error');
    }
  };

  if (error) return (
    <Container maxWidth="sm"><Box py={4}><Typography color="error">Utente non trovato.</Typography></Box></Container>
  );

  return (
    <Container maxWidth="sm">
      <Box py={4}>
        <Breadcrumbs sx={{ mb: 3 }}>
          <Link component={NextLink} href="/admin/users" underline="hover" color="inherit">Utenti</Link>
          <Typography color="text.primary">
            {isLoading ? <Skeleton width={160} /> : user?.email}
          </Typography>
        </Breadcrumbs>

        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={3}>
          <Box>
            <Typography variant="h5" fontWeight={700}>
              {isLoading ? <Skeleton width={200} /> : `${user?.first_name ?? ''} ${user?.last_name ?? ''}`}
            </Typography>
            {user && !isLoading && (
              <Stack direction="row" spacing={1} mt={1}>
                {user.roles.map((r) => <Chip key={r} label={r} size="small" />)}
                <Chip label={user.enabled ? 'Attivo' : 'Disabilitato'} color={user.enabled ? 'success' : 'default'} size="small" />
              </Stack>
            )}
          </Box>
          <Button color="error" variant="outlined" startIcon={<Delete />} onClick={handleDelete} size="small">
            Elimina
          </Button>
        </Stack>

        <Paper sx={{ p: 3 }}>
          {isLoading ? (
            <Stack spacing={2}><Skeleton height={56} /><Skeleton height={56} /><Skeleton height={56} /></Stack>
          ) : user ? (
            <UserForm mode="edit" user={user} onSubmit={handleUpdate} />
          ) : null}
        </Paper>
      </Box>
      <Snackbar open={snack.open} message={snack.message} severity={snack.severity} onClose={() => setSnack((s) => ({ ...s, open: false }))} />
    </Container>
  );
}
