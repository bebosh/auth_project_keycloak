import type { Metadata } from 'next';
import { Container, Box } from '@mui/material';
import { UserList } from '@/components/admin/UserList';

export const metadata: Metadata = { title: 'Gestione Utenti' };

export default function AdminUsersPage() {
  return (
    <Container maxWidth="xl">
      <Box py={4}>
        <UserList />
      </Box>
    </Container>
  );
}
