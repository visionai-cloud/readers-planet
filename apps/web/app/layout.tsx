import type { Metadata, Viewport } from 'next';
import { Hanken_Grotesk, Literata, Noto_Nastaliq_Urdu } from 'next/font/google';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import './globals.css';

// Fonts are downloaded at build time and served from our own domain: no request to Google at runtime.
const hanken = Hanken_Grotesk({ subsets: ['latin'], variable: '--font-hanken', display: 'swap' });
// The store's headlines: Fraunces (SIL Open Font License, beside the file), Google's Latin subset with its corners already softened
// (SOFT 50) and weights 500–800. Half the size of the full variable font next/font/google serves, and it is on every
// first screen.
const fraunces = localFont({
  src: '../assets/fonts/fraunces-latin.woff2',
  weight: '500 800',
  variable: '--font-fraunces',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
});
// The admin's headlines (globals.css): not preloaded, so the store never downloads it.
const literata = Literata({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-literata',
  display: 'swap',
  preload: false,
});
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

export const viewport: Viewport = { themeColor: '#ffffff', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${hanken.variable} ${fraunces.variable} ${literata.variable} ${nastaliq.variable}`}>
      <body>{children}</body>
    </html>
  );
}
