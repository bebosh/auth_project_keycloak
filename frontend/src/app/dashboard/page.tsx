import type { Metadata } from 'next';
import { Container, Box } from '@mui/material';
import { ItineraryList } from '@/components/itinerary/ItineraryList';

export const metadata: Metadata = { title: 'Dashboard' };

export default function DashboardPage() {
  return (
    <Container maxWidth="xl">
      <Box py={4}>
        <ItineraryList />
      </Box>
    </Container>
  );
}
