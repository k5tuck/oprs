import { type ClassValue, clsx } from 'clsx';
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

/**
 * Format a number in scientific notation.
 */
export function formatScientific(value: number, precision: number = 2): string {
  if (value === 0) return '0';
  const exp = Math.floor(Math.log10(Math.abs(value)));
  const mantissa = value / Math.pow(10, exp);
  return `${mantissa.toFixed(precision)}×10^${exp}`;
}

/**
 * Convert energy density to displayable units.
 * Input is in J/m³, output is formatted string.
 */
export function formatEnergyDensity(value: number): string {
  const abs = Math.abs(value);
  if (abs < 1e-6) {
    return `${(value * 1e9).toFixed(2)} nJ/m³`;
  } else if (abs < 1e-3) {
    return `${(value * 1e6).toFixed(2)} µJ/m³`;
  } else if (abs < 1) {
    return `${(value * 1e3).toFixed(2)} mJ/m³`;
  } else if (abs < 1e3) {
    return `${value.toFixed(2)} J/m³`;
  } else if (abs < 1e6) {
    return `${(value / 1e3).toFixed(2)} kJ/m³`;
  } else {
    return formatScientific(value) + ' J/m³';
  }
}

/**
 * Physical constants for vacuum energy calculations.
 */
export const PHYSICAL_CONSTANTS = {
  HBAR: 1.054571817e-34, // Reduced Planck constant (J·s)
  C: 299792458.0,        // Speed of light (m/s)
  PI: Math.PI,
  G: 6.67430e-11,        // Gravitational constant (m³/kg/s²)
} as const;

/**
 * Calculate Casimir energy density for parallel plates.
 */
export function casimirEnergyDensity(separationMeters: number): number {
  const { HBAR, C, PI } = PHYSICAL_CONSTANTS;
  const a = separationMeters;
  return -(PI * PI * HBAR * C) / (720 * Math.pow(a, 4));
}
