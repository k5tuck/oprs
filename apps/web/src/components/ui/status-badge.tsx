'use client';

import { cn } from '@/lib/utils';
import { type LucideIcon, CheckCircle, Clock, XCircle, Loader2, AlertCircle, Pause, Play } from 'lucide-react';

type StatusType =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'draft'
  | 'active'
  | 'paused'
  | 'archived'
  | 'validated'
  | 'refuted'
  | 'testing'
  | 'proposed'
  | 'refined';

interface StatusConfig {
  label: string;
  icon: LucideIcon;
  className: string;
}

const statusConfigs: Record<StatusType, StatusConfig> = {
  pending: {
    label: 'Pending',
    icon: Clock,
    className: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400',
  },
  running: {
    label: 'Running',
    icon: Loader2,
    className: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
  },
  completed: {
    label: 'Completed',
    icon: CheckCircle,
    className: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
  },
  failed: {
    label: 'Failed',
    icon: XCircle,
    className: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
  },
  draft: {
    label: 'Draft',
    icon: Clock,
    className: 'bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-400',
  },
  active: {
    label: 'Active',
    icon: Play,
    className: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
  },
  paused: {
    label: 'Paused',
    icon: Pause,
    className: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400',
  },
  archived: {
    label: 'Archived',
    icon: Clock,
    className: 'bg-gray-100 text-gray-600 dark:bg-gray-900/30 dark:text-gray-500',
  },
  validated: {
    label: 'Validated',
    icon: CheckCircle,
    className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400',
  },
  refuted: {
    label: 'Refuted',
    icon: XCircle,
    className: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
  },
  testing: {
    label: 'Testing',
    icon: Loader2,
    className: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400',
  },
  proposed: {
    label: 'Proposed',
    icon: AlertCircle,
    className: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
  },
  refined: {
    label: 'Refined',
    icon: CheckCircle,
    className: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-400',
  },
};

interface StatusBadgeProps {
  status: StatusType | string;
  showIcon?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function StatusBadge({
  status,
  showIcon = true,
  size = 'md',
  className,
}: StatusBadgeProps) {
  const config = statusConfigs[status as StatusType] || {
    label: status.charAt(0).toUpperCase() + status.slice(1),
    icon: Clock,
    className: 'bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-400',
  };

  const Icon = config.icon;
  const isAnimated = status === 'running' || status === 'testing';

  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5 gap-1',
    md: 'text-xs px-2.5 py-1 gap-1.5',
    lg: 'text-sm px-3 py-1.5 gap-2',
  };

  const iconSizes = {
    sm: 'h-3 w-3',
    md: 'h-3.5 w-3.5',
    lg: 'h-4 w-4',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center font-medium rounded-full',
        sizeClasses[size],
        config.className,
        className
      )}
    >
      {showIcon && (
        <Icon
          className={cn(
            iconSizes[size],
            isAnimated && 'animate-spin'
          )}
        />
      )}
      {config.label}
    </span>
  );
}

interface ConfidenceBadgeProps {
  value: number;
  showLabel?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function ConfidenceBadge({
  value,
  showLabel = true,
  size = 'md',
  className,
}: ConfidenceBadgeProps) {
  const percentage = Math.round(value * 100);

  let colorClass = 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400';
  if (percentage >= 80) {
    colorClass = 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400';
  } else if (percentage >= 60) {
    colorClass = 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400';
  } else if (percentage >= 40) {
    colorClass = 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400';
  }

  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5',
    md: 'text-xs px-2.5 py-1',
    lg: 'text-sm px-3 py-1.5',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center font-medium rounded-full',
        sizeClasses[size],
        colorClass,
        className
      )}
    >
      {showLabel && <span className="mr-1">Confidence:</span>}
      {percentage}%
    </span>
  );
}

interface ProgressBadgeProps {
  value: number;
  max?: number;
  showLabel?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function ProgressBadge({
  value,
  max = 100,
  showLabel = true,
  size = 'md',
  className,
}: ProgressBadgeProps) {
  const percentage = Math.round((value / max) * 100);

  const sizeClasses = {
    sm: 'text-xs h-5',
    md: 'text-xs h-6',
    lg: 'text-sm h-7',
  };

  const barWidths = {
    sm: 'w-12',
    md: 'w-16',
    lg: 'w-20',
  };

  return (
    <div className={cn('inline-flex items-center gap-2', className)}>
      <div
        className={cn(
          'bg-muted rounded-full overflow-hidden',
          sizeClasses[size],
          barWidths[size]
        )}
      >
        <div
          className="h-full bg-primary transition-all duration-300"
          style={{ width: `${percentage}%` }}
        />
      </div>
      {showLabel && (
        <span className={cn('text-muted-foreground', size === 'sm' ? 'text-xs' : 'text-sm')}>
          {percentage}%
        </span>
      )}
    </div>
  );
}
