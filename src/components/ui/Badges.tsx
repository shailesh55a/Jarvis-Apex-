import React from 'react';
import type {DataBadge, GateStatus} from '../../types/terminal';

export function formatINR(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return '₹' + Number(value).toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatSignedINR(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}₹${Math.abs(value).toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

export function formatNum(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return Number(value).toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export const HonestyBadge: React.FC<{badge: DataBadge; compact?: boolean}> = ({badge, compact}) => {
  const styles =
    badge === 'LIVE'
      ? 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10'
      : badge === 'SIMULATED / PAPER'
        ? 'text-amber-300 border-amber-500/30 bg-amber-500/10'
        : 'text-rose-400 border-rose-500/30 bg-rose-500/10';
  const label = compact
    ? badge === 'SIMULATED / PAPER' ? 'SIMULATED' : badge
    : badge;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wide whitespace-nowrap shrink-0 ${styles}`}>
      {badge === 'LIVE' && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 live-dot" />}
      {label}
    </span>
  );
};

export const GateStatusText: React.FC<{status: GateStatus}> = ({status}) => {
  const cls =
    status === 'PASS'
      ? 'text-emerald-400'
      : status === 'FAIL'
        ? 'text-rose-400'
        : status === 'WARNING'
          ? 'text-amber-300'
          : 'text-slate-400';
  return (
    <span className={`font-mono text-[11px] font-semibold tracking-wide whitespace-nowrap shrink-0 ${cls}`}>
      {status}
    </span>
  );
};
