'use client';

/**
 * @fileoverview Form per la creazione/modifica di una tappa.
 *
 * Campi: nome luogo, indirizzo, coordinate (lat/lng), data, ordine, note.
 * Usa React Hook Form + Zod.
 */

import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Box, Button, CircularProgress, TextField,
} from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs, { type Dayjs } from 'dayjs';
import { stopSchema, type StopFormData } from '@/lib/schemas';
import type { Stop } from '@/types';

interface Props {
  defaultStop?: Stop;
  onSubmit: (data: StopFormData) => Promise<void>;
  onCancel?: () => void;
  submitLabel?: string;
}

/**
 * Form per aggiungere o modificare una tappa di un itinerario.
 *
 * @param defaultStop - Tappa esistente (modalità modifica).
 * @param onSubmit - Callback con i dati validati.
 * @param onCancel - Callback per annullare.
 * @param submitLabel - Testo del pulsante (default: 'Salva tappa').
 */
export function StopForm({ defaultStop, onSubmit, onCancel, submitLabel = 'Salva tappa' }: Props) {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<StopFormData>({
    resolver: zodResolver(stopSchema),
    defaultValues: defaultStop
      ? {
          location_name: defaultStop.location_name,
          address: defaultStop.address ?? '',
          latitude: defaultStop.latitude ?? undefined,
          longitude: defaultStop.longitude ?? undefined,
          stop_date: defaultStop.stop_date ?? null,
          stop_order: defaultStop.stop_order,
          notes: defaultStop.notes ?? '',
        }
      : { stop_order: 1 },
  });

  const toDateString = (d: Dayjs | null) => (d?.isValid() ? d.format('YYYY-MM-DD') : null);

  return (
    <Box component="form" onSubmit={handleSubmit(onSubmit)} display="flex" flexDirection="column" gap={2}>
      <TextField
        label="Nome luogo *"
        {...register('location_name')}
        error={!!errors.location_name}
        helperText={errors.location_name?.message}
        fullWidth
      />

      <TextField
        label="Indirizzo"
        {...register('address')}
        error={!!errors.address}
        helperText={errors.address?.message}
        fullWidth
      />

      <Box display="grid" gridTemplateColumns="1fr 1fr" gap={2}>
        <TextField
          label="Latitudine"
          type="number"
          inputProps={{ step: 'any' }}
          {...register('latitude')}
          error={!!errors.latitude}
          helperText={errors.latitude?.message}
        />
        <TextField
          label="Longitudine"
          type="number"
          inputProps={{ step: 'any' }}
          {...register('longitude')}
          error={!!errors.longitude}
          helperText={errors.longitude?.message}
        />
      </Box>

      <Box display="grid" gridTemplateColumns="1fr 1fr" gap={2}>
        <Controller
          name="stop_date"
          control={control}
          render={({ field }) => (
            <DatePicker
              label="Data tappa"
              value={field.value ? dayjs(field.value) : null}
              onChange={(d) => field.onChange(toDateString(d))}
              slotProps={{
                textField: { error: !!errors.stop_date, helperText: errors.stop_date?.message },
              }}
            />
          )}
        />
        <TextField
          label="Ordine *"
          type="number"
          inputProps={{ min: 1 }}
          {...register('stop_order')}
          error={!!errors.stop_order}
          helperText={errors.stop_order?.message}
        />
      </Box>

      <TextField
        label="Note"
        multiline
        rows={2}
        {...register('notes')}
        error={!!errors.notes}
        helperText={errors.notes?.message}
        fullWidth
      />

      <Box display="flex" gap={1} justifyContent="flex-end">
        {onCancel && (
          <Button variant="outlined" onClick={onCancel} disabled={isSubmitting}>
            Annulla
          </Button>
        )}
        <Button
          type="submit"
          variant="contained"
          disabled={isSubmitting}
          startIcon={isSubmitting ? <CircularProgress size={18} color="inherit" /> : null}
        >
          {submitLabel}
        </Button>
      </Box>
    </Box>
  );
}
