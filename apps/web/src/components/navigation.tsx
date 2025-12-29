'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Route } from 'next';
import {
  Atom,
  BookOpen,
  Bot,
  Home,
  Layers,
  Lightbulb,
  LineChart,
  Settings,
  Zap,
  ChevronLeft,
  ChevronRight,
  FunctionSquare,
  Brain,
  Menu,
  X,
  HelpCircle,
  Rocket,
  Flame,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useState, useEffect } from 'react';

const navItems: Array<{ href: Route; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { href: '/' as Route, label: 'Dashboard', icon: Home },
  { href: '/guide' as Route, label: 'Workflow Guide', icon: HelpCircle },
  { href: '/research' as Route, label: 'Research', icon: BookOpen },
  { href: '/hypotheses' as Route, label: 'Hypotheses', icon: Brain },
  { href: '/simulations' as Route, label: 'Simulations', icon: Atom },
  { href: '/warp-visualization' as Route, label: 'Warp Drive', icon: Rocket },
  { href: '/fusion-visualization' as Route, label: 'Fusion Drive', icon: Flame },
  { href: '/equations' as Route, label: 'Equations', icon: FunctionSquare },
  { href: '/agents' as Route, label: 'AI Agents', icon: Bot },
  { href: '/knowledge' as Route, label: 'Knowledge Graph', icon: Layers },
  { href: '/insights' as Route, label: 'Insights', icon: Lightbulb },
  { href: '/analytics' as Route, label: 'Analytics', icon: LineChart },
  { href: '/settings' as Route, label: 'Settings', icon: Settings },
];

export function Navigation() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Prevent body scroll when mobile menu is open
  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  // Don't show navigation on login/signup pages
  if (pathname === '/login' || pathname === '/signup') {
    return null;
  }

  return (
    <>
      {/* Mobile Header */}
      <header className="fixed left-0 right-0 top-0 z-50 flex h-14 items-center justify-between border-b bg-background px-4 md:hidden">
        <div className="flex items-center gap-2">
          <Zap className="h-6 w-6 text-primary" />
          <span className="font-bold text-lg">OPRS</span>
        </div>
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="p-2 rounded-lg hover:bg-secondary"
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </header>

      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar - Desktop (fixed) / Mobile (slide-in) */}
      <aside
        className={cn(
          'fixed left-0 top-0 z-50 h-screen border-r bg-background transition-all duration-300',
          // Desktop styles
          'hidden md:block',
          collapsed ? 'md:w-16' : 'md:w-64',
        )}
      >
        <div className="flex h-full flex-col">
          {/* Logo */}
          <div className="flex h-16 items-center justify-between border-b px-4">
            <div className={cn('flex items-center gap-2', collapsed && 'justify-center w-full')}>
              <Zap className="h-6 w-6 text-primary flex-shrink-0" />
              {!collapsed && <span className="font-bold text-lg">OPRS</span>}
            </div>
            {!collapsed && (
              <button
                onClick={() => setCollapsed(true)}
                className="p-1 rounded hover:bg-secondary"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Navigation Links */}
          <nav className="flex-1 overflow-y-auto p-4">
            <ul className="space-y-2">
              {navItems.map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className={cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2 transition-colors',
                      pathname === href
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                      collapsed && 'justify-center px-2'
                    )}
                    title={collapsed ? label : undefined}
                  >
                    <Icon className="h-5 w-5 flex-shrink-0" />
                    {!collapsed && <span>{label}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Collapse Toggle (when collapsed) */}
          {collapsed && (
            <div className="border-t p-4">
              <button
                onClick={() => setCollapsed(false)}
                className="w-full flex justify-center p-2 rounded hover:bg-secondary"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Footer */}
          {!collapsed && (
            <div className="border-t p-4">
              <p className="text-xs text-muted-foreground text-center">
                Ontological Physics Research System
              </p>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Sidebar */}
      <aside
        className={cn(
          'fixed left-0 top-14 z-50 h-[calc(100vh-3.5rem)] w-72 border-r bg-background transition-transform duration-300 ease-in-out md:hidden',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <nav className="flex-1 overflow-y-auto p-4">
          <ul className="space-y-1">
            {navItems.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  className={cn(
                    'flex items-center gap-3 rounded-lg px-4 py-3 transition-colors',
                    pathname === href
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                  )}
                >
                  <Icon className="h-5 w-5 flex-shrink-0" />
                  <span className="text-base">{label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="absolute bottom-0 left-0 right-0 border-t p-4">
          <p className="text-xs text-muted-foreground text-center">
            Ontological Physics Research System
          </p>
        </div>
      </aside>
    </>
  );
}
