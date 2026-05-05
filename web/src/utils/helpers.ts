import { format, isValid } from 'date-fns';
import type { Bill, Expense } from '../types';

// Bills use timestamp (Unix ms), Expenses use date (Unix ms)
const toDate = (val: number | undefined | null): Date | null => {
  if (!val) return null;
  const d = new Date(val);
  return isValid(d) ? d : null;
};

export const fmt = {
  currency: (n: number | undefined | null, symbol = '₹'): string =>
    `${symbol}${Number(n || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`,

  number: (n: number | undefined | null): string =>
    Number(n || 0).toLocaleString('en-IN'),

  date: (val: number | undefined | null): string => {
    const d = toDate(val);
    return d ? format(d, 'dd MMM yyyy') : '—';
  },

  dateTime: (val: number | undefined | null): string => {
    const d = toDate(val);
    return d ? format(d, 'dd MMM yyyy, hh:mm a') : '—';
  },

  shortDate: (val: number | undefined | null): string => {
    const d = toDate(val);
    return d ? format(d, 'dd MMM') : '—';
  },
};

export interface ChartPoint { label: string; total: number; }

// Bills use b.timestamp (Unix ms) and b.grandTotal
export const getLast7Days = (bills: Bill[]): ChartPoint[] => {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const label  = format(d, 'EEE');
    const dayStr = d.toDateString();
    const total  = bills
      .filter(b => b.timestamp && new Date(b.timestamp).toDateString() === dayStr)
      .reduce((s, b) => s + (b.grandTotal || 0), 0);
    return { label, total };
  });
};

export const getMonthlyTrend = (bills: Bill[]): ChartPoint[] => {
  const months: Record<string, number> = {};
  bills.forEach(b => {
    const d = b.timestamp ? new Date(b.timestamp) : null;
    if (!d) return;
    const key = format(d, 'MMM yy');
    months[key] = (months[key] || 0) + (b.grandTotal || 0);
  });
  return Object.entries(months)
    .map(([label, total]) => ({ label, total }))
    .slice(-6);
};

export interface TopProduct { name: string; sold: number; }

export const getTopProducts = (bills: Bill[]): TopProduct[] => {
  const counts: Record<string, number> = {};
  bills.forEach(b => {
    (b.items || []).forEach(item => {
      counts[item.name] = (counts[item.name] || 0) + (item.quantity || 1);
    });
  });
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, sold]) => ({ name, sold }));
};

export const exportToCSV = (data: Record<string, unknown>[], filename: string): void => {
  if (!data.length) return;
  const keys = Object.keys(data[0]);
  const csv  = [
    keys.join(','),
    ...data.map(row => keys.map(k => `"${row[k] ?? ''}"`).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = `${filename}.csv`; a.click();
  URL.revokeObjectURL(url);
};

// GST rate options matching mobile app
export const GST_RATES = [0, 5, 12, 18, 28] as const;
export type GstRate = typeof GST_RATES[number];

// Unit options matching mobile app
export const UNITS = ['Piece', 'Kg', 'Gram', 'Liter', 'ML'] as const;
export type Unit = typeof UNITS[number];
