'use client';

/**
 * @fileoverview DataGrid lista utenti per il pannello admin.
 *
 * Usa MUI X DataGrid con ricerca full-text e paginazione.
 * Action: visualizza dettaglio, elimina.
 */

import { useState } from 'react';
import {
  Box, Button, Chip, CircularProgress, IconButton, InputAdornment,
  TextField, Tooltip, Typography,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { Add, Delete, Edit, Search } from '@mui/icons-material';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useDeleteUser, useUsers } from '@/lib/auth/next/adminHooks';
import { Snackbar } from '@/components/common/Snackbar';
import type { UserResponse } from '@/lib/auth/core/types';

/**
 * Lista utenti admin con ricerca, paginazione e azioni CRUD.
 */
export function UserList() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 20;

  const { data, isLoading } = useUsers({
    search: search || undefined,
    first: page * PAGE_SIZE,
    maxCount: PAGE_SIZE,
  });

  const { mutateAsync: deleteUser } = useDeleteUser();
  const [snack, setSnack] = useState({ open: false, message: '', severity: 'success' as 'success' | 'error' });

  const showSnack = (message: string, severity: 'success' | 'error' = 'success') =>
    setSnack({ open: true, message, severity });

  const handleDelete = async (userId: string, email: string) => {
    if (!confirm(`Eliminare definitivamente l'utente ${email}?`)) return;
    try {
      await deleteUser(userId);
      showSnack('Utente eliminato');
    } catch (e) {
      showSnack(e instanceof Error ? e.message : 'Errore eliminazione', 'error');
    }
  };

  const columns: GridColDef<UserResponse>[] = [
    { field: 'email', headerName: 'Email', flex: 1.5, minWidth: 200 },
    { field: 'username', headerName: 'Username', flex: 1, minWidth: 140 },
    {
      field: 'first_name',
      headerName: 'Nome',
      flex: 1,
      minWidth: 140,
      valueGetter: (_, row) => `${row.first_name ?? ''} ${row.last_name ?? ''}`.trim(),
    },
    {
      field: 'roles',
      headerName: 'Ruoli',
      flex: 1,
      minWidth: 120,
      renderCell: ({ row }) => (
        <Box display="flex" gap={0.5} flexWrap="wrap">
          {row.roles.map((r) => <Chip key={r} label={r} size="small" />)}
        </Box>
      ),
    },
    {
      field: 'enabled',
      headerName: 'Stato',
      width: 100,
      renderCell: ({ value }) => (
        <Chip label={value ? 'Attivo' : 'Disabilitato'} color={value ? 'success' : 'default'} size="small" />
      ),
    },
    {
      field: 'actions',
      headerName: 'Azioni',
      width: 100,
      sortable: false,
      renderCell: ({ row }) => (
        <Box>
          <Tooltip title="Modifica">
            <IconButton size="small" onClick={() => router.push(`/admin/users/${row.id}`)}>
              <Edit fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Elimina">
            <IconButton size="small" color="error" onClick={() => handleDelete(row.id, row.email)}>
              <Delete fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      ),
    },
  ];

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h5" fontWeight={700}>Gestione Utenti</Typography>
        <Button variant="contained" startIcon={<Add />} component={NextLink} href="/admin/users/new">
          Nuovo utente
        </Button>
      </Box>

      <TextField
        placeholder="Cerca per email o username…"
        value={search}
        onChange={(e) => { setSearch(e.target.value); setPage(0); }}
        size="small"
        sx={{ mb: 2, width: 320 }}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              {isLoading ? <CircularProgress size={16} /> : <Search />}
            </InputAdornment>
          ),
        }}
      />

      <DataGrid
        rows={data?.users ?? []}
        columns={columns}
        rowCount={data?.total ?? 0}
        paginationMode="server"
        paginationModel={{ page, pageSize: PAGE_SIZE }}
        onPaginationModelChange={({ page: p }) => setPage(p)}
        loading={isLoading}
        disableRowSelectionOnClick
        autoHeight
        sx={{ bgcolor: 'background.paper' }}
      />

      <Snackbar open={snack.open} message={snack.message} severity={snack.severity} onClose={() => setSnack((s) => ({ ...s, open: false }))} />
    </Box>
  );
}
