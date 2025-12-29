'use client';

import { type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, type ButtonProps } from './button';

interface EmptyStateAction {
  label: string;
  onClick: () => void;
  variant?: ButtonProps['variant'];
  icon?: LucideIcon;
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  className?: string;
  compact?: boolean;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  secondaryAction,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center',
        compact ? 'py-8 px-4' : 'py-16 px-6',
        className
      )}
    >
      <div
        className={cn(
          'flex items-center justify-center rounded-full bg-muted mb-4',
          compact ? 'h-12 w-12' : 'h-16 w-16'
        )}
      >
        <Icon
          className={cn(
            'text-muted-foreground',
            compact ? 'h-6 w-6' : 'h-8 w-8'
          )}
        />
      </div>
      <h3
        className={cn(
          'font-semibold text-foreground',
          compact ? 'text-base' : 'text-lg'
        )}
      >
        {title}
      </h3>
      {description && (
        <p
          className={cn(
            'text-muted-foreground mt-1 max-w-sm',
            compact ? 'text-xs' : 'text-sm'
          )}
        >
          {description}
        </p>
      )}
      {(action || secondaryAction) && (
        <div className={cn('flex gap-3 mt-4', compact && 'mt-3')}>
          {action && (
            <Button
              onClick={action.onClick}
              variant={action.variant || 'default'}
              size={compact ? 'sm' : 'default'}
            >
              {action.icon && (
                <action.icon className="h-4 w-4 mr-2" />
              )}
              {action.label}
            </Button>
          )}
          {secondaryAction && (
            <Button
              onClick={secondaryAction.onClick}
              variant={secondaryAction.variant || 'outline'}
              size={compact ? 'sm' : 'default'}
            >
              {secondaryAction.icon && (
                <secondaryAction.icon className="h-4 w-4 mr-2" />
              )}
              {secondaryAction.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

// Pre-configured empty states for common use cases
export function NoDataEmptyState({
  resource,
  action,
  className,
}: {
  resource: string;
  action?: EmptyStateAction;
  className?: string;
}) {
  const { FolderOpen } = require('lucide-react');
  return (
    <EmptyState
      icon={FolderOpen}
      title={`No ${resource} yet`}
      description={`Get started by creating your first ${resource.toLowerCase()}.`}
      action={action}
      className={className}
    />
  );
}

export function SearchEmptyState({
  query,
  onClear,
  className,
}: {
  query: string;
  onClear?: () => void;
  className?: string;
}) {
  const { Search } = require('lucide-react');
  return (
    <EmptyState
      icon={Search}
      title="No results found"
      description={`No matches for "${query}". Try adjusting your search terms.`}
      action={onClear ? { label: 'Clear search', onClick: onClear, variant: 'outline' } : undefined}
      className={className}
    />
  );
}

export function ErrorEmptyState({
  message,
  onRetry,
  className,
}: {
  message?: string;
  onRetry?: () => void;
  className?: string;
}) {
  const { AlertTriangle } = require('lucide-react');
  return (
    <EmptyState
      icon={AlertTriangle}
      title="Something went wrong"
      description={message || 'An error occurred while loading data.'}
      action={onRetry ? { label: 'Try again', onClick: onRetry } : undefined}
      className={className}
    />
  );
}

export function LoadingEmptyState({
  message,
  className,
}: {
  message?: string;
  className?: string;
}) {
  const { Loader2 } = require('lucide-react');
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center py-16 px-6 text-center',
        className
      )}
    >
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground mb-4" />
      <p className="text-sm text-muted-foreground">
        {message || 'Loading...'}
      </p>
    </div>
  );
}
