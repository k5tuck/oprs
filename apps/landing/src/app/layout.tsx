import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/next';
import './globals.css';

const geistSans = localFont({
  src: './fonts/GeistVF.woff',
  variable: '--font-sans',
  weight: '100 900',
});

const geistMono = localFont({
  src: './fonts/GeistMonoVF.woff',
  variable: '--font-mono',
  weight: '100 900',
});

export const metadata: Metadata = {
  title: 'Binelek - Ontological Physics Research Platform',
  description:
    'A cutting-edge research platform combining AI agents, Casimir effect simulations, and electromagnetic field analysis to push the boundaries of physics research.',
  keywords: [
    'Casimir effect',
    'quantum vacuum',
    'physics simulation',
    'FDTD',
    'electromagnetic',
    'research platform',
    'AI agents',
  ],
  authors: [{ name: 'Binelek' }],
  openGraph: {
    title: 'Binelek - Ontological Physics Research Platform',
    description:
      'A cutting-edge research platform for quantum vacuum and electromagnetic research.',
    url: 'https://binelek.io',
    siteName: 'Binelek',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Binelek - Ontological Physics Research Platform',
    description:
      'A cutting-edge research platform for quantum vacuum and electromagnetic research.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className={`${geistSans.variable} ${geistMono.variable} font-sans`}>
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
