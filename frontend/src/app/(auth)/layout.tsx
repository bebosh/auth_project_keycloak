import type { ReactNode } from 'react';

/** Layout centrato per le pagine di autenticazione (senza Navbar). */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f5f5f5',
      }}
    >
      {children}
    </main>
  );
}
