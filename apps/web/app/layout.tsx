import type { Metadata } from 'next';
// One family for the whole product: clear figures for dalasi prices, and
// enough weight range for big headlines and dense dashboard tables. Bundled
// from @fontsource rather than next/font/google, whose build-time download
// from Google failed on Vercel's build servers.
import '@fontsource/onest/latin-400.css';
import '@fontsource/onest/latin-500.css';
import '@fontsource/onest/latin-600.css';
import '@fontsource/onest/latin-700.css';
import '@fontsource/onest/latin-800.css';
import { Providers } from '@/components/Providers';
import './globals.css';
import './marketing.css';
import './admin.css';
import './admin-theme.css';

export const metadata: Metadata = {
  title: 'Ordify: sell and take bookings on WhatsApp',
  description:
    'Ordify answers your customers on WhatsApp, takes orders and bookings, and collects mobile-money payments, while you run the shop from one dashboard.',
  icons: {
    icon: [{ url: '/ordify-icon.png', type: 'image/png' }],
    apple: [{ url: '/ordify-icon.png', type: 'image/png' }],
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#10252b',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
