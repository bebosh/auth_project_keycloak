import { createTheme } from '@mui/material/styles';

/**
 * Tema MUI custom dell'applicazione.
 * Primary color: #1976d2 (MUI Blue).
 */
export const theme = createTheme({
  palette: {
    primary: { main: '#1976d2' },
    secondary: { main: '#dc004e' },
  },
  components: {
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiTextField: { defaultProps: { variant: 'outlined', size: 'small' } },
  },
});
