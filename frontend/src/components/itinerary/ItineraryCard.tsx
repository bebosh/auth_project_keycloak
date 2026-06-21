'use client';

import {
  Card, CardActionArea, CardContent, Chip, Stack, Typography,
} from '@mui/material';
import { CalendarMonth, Place } from '@mui/icons-material';
import NextLink from 'next/link';
import dayjs from 'dayjs';
import type { Itinerary, ItineraryStatus } from '@/types';

interface Props {
  itinerary: Itinerary;
}

const STATUS_LABELS: Record<ItineraryStatus, string> = {
  draft: 'Bozza',
  published: 'Pubblicato',
  archived: 'Archiviato',
};

const STATUS_COLORS: Record<ItineraryStatus, 'default' | 'primary' | 'secondary'> = {
  draft: 'default',
  published: 'primary',
  archived: 'secondary',
};

/**
 * Card preview di un itinerario con titolo, date, stato e numero di tappe.
 *
 * @param itinerary - Dati dell'itinerario da mostrare.
 */
export function ItineraryCard({ itinerary }: Props) {
  const formatDate = (d?: string | null) => (d ? dayjs(d).format('DD/MM/YYYY') : '—');

  return (
    <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <CardActionArea
        component={NextLink}
        href={`/dashboard/itineraries/${itinerary.id}`}
        sx={{ flexGrow: 1 }}
      >
        <CardContent>
          <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={1}>
            <Typography variant="h6" fontWeight={600} sx={{ lineHeight: 1.3, flex: 1, mr: 1 }}>
              {itinerary.title}
            </Typography>
            <Chip
              label={STATUS_LABELS[itinerary.status]}
              color={STATUS_COLORS[itinerary.status]}
              size="small"
            />
          </Stack>

          {itinerary.description && (
            <Typography variant="body2" color="text.secondary" mb={2} sx={{
              display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
            }}>
              {itinerary.description}
            </Typography>
          )}

          <Stack spacing={0.5}>
            {(itinerary.start_date || itinerary.end_date) && (
              <Stack direction="row" spacing={0.5} alignItems="center">
                <CalendarMonth fontSize="small" color="action" />
                <Typography variant="caption" color="text.secondary">
                  {formatDate(itinerary.start_date)} – {formatDate(itinerary.end_date)}
                </Typography>
              </Stack>
            )}
            <Stack direction="row" spacing={0.5} alignItems="center">
              <Place fontSize="small" color="action" />
              <Typography variant="caption" color="text.secondary">
                {itinerary.stops.length} {itinerary.stops.length === 1 ? 'tappa' : 'tappe'}
              </Typography>
            </Stack>
          </Stack>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}
