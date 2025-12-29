import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { Providers } from '@/components/providers';
import { Navigation } from '@/components/navigation';

const geistSans = localFont({
  src: './fonts/GeistVF.woff',
  variable: '--font-geist-sans',
  weight: '100 900',
});

const geistMono = localFont({
  src: './fonts/GeistMonoVF.woff',
  variable: '--font-geist-mono',
  weight: '100 900',
});

export const metadata: Metadata = {
  title: 'OPRS Simulation Lab',
  description: 'Physics simulations, OpenFOAM/ParaView visualization, and experiment management for OPRS',
  keywords: ['physics simulation', 'OpenFOAM', 'ParaView', 'vacuum energy', 'casimir effect', 'warp drive', 'CFD', 'scientific visualization'],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased min-h-screen`}
      >
        <Providers>
          <Navigation />
          <main className="flex-1">{children}</main>
          <footer className="border-t py-4 md:py-0">
            <div className="container flex flex-col items-center justify-between gap-2 md:h-14 md:flex-row">
              <p className="text-center text-xs sm:text-sm leading-loose text-muted-foreground md:text-left">
                OPRS - Ontological Physics Research System
              </p>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
