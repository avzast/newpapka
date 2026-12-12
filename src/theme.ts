import { createTheme } from '@mui/material/styles'

// Две цветовые схемы Material UI. Переключение идёт через атрибут data-mui-color-scheme.
export const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'data' },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: '#c62839' },
        secondary: { main: '#1b6b4a' },
        background: { default: '#f6f5f2', paper: '#ffffff' },
      },
    },
    dark: {
      palette: {
        primary: { main: '#ff6b7b' },
        secondary: { main: '#4fd1a0' },
        background: { default: '#0d1210', paper: '#161d1a' },
      },
    },
  },
  shape: { borderRadius: 16 },
  typography: {
    fontFamily: '"Roboto", "Segoe UI", system-ui, sans-serif',
    h1: { fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.05 },
    h2: { fontWeight: 700, letterSpacing: '-0.02em' },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { minHeight: 44, borderRadius: 999 } },
    },
    MuiTab: { styleOverrides: { root: { minHeight: 48, fontSize: '0.95rem' } } },
  },
})
