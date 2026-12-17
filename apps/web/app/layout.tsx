import type { Metadata } from 'next';
import { Onest } from 'next/font/google';
import { Providers } from '@/components/Providers';
import './globals.css';
import './marketing.css';
import './admin.css';
import './admin-theme.css';

// One family for the whole product: clear figures for dalasi prices, and
// enough weight range for big headlines and dense dashboard tables.
const onest = Onest({
  variable: '--font-onest',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
});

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
      <body className={`${onest.variable} antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
