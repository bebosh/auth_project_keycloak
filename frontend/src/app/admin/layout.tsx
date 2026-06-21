import type { ReactNode } from 'react';
import { Navbar } from '@/components/layout/Navbar';

/** Layout con Navbar per tutte le pagine admin. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Navbar />
      {children}
    </>
  );
}
