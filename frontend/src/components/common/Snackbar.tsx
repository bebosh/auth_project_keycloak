'use client';

import { Alert, Snackbar as MuiSnackbar } from '@mui/material';

interface Props {
  open: boolean;
  message: string;
  severity?: 'success' | 'error' | 'warning' | 'info';
  onClose: () => void;
}

/**
 * Wrapper riutilizzabile per MUI Snackbar con Alert integrato.
 *
 * @param open - Se true, il toast è visibile.
 * @param message - Testo del messaggio.
 * @param severity - Tipo di messaggio (default: 'info').
 * @param onClose - Callback alla chiusura.
 */
export function Snackbar({ open, message, severity = 'info', onClose }: Props) {
  return (
    <MuiSnackbar
      open={open}
      autoHideDuration={5000}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      <Alert onClose={onClose} severity={severity} sx={{ width: '100%' }}>
        {message}
      </Alert>
    </MuiSnackbar>
  );
}
