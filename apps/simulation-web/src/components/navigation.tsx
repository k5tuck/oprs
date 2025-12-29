'use client';

import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/providers';
import { MobileNav } from '@/components/mobile-nav';
import { Button } from '@/components/ui/button';
import { LogOut, User } from 'lucide-react';

// Pages that shouldn't show navigation
const noNavRoutes = ['/login', '/signup', '/forgot-password', '/reset-password'];

export function Navigation() {
  const pathname = usePathname();
  const { user, logout, isAuthenticated } = useAuth();

  // Don't show navigation on auth pages
  if (noNavRoutes.includes(pathname)) {
    return null;
  }

  // Don't show navigation if not authenticated
  if (!isAuthenticated) {
    return null;
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-14 items-center justify-between">
        <div className="flex items-center">
          <a className="flex items-center space-x-2" href="/">
            <svg className="h-6 w-6 text-gold-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
              <path d="M2 12h20" />
            </svg>
            <span className="font-bold text-sm sm:text-base">OPRS Simulation Lab</span>
          </a>
          <nav className="hidden md:flex items-center space-x-6 text-sm font-medium ml-6">
            <a
              href="/experiments"
              className={`transition-colors hover:text-foreground/80 ${pathname === '/experiments' ? 'text-gold-500' : 'text-foreground/60'}`}
            >
              Experiments
            </a>
            <a
              href="/simulations"
              className={`transition-colors hover:text-foreground/80 ${pathname === '/simulations' ? 'text-gold-500' : 'text-foreground/60'}`}
            >
              Simulations
            </a>
            <a
              href="/visualize"
              className={`transition-colors hover:text-foreground/80 ${pathname === '/visualize' ? 'text-gold-500' : 'text-foreground/60'}`}
            >
              Visualize
            </a>
            <a
              href="/history"
              className={`transition-colors hover:text-foreground/80 ${pathname === '/history' ? 'text-gold-500' : 'text-foreground/60'}`}
            >
              History
            </a>
            <a
              href="/compare"
              className={`transition-colors hover:text-foreground/80 ${pathname === '/compare' ? 'text-gold-500' : 'text-foreground/60'}`}
            >
              Compare
            </a>
          </nav>
        </div>
        <div className="flex items-center gap-4">
          {/* User info (desktop) */}
          <div className="hidden md:flex items-center gap-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <User className="h-4 w-4" />
              <span>{user?.name || user?.email}</span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={logout}
              className="text-muted-foreground hover:text-foreground"
            >
              <LogOut className="h-4 w-4 mr-2" />
              Sign Out
            </Button>
          </div>
          <MobileNav />
        </div>
      </div>
    </header>
  );
}
