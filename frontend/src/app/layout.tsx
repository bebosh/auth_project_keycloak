import type { Metadata } from 'next';
import { ThemeRegistry } from '@/components/layout/ThemeRegistry';
import { Providers } from '@/components/layout/Providers';

export const metadata: Metadata = {
  title: { default: 'Travel App', template: '%s | Travel App' },
  description: 'Pianifica i tuoi itinerari di viaggio',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it">
      <body>
        <ThemeRegistry>
          <Providers>{children}</Providers>
        </ThemeRegistry>
      </body>
    </html>
  );
}
