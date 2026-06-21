'use client';

/**
 * @fileoverview Barra di navigazione principale dell'applicazione.
 *
 * Mostra: logo, link di navigazione, link admin (solo per admin), avatar
 * utente con dropdown (Profilo, Logout).
 * Responsivo: menu hamburger su mobile.
 */

import { useState } from 'react';
import {
  AppBar, Avatar, Box, Button, Chip, Container, IconButton, Menu,
  MenuItem, Toolbar, Tooltip, Typography, Divider,
} from '@mui/material';
import { AccountCircle, FlightTakeoff, Menu as MenuIcon } from '@mui/icons-material';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/next/hooks';

const NAV_LINKS = [
  { label: 'Dashboard', href: '/dashboard' },
  { label: 'Profilo', href: '/profile' },
];

/**
 * AppBar con navigazione e menu utente.
 */
export function Navbar() {
  const { user, logout } = useAuth();
  const router = useRouter();

  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [mobileMenuAnchor, setMobileMenuAnchor] = useState<null | HTMLElement>(null);

  const openUserMenu = (e: React.MouseEvent<HTMLElement>) => setAnchorEl(e.currentTarget);
  const closeUserMenu = () => setAnchorEl(null);

  const handleLogout = async () => {
    closeUserMenu();
    await logout();
  };

  const handleProfile = () => {
    closeUserMenu();
    router.push('/profile');
  };

  const initials = user ? `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase() || user.username[0].toUpperCase() : '';

  return (
    <AppBar position="sticky" elevation={1}>
      <Container maxWidth="xl">
        <Toolbar disableGutters>
          {/* Logo */}
          <FlightTakeoff sx={{ mr: 1 }} />
          <Typography
            variant="h6"
            fontWeight={700}
            component={NextLink}
            href="/dashboard"
            sx={{ color: 'inherit', textDecoration: 'none', mr: 4, flexGrow: { xs: 1, md: 0 } }}
          >
            Travel App
          </Typography>

          {/* Desktop nav */}
          <Box sx={{ display: { xs: 'none', md: 'flex' }, gap: 1, flexGrow: 1 }}>
            {NAV_LINKS.map((link) => (
              <Button key={link.href} color="inherit" component={NextLink} href={link.href}>
                {link.label}
              </Button>
            ))}
            {user?.isAdmin && (
              <Button color="inherit" component={NextLink} href="/admin">
                Admin
              </Button>
            )}
          </Box>

          {/* Mobile nav hamburger */}
          <Box sx={{ display: { xs: 'flex', md: 'none' } }}>
            <IconButton color="inherit" onClick={(e) => setMobileMenuAnchor(e.currentTarget)}>
              <MenuIcon />
            </IconButton>
            <Menu
              anchorEl={mobileMenuAnchor}
              open={Boolean(mobileMenuAnchor)}
              onClose={() => setMobileMenuAnchor(null)}
            >
              {NAV_LINKS.map((link) => (
                <MenuItem key={link.href} component={NextLink} href={link.href} onClick={() => setMobileMenuAnchor(null)}>
                  {link.label}
                </MenuItem>
              ))}
              {user?.isAdmin && (
                <MenuItem component={NextLink} href="/admin" onClick={() => setMobileMenuAnchor(null)}>
                  Admin
                </MenuItem>
              )}
            </Menu>
          </Box>

          {/* User avatar + menu */}
          {user && (
            <>
              {user.isAdmin && (
                <Chip label="Admin" size="small" color="secondary" sx={{ mr: 1, display: { xs: 'none', sm: 'flex' } }} />
              )}
              <Tooltip title={user.email}>
                <IconButton onClick={openUserMenu} sx={{ p: 0, ml: 1 }}>
                  <Avatar sx={{ bgcolor: 'secondary.main', width: 36, height: 36, fontSize: 14 }}>
                    {initials || <AccountCircle />}
                  </Avatar>
                </IconButton>
              </Tooltip>
              <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={closeUserMenu}>
                <Box sx={{ px: 2, py: 1 }}>
                  <Typography variant="subtitle2">{user.firstName} {user.lastName}</Typography>
                  <Typography variant="caption" color="text.secondary">{user.email}</Typography>
                </Box>
                <Divider />
                <MenuItem onClick={handleProfile}>Profilo</MenuItem>
                <MenuItem onClick={handleLogout} sx={{ color: 'error.main' }}>Logout</MenuItem>
              </Menu>
            </>
          )}
        </Toolbar>
      </Container>
    </AppBar>
  );
}
