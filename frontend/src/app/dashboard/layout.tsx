import type { ReactNode } from 'react';
import { Navbar } from '@/components/layout/Navbar';

/** Layout con Navbar per tutte le pagine della dashboard. */
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Navbar />
      {children}
    </>
  );
}
