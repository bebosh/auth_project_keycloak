'use client';

/**
 * @fileoverview Lista degli itinerari con filtro per stato e skeleton loading.
 */

import { useState } from 'react';
import {
  Box, Button, Grid, Skeleton, Tab, Tabs, Typography,
} from '@mui/material';
import { Add } from '@mui/icons-material';
import NextLink from 'next/link';
import { ItineraryCard } from './ItineraryCard';
import { useItineraries } from '@/hooks/useItineraries';
import type { ItineraryStatus } from '@/types';

type FilterTab = 'all' | ItineraryStatus;

const TABS: Array<{ value: FilterTab; label: string }> = [
  { value: 'all', label: 'Tutti' },
  { value: 'draft', label: 'Bozze' },
  { value: 'published', label: 'Pubblicati' },
  { value: 'archived', label: 'Archiviati' },
];

/**
 * Lista itinerari con filtro per stato e call-to-action creazione.
 */
export function ItineraryList() {
  const [filter, setFilter] = useState<FilterTab>('all');
  const { data, isLoading, error } = useItineraries(filter === 'all' ? undefined : filter);

  const items = data?.items ?? [];

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h5" fontWeight={700}>
          I miei itinerari
        </Typography>
        <Button
          variant="contained"
          startIcon={<Add />}
          component={NextLink}
          href="/dashboard/itineraries/new"
        >
          Nuovo
        </Button>
      </Box>

      <Tabs value={filter} onChange={(_, v: FilterTab) => setFilter(v)} sx={{ mb: 3 }}>
        {TABS.map((t) => (
          <Tab key={t.value} value={t.value} label={t.label} />
        ))}
      </Tabs>

      {error && (
        <Typography color="error" mb={2}>Errore nel caricamento degli itinerari.</Typography>
      )}

      {isLoading ? (
        <Grid container spacing={2}>
          {[1, 2, 3].map((i) => (
            <Grid item xs={12} sm={6} md={4} key={i}>
              <Skeleton variant="rectangular" height={180} sx={{ borderRadius: 1 }} />
            </Grid>
          ))}
        </Grid>
      ) : items.length === 0 ? (
        <Box textAlign="center" py={8}>
          <Typography variant="h6" color="text.secondary" mb={2}>
            Nessun itinerario
          </Typography>
          <Button variant="contained" component={NextLink} href="/dashboard/itineraries/new" startIcon={<Add />}>
            Crea il tuo primo itinerario
          </Button>
        </Box>
      ) : (
        <Grid container spacing={2}>
          {items.map((it) => (
            <Grid item xs={12} sm={6} md={4} key={it.id}>
              <ItineraryCard itinerary={it} />
            </Grid>
          ))}
        </Grid>
      )}
    </Box>
  );
}
