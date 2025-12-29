import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(value: number, precision = 2): string {
  if (Math.abs(value) < 1e-10) return '0';
  if (Math.abs(value) < 0.001 || Math.abs(value) >= 1e6) {
    return value.toExponential(precision);
  }
  return value.toFixed(precision);
}

export function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
