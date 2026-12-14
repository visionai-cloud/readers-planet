import type { Metadata, Viewport } from 'next';
import { Hanken_Grotesk, Literata, Noto_Nastaliq_Urdu } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

// Fonts are downloaded at build time and served from our own domain: no request to Google at runtime.
const hanken = Hanken_Grotesk({ subsets: ['latin'], variable: '--font-hanken', display: 'swap' });
const literata = Literata({ subsets: ['latin'], weight: ['600', '700'], variable: '--font-literata', display: 'swap' });
const nastaliq = Noto_Nastaliq_Urdu({
  subsets: ['arabic'],
  weight: ['500'],
  variable: '--font-nastaliq',
  display: 'swap',
  preload: false,
});

export const metadata: Metadata = {
  title: { default: 'Readers Planet', template: '%s · Readers Planet' },
  description: 'Online bookstore for Pakistan.',
  // Stay out of search engines until launch; staging never sets this.
  robots: process.env.ALLOW_INDEXING === 'true' ? undefined : { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: '#172033', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${hanken.variable} ${literata.variable} ${nastaliq.variable}`}>
      <body>{children}</body>
    </html>
  );
}
