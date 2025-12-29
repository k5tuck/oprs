import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { Analytics } from '@vercel/analytics/react';
import './globals.css';
import { Providers } from '@/components/providers';
import { Navigation } from '@/components/navigation';
import { RightSidebarProvider } from '@/components/right-sidebar';
import { Toaster } from '@/components/ui/toaster';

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
  title: 'OPRS - Ontological Physics Research System',
  description: 'Multi-agent AI platform for physics research and simulation',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable} font-sans`}>
        <Providers>
          <RightSidebarProvider>
            <div className="min-h-screen bg-background flex">
              <Navigation />
              <main className="flex-1 ml-0 md:ml-64 pt-16 md:pt-0 px-4 pb-6 md:p-6 transition-all duration-300">
                {children}
              </main>
            </div>
            <Toaster />
          </RightSidebarProvider>
          <Analytics />
        </Providers>
      </body>
    </html>
  );
}
