// Root Layout

import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: process.env.SITE_URL ? new URL(process.env.SITE_URL) : undefined,
  title: {
    default: 'Atlas Usaha — Analisis Lokasi Usaha Retail/F&B',
    template: '%s | Atlas Usaha',
  },
  description: 'Aplikasi peta interaktif untuk menganalisis kelayakan lokasi usaha retail/F&B di Indonesia menggunakan data OpenStreetMap. Klik lokasi untuk mendapatkan skor instan 0-100 dengan rincian komprehensif.',
  keywords: [
    'lokasi usaha',
    'analisis kelayakan',
    'retail',
    'F&B',
    'peta interaktif',
    'OpenStreetMap',
    'Indonesia',
    'spatial analysis',
    'business intelligence',
  ],
  authors: [{ name: 'Dwi Agus Cahyo Ilahi' }],
  creator: 'Atlas Usaha',
  publisher: 'Atlas Usaha',
  robots: 'index, follow',
  openGraph: {
    type: 'website',
    locale: 'id_ID',
    url: process.env.SITE_URL,
    siteName: 'Atlas Usaha',
    title: 'Atlas Usaha — Analisis Lokasi Usaha',
    description: 'Analisis kelayakan lokasi usaha retail/F&B dengan data real-time OpenStreetMap',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Atlas Usaha - Peta Analisis Lokasi',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Atlas Usaha',
    description: 'Analisis kelayakan lokasi usaha retail/F&B Indonesia',
    images: ['/og-image.png'],
  },
  verification: {
    google: 'google-site-verification-code',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0f172a' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://nominatim.openstreetmap.org" />
        <link rel="preconnect" href="https://overpass-api.de" />
        <link rel="preconnect" href="https://{s}.basemaps.cartocdn.com" />
      </head>
      <body className="font-sans antialiased min-h-screen flex flex-col">
        {children}
      </body>
    </html>
  );
}