'use client';

import { Avatar, Box, Chip, Container, Divider, Paper, Stack, Typography } from '@mui/material';
import { AccountCircle } from '@mui/icons-material';
import { Navbar } from '@/components/layout/Navbar';
import { useAuth } from '@/lib/auth/next/hooks';

export default function ProfilePage() {
  const { user, isLoading } = useAuth();

  return (
    <>
      <Navbar />
      <Container maxWidth="sm">
        <Box py={4}>
          <Typography variant="h5" fontWeight={700} mb={3}>Profilo</Typography>
          <Paper sx={{ p: 3 }}>
            <Stack alignItems="center" spacing={2} mb={3}>
              <Avatar sx={{ width: 80, height: 80, bgcolor: 'primary.main', fontSize: 32 }}>
                {user ? (user.firstName?.[0] ?? user.username[0]).toUpperCase() : <AccountCircle fontSize="large" />}
              </Avatar>
              <Typography variant="h6">{user?.firstName} {user?.lastName}</Typography>
              <Typography variant="body2" color="text.secondary">@{user?.username}</Typography>
              {user?.isAdmin && <Chip label="Admin" color="secondary" size="small" />}
            </Stack>

            <Divider sx={{ mb: 2 }} />

            <Stack spacing={2}>
              <Row label="Email" value={user?.email} loading={isLoading} />
              <Row label="Username" value={user?.username} loading={isLoading} />
              <Row label="Nome" value={user?.firstName} loading={isLoading} />
              <Row label="Cognome" value={user?.lastName} loading={isLoading} />
              <Row label="Ruoli" value={user?.roles.join(', ')} loading={isLoading} />
            </Stack>

            <Box mt={3}>
              <Typography variant="caption" color="text.secondary">
                I dati del profilo sono gestiti da Keycloak e sincronizzati automaticamente.
              </Typography>
            </Box>
          </Paper>
        </Box>
      </Container>
    </>
  );
}

function Row({ label, value, loading }: { label: string; value?: string; loading: boolean }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" display="block">{label}</Typography>
      <Typography variant="body1">{loading ? '—' : (value || '—')}</Typography>
    </Box>
  );
}
