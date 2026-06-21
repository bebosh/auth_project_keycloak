'use client';

import { Box, Breadcrumbs, Container, Link, Paper, Typography } from '@mui/material';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { ItineraryForm } from '@/components/itinerary/ItineraryForm';
import { useCreateItinerary } from '@/hooks/useItineraries';
import { Snackbar } from '@/components/common/Snackbar';
import { useState } from 'react';
import type { ItineraryFormData } from '@/lib/schemas';

export default function NewItineraryPage() {
  const router = useRouter();
  const { mutateAsync: create } = useCreateItinerary();
  const [error, setError] = useState('');

  const handleSubmit = async (data: ItineraryFormData) => {
    try {
      const itinerary = await create(data);
      router.push(`/dashboard/itineraries/${itinerary.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Errore durante la creazione');
    }
  };

  return (
    <Container maxWidth="md">
      <Box py={4}>
        <Breadcrumbs sx={{ mb: 3 }}>
          <Link component={NextLink} href="/dashboard" underline="hover" color="inherit">
            Dashboard
          </Link>
          <Typography color="text.primary">Nuovo itinerario</Typography>
        </Breadcrumbs>

        <Typography variant="h5" fontWeight={700} mb={3}>
          Nuovo itinerario
        </Typography>

        <Paper sx={{ p: 3 }}>
          <ItineraryForm onSubmit={handleSubmit} submitLabel="Crea itinerario" />
        </Paper>
      </Box>

      <Snackbar open={!!error} message={error} severity="error" onClose={() => setError('')} />
    </Container>
  );
}
