'use client';

/**
 * @fileoverview Form di creazione/modifica itinerario.
 *
 * Usa React Hook Form + Zod per la validazione.
 * MUI X DatePicker per start_date e end_date.
 * Emette i dati al genitore tramite `onSubmit`.
 */

import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Box, Button, CircularProgress, FormControl, FormHelperText,
  InputLabel, MenuItem, Select, TextField,
} from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs, { type Dayjs } from 'dayjs';
import { itinerarySchema, type ItineraryFormData } from '@/lib/schemas';
import type { Itinerary } from '@/types';

interface Props {
  defaultValues?: Partial<ItineraryFormData>;
  onSubmit: (data: ItineraryFormData) => Promise<void>;
  submitLabel?: string;
  /** Itinerario esistente (modalità modifica). */
  itinerary?: Itinerary;
}

/**
 * Form per creare o modificare un itinerario.
 *
 * @param defaultValues - Valori iniziali del form.
 * @param onSubmit - Callback asincrona invocata con i dati validati.
 * @param submitLabel - Testo del pulsante submit (default: 'Salva').
 *
 * @example
 * <ItineraryForm
 *   onSubmit={async (data) => { await createItinerary(data); }}
 *   submitLabel="Crea itinerario"
 * />
 */
export function ItineraryForm({ defaultValues, onSubmit, submitLabel = 'Salva', itinerary }: Props) {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ItineraryFormData>({
    resolver: zodResolver(itinerarySchema),
    defaultValues: defaultValues ?? {
      title: itinerary?.title ?? '',
      description: itinerary?.description ?? '',
      start_date: itinerary?.start_date ?? null,
      end_date: itinerary?.end_date ?? null,
      status: itinerary?.status ?? 'draft',
    },
  });

  const toDateString = (d: Dayjs | null) => (d?.isValid() ? d.format('YYYY-MM-DD') : null);

  return (
    <Box component="form" onSubmit={handleSubmit(onSubmit)} display="flex" flexDirection="column" gap={2.5}>
      <TextField
        label="Titolo"
        {...register('title')}
        error={!!errors.title}
        helperText={errors.title?.message}
        fullWidth
      />

      <TextField
        label="Descrizione"
        multiline
        rows={3}
        {...register('description')}
        error={!!errors.description}
        helperText={errors.description?.message}
        fullWidth
      />

      <Box display="grid" gridTemplateColumns={{ xs: '1fr', sm: '1fr 1fr' }} gap={2}>
        <Controller
          name="start_date"
          control={control}
          render={({ field }) => (
            <DatePicker
              label="Data inizio"
              value={field.value ? dayjs(field.value) : null}
              onChange={(d) => field.onChange(toDateString(d))}
              slotProps={{
                textField: { error: !!errors.start_date, helperText: errors.start_date?.message },
              }}
            />
          )}
        />

        <Controller
          name="end_date"
          control={control}
          render={({ field }) => (
            <DatePicker
              label="Data fine"
              value={field.value ? dayjs(field.value) : null}
              onChange={(d) => field.onChange(toDateString(d))}
              slotProps={{
                textField: { error: !!errors.end_date, helperText: errors.end_date?.message },
              }}
            />
          )}
        />
      </Box>

      <Controller
        name="status"
        control={control}
        render={({ field }) => (
          <FormControl error={!!errors.status} size="small">
            <InputLabel>Stato</InputLabel>
            <Select label="Stato" {...field}>
              <MenuItem value="draft">Bozza</MenuItem>
              <MenuItem value="published">Pubblicato</MenuItem>
              <MenuItem value="archived">Archiviato</MenuItem>
            </Select>
            {errors.status && <FormHelperText>{errors.status.message}</FormHelperText>}
          </FormControl>
        )}
      />

      <Box display="flex" justifyContent="flex-end" mt={1}>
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
