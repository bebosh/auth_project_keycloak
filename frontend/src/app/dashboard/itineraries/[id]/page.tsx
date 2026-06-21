'use client';

/**
 * @fileoverview Pagina dettaglio/modifica itinerario.
 *
 * Mostra il form di modifica dell'itinerario e la lista delle tappe
 * con possibilità di aggiungerne, modificarle ed eliminarle inline.
 */

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Box, Breadcrumbs, Button, CircularProgress, Container, Dialog, DialogContent,
  DialogTitle, Divider, IconButton, Link, List, ListItem, ListItemText,
  Paper, Skeleton, Stack, Tooltip, Typography,
} from '@mui/material';
import { Add, Delete, Edit } from '@mui/icons-material';
import NextLink from 'next/link';
import dayjs from 'dayjs';
import {
  useItinerary,
  useUpdateItinerary,
  useDeleteItinerary,
  useAddStop,
  useUpdateStop,
  useDeleteStop,
} from '@/hooks/useItineraries';
import { ItineraryForm } from '@/components/itinerary/ItineraryForm';
import { StopForm } from '@/components/itinerary/StopForm';
import { Snackbar } from '@/components/common/Snackbar';
import type { ItineraryFormData, StopFormData } from '@/lib/schemas';
import type { Stop } from '@/types';

export default function ItineraryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const itineraryId = Number(id);
  const router = useRouter();

  const { data: itinerary, isLoading, error } = useItinerary(itineraryId);
  const { mutateAsync: update } = useUpdateItinerary();
  const { mutateAsync: remove } = useDeleteItinerary();
  const { mutateAsync: addStop } = useAddStop();
  const { mutateAsync: updateStop } = useUpdateStop();
  const { mutateAsync: deleteStop } = useDeleteStop();

  const [editStop, setEditStop] = useState<Stop | null>(null);
  const [addStopOpen, setAddStopOpen] = useState(false);
  const [snack, setSnack] = useState({ open: false, message: '', severity: 'success' as 'success' | 'error' });

  const showSnack = (message: string, severity: 'success' | 'error' = 'success') =>
    setSnack({ open: true, message, severity });

  const handleUpdateItinerary = async (data: ItineraryFormData) => {
    try {
      await update({ id: itineraryId, payload: data });
      showSnack('Itinerario aggiornato');
    } catch (e) {
      showSnack(e instanceof Error ? e.message : 'Errore aggiornamento', 'error');
    }
  };

  const handleDelete = async () => {
    if (!confirm('Eliminare definitivamente questo itinerario e tutte le sue tappe?')) return;
    try {
      await remove(itineraryId);
      router.push('/dashboard');
    } catch (e) {
      showSnack(e instanceof Error ? e.message : 'Errore eliminazione', 'error');
    }
  };

  const handleAddStop = async (data: StopFormData) => {
    await addStop({ itineraryId, payload: data });
    setAddStopOpen(false);
    showSnack('Tappa aggiunta');
  };

  const handleUpdateStop = async (data: StopFormData) => {
    if (!editStop) return;
    await updateStop({ itineraryId, stopId: editStop.id, payload: data });
    setEditStop(null);
    showSnack('Tappa aggiornata');
  };

  const handleDeleteStop = async (stopId: number) => {
    if (!confirm('Eliminare questa tappa?')) return;
    await deleteStop({ itineraryId, stopId });
    showSnack('Tappa eliminata');
  };

  if (error) return (
    <Container maxWidth="md"><Box py={4}><Typography color="error">Itinerario non trovato.</Typography></Box></Container>
  );

  return (
    <Container maxWidth="md">
      <Box py={4}>
        <Breadcrumbs sx={{ mb: 3 }}>
          <Link component={NextLink} href="/dashboard" underline="hover" color="inherit">Dashboard</Link>
          <Typography color="text.primary">
            {isLoading ? <Skeleton width={120} /> : itinerary?.title}
          </Typography>
        </Breadcrumbs>

        {/* Header */}
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={3}>
          <Typography variant="h5" fontWeight={700}>
            {isLoading ? <Skeleton width={200} /> : itinerary?.title}
          </Typography>
          <Button color="error" variant="outlined" startIcon={<Delete />} onClick={handleDelete} size="small">
            Elimina
          </Button>
        </Stack>

        {/* Form modifica itinerario */}
        <Paper sx={{ p: 3, mb: 4 }}>
          <Typography variant="h6" mb={2}>Dettagli</Typography>
          {isLoading ? (
            <Stack spacing={2}><Skeleton height={56} /><Skeleton height={90} /><Skeleton height={56} /></Stack>
          ) : itinerary ? (
            <ItineraryForm itinerary={itinerary} onSubmit={handleUpdateItinerary} submitLabel="Aggiorna" />
          ) : null}
        </Paper>

        {/* Tappe */}
        <Paper sx={{ p: 3 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
            <Typography variant="h6">
              Tappe ({isLoading ? '—' : itinerary?.stops.length ?? 0})
            </Typography>
            <Button startIcon={<Add />} variant="outlined" size="small" onClick={() => setAddStopOpen(true)}>
              Aggiungi tappa
            </Button>
          </Stack>

          {isLoading ? (
            <Skeleton height={80} />
          ) : (itinerary?.stops.length ?? 0) === 0 ? (
            <Typography color="text.secondary" textAlign="center" py={3}>
              Nessuna tappa. Aggiungi la prima!
            </Typography>
          ) : (
            <List disablePadding>
              {[...(itinerary?.stops ?? [])].sort((a, b) => a.stop_order - b.stop_order).map((stop, idx) => (
                <Box key={stop.id}>
                  {idx > 0 && <Divider />}
                  <ListItem
                    secondaryAction={
                      <Stack direction="row" spacing={0.5}>
                        <Tooltip title="Modifica">
                          <IconButton size="small" onClick={() => setEditStop(stop)}><Edit fontSize="small" /></IconButton>
                        </Tooltip>
                        <Tooltip title="Elimina">
                          <IconButton size="small" color="error" onClick={() => handleDeleteStop(stop.id)}><Delete fontSize="small" /></IconButton>
                        </Tooltip>
                      </Stack>
                    }
                  >
                    <ListItemText
                      primary={<><Typography component="span" fontWeight={600}>#{stop.stop_order}</Typography> {stop.location_name}</>}
                      secondary={[
                        stop.address,
                        stop.stop_date ? dayjs(stop.stop_date).format('DD/MM/YYYY') : null,
                        stop.notes,
                      ].filter(Boolean).join(' · ')}
                    />
                  </ListItem>
                </Box>
              ))}
            </List>
          )}
        </Paper>
      </Box>

      {/* Dialog aggiungi tappa */}
      <Dialog open={addStopOpen} onClose={() => setAddStopOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Aggiungi tappa</DialogTitle>
        <DialogContent>
          <Box pt={1}><StopForm onSubmit={handleAddStop} onCancel={() => setAddStopOpen(false)} /></Box>
        </DialogContent>
      </Dialog>

      {/* Dialog modifica tappa */}
      <Dialog open={!!editStop} onClose={() => setEditStop(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Modifica tappa</DialogTitle>
        <DialogContent>
          <Box pt={1}>
            {editStop && (
              <StopForm
                defaultStop={editStop}
                onSubmit={handleUpdateStop}
                onCancel={() => setEditStop(null)}
                submitLabel="Aggiorna tappa"
              />
            )}
          </Box>
        </DialogContent>
      </Dialog>

      <Snackbar open={snack.open} message={snack.message} severity={snack.severity} onClose={() => setSnack((s) => ({ ...s, open: false }))} />
    </Container>
  );
}
