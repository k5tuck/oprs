'use client';

import { useState, createContext, useContext, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  X,
  PanelRightOpen,
  PanelRightClose,
  Sparkles,
  Activity,
  Bell,
  Settings,
  HelpCircle,
  Zap,
  Brain,
  Lightbulb,
  ChevronRight,
} from 'lucide-react';

// Context for controlling the sidebar from anywhere
interface RightSidebarContextType {
  isOpen: boolean;
  toggle: () => void;
  open: () => void;
  close: () => void;
  setContent: (content: ReactNode) => void;
}

const RightSidebarContext = createContext<RightSidebarContextType | null>(null);

export function useRightSidebar() {
  const context = useContext(RightSidebarContext);
  if (!context) {
    throw new Error('useRightSidebar must be used within RightSidebarProvider');
  }
  return context;
}

interface RightSidebarProviderProps {
  children: ReactNode;
}

export function RightSidebarProvider({ children }: RightSidebarProviderProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [customContent, setCustomContent] = useState<ReactNode>(null);

  const toggle = () => setIsOpen(!isOpen);
  const open = () => setIsOpen(true);
  const close = () => setIsOpen(false);
  const setContent = (content: ReactNode) => setCustomContent(content);

  return (
    <RightSidebarContext.Provider value={{ isOpen, toggle, open, close, setContent }}>
      {children}
      <RightSidebar isOpen={isOpen} onClose={close} customContent={customContent} />
      <SidebarToggleButton isOpen={isOpen} onClick={toggle} />
    </RightSidebarContext.Provider>
  );
}

interface RightSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  customContent?: ReactNode;
}

function RightSidebar({ isOpen, onClose, customContent }: RightSidebarProps) {
  return (
    <>
      {/* Backdrop */}
      <div
        className={cn(
          'fixed inset-0 bg-black/20 backdrop-blur-sm z-40 transition-opacity duration-300 md:hidden',
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        )}
        onClick={onClose}
      />

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed top-0 right-0 h-full w-full sm:w-80 bg-background border-l shadow-xl z-50',
          'transform transition-transform duration-300 ease-in-out',
          isOpen ? 'translate-x-0' : 'translate-x-full'
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <h2 className="font-semibold">Quick Actions</h2>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {customContent || <DefaultSidebarContent />}
        </div>
      </aside>
    </>
  );
}

function DefaultSidebarContent() {
  return (
    <div className="space-y-6">
      {/* Quick Actions */}
      <div className="space-y-2">
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          Quick Actions
        </h3>
        <div className="space-y-1">
          <QuickActionItem
            icon={Zap}
            label="Run Simulation"
            description="Start a new calculation"
            href="/simulations"
          />
          <QuickActionItem
            icon={Brain}
            label="Generate Hypothesis"
            description="AI-powered theory generation"
            href="/hypotheses"
          />
          <QuickActionItem
            icon={Lightbulb}
            label="Explore Insights"
            description="View research insights"
            href="/insights"
          />
        </div>
      </div>

      {/* Activity Feed */}
      <div className="space-y-2">
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          Recent Activity
        </h3>
        <div className="space-y-2">
          <ActivityItem
            icon={Activity}
            title="Simulation completed"
            description="Casimir force calculation finished"
            time="2 min ago"
          />
          <ActivityItem
            icon={Lightbulb}
            title="New hypothesis generated"
            description="Vacuum energy fluctuations"
            time="15 min ago"
          />
          <ActivityItem
            icon={Bell}
            title="Paper imported"
            description="arXiv:2312.12345 added"
            time="1 hour ago"
          />
        </div>
      </div>

      {/* System Status */}
      <div className="space-y-2">
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          System Status
        </h3>
        <div className="p-3 rounded-lg bg-muted/50 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">API Status</span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-green-500" />
              Online
            </span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">AI Agents</span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-green-500" />
              3 Active
            </span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Simulations</span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-yellow-500 animate-pulse" />
              1 Running
            </span>
          </div>
        </div>
      </div>

      {/* Help & Settings */}
      <div className="space-y-1 pt-4 border-t">
        <button className="w-full flex items-center gap-3 p-3 rounded-md hover:bg-muted transition-colors text-sm">
          <HelpCircle className="h-4 w-4 text-muted-foreground" />
          <span>Help & Documentation</span>
        </button>
        <button className="w-full flex items-center gap-3 p-3 rounded-md hover:bg-muted transition-colors text-sm">
          <Settings className="h-4 w-4 text-muted-foreground" />
          <span>Settings</span>
        </button>
      </div>
    </div>
  );
}

function QuickActionItem({
  icon: Icon,
  label,
  description,
  href,
}: {
  icon: typeof Zap;
  label: string;
  description: string;
  href: string;
}) {
  return (
    <a
      href={href}
      className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors group"
    >
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 group-hover:bg-primary/20 transition-colors">
        <Icon className="h-4 w-4 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground truncate">{description}</p>
      </div>
      <ChevronRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
    </a>
  );
}

function ActivityItem({
  icon: Icon,
  title,
  description,
  time,
}: {
  icon: typeof Activity;
  title: string;
  description: string;
  time: string;
}) {
  return (
    <div className="flex items-start gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors">
      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted">
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground truncate">{description}</p>
      </div>
      <span className="text-xs text-muted-foreground whitespace-nowrap">{time}</span>
    </div>
  );
}

function SidebarToggleButton({
  isOpen,
  onClick,
}: {
  isOpen: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="outline"
      size="icon"
      onClick={onClick}
      className={cn(
        'fixed right-4 bottom-4 z-30 h-12 w-12 rounded-full shadow-lg',
        'bg-background hover:bg-muted transition-all duration-300',
        'md:right-6 md:bottom-6',
        isOpen && 'opacity-0 pointer-events-none'
      )}
    >
      <PanelRightOpen className="h-5 w-5" />
      <span className="sr-only">Open sidebar</span>
    </Button>
  );
}

export { RightSidebar, DefaultSidebarContent };
