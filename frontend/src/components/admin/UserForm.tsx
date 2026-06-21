'use client';

/**
 * @fileoverview Form CRUD utente per il pannello admin.
 *
 * Modalità "crea": tutti i campi inclusa password.
 * Modalità "modifica": solo first_name, last_name, email, enabled.
 */

import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Box, Button, CircularProgress, FormControlLabel, Switch, TextField,
} from '@mui/material';
import {
  createUserAdminSchema,
  updateUserAdminSchema,
  type CreateUserAdminFormData,
  type UpdateUserAdminFormData,
} from '@/lib/schemas';
import type { UserResponse } from '@/lib/auth/core/types';

type CreateProps = {
  mode: 'create';
  onSubmit: (data: CreateUserAdminFormData) => Promise<void>;
  user?: undefined;
};

type EditProps = {
  mode: 'edit';
  user: UserResponse;
  onSubmit: (data: UpdateUserAdminFormData) => Promise<void>;
};

type Props = CreateProps | EditProps;

/**
 * Form admin per la creazione o modifica di un utente.
 *
 * @param mode - `'create'` mostra anche il campo password. `'edit'` no.
 * @param user - Utente esistente (solo in modalità edit).
 * @param onSubmit - Callback con i dati validati.
 */
export function UserForm(props: Props) {
  if (props.mode === 'create') {
    return <CreateForm onSubmit={props.onSubmit} />;
  }
  return <EditForm user={props.user} onSubmit={props.onSubmit} />;
}

// ─── Create ───────────────────────────────────────────────────────────────────

function CreateForm({ onSubmit }: { onSubmit: (data: CreateUserAdminFormData) => Promise<void> }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<CreateUserAdminFormData>({
    resolver: zodResolver(createUserAdminSchema),
  });

  return (
    <Box component="form" onSubmit={handleSubmit(onSubmit)} display="flex" flexDirection="column" gap={2}>
      <Box display="grid" gridTemplateColumns="1fr 1fr" gap={2}>
        <TextField label="Nome *" {...register('first_name')} error={!!errors.first_name} helperText={errors.first_name?.message} />
        <TextField label="Cognome *" {...register('last_name')} error={!!errors.last_name} helperText={errors.last_name?.message} />
      </Box>
      <TextField label="Email *" type="email" {...register('email')} error={!!errors.email} helperText={errors.email?.message} />
      <TextField label="Username *" {...register('username')} error={!!errors.username} helperText={errors.username?.message} />
      <TextField label="Password *" type="password" {...register('password')} error={!!errors.password} helperText={errors.password?.message} />
      <Box display="flex" justifyContent="flex-end" mt={1}>
        <Button type="submit" variant="contained" disabled={isSubmitting}
          startIcon={isSubmitting ? <CircularProgress size={18} color="inherit" /> : null}>
          Crea utente
        </Button>
      </Box>
    </Box>
  );
}

// ─── Edit ─────────────────────────────────────────────────────────────────────

function EditForm({ user, onSubmit }: { user: UserResponse; onSubmit: (data: UpdateUserAdminFormData) => Promise<void> }) {
  const { register, handleSubmit, control, formState: { errors, isSubmitting } } = useForm<UpdateUserAdminFormData>({
    resolver: zodResolver(updateUserAdminSchema),
    defaultValues: {
      first_name: user.first_name,
      last_name: user.last_name,
      email: user.email,
      enabled: user.enabled,
    },
  });

  return (
    <Box component="form" onSubmit={handleSubmit(onSubmit)} display="flex" flexDirection="column" gap={2}>
      <Box display="grid" gridTemplateColumns="1fr 1fr" gap={2}>
        <TextField label="Nome" {...register('first_name')} error={!!errors.first_name} helperText={errors.first_name?.message} />
        <TextField label="Cognome" {...register('last_name')} error={!!errors.last_name} helperText={errors.last_name?.message} />
      </Box>
      <TextField label="Email" type="email" {...register('email')} error={!!errors.email} helperText={errors.email?.message} />
      <Controller
        name="enabled"
        control={control}
        render={({ field }) => (
          <FormControlLabel
            control={<Switch checked={field.value ?? false} onChange={(e) => field.onChange(e.target.checked)} />}
            label="Account attivo"
          />
        )}
      />
      <Box display="flex" justifyContent="flex-end" mt={1}>
        <Button type="submit" variant="contained" disabled={isSubmitting}
          startIcon={isSubmitting ? <CircularProgress size={18} color="inherit" /> : null}>
          Aggiorna utente
        </Button>
      </Box>
    </Box>
  );
}
