import type { Metadata } from 'next';
import { Inter, Open_Sans, Montserrat } from 'next/font/google';
import { Providers } from '@/components/Providers';
import './globals.css';
import './admin.css';

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
  weight: ['400', '500', '600', '800'],
});

const openSans = Open_Sans({
  variable: '--font-open-sans',
  subsets: ['latin'],
  weight: ['300', '400', '600', '700'],
});

const montserrat = Montserrat({
  variable: '--font-montserrat',
  subsets: ['latin'],
  weight: ['400', '500'],
});

export const metadata: Metadata = {
  title: 'Ordify — WhatsApp AI Commerce Platform',
  description:
    'Manage products, inventory, and orders while customers shop via WhatsApp with Ordify.',
  icons: {
    icon: [{ url: '/ordify-icon.png', type: 'image/png' }],
    apple: [{ url: '/ordify-icon.png', type: 'image/png' }],
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} ${openSans.variable} ${montserrat.variable} antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
