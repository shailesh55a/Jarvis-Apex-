import React from 'react';
import type {DataBadge, GateStatus} from '../../types/terminal';

export function formatINR(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return (
    '₹' +
    Number(value).toLocaleString('en-IN', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
  );
}

export function formatSignedINR(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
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

export function formatISTTime(input: number | string | Date | null | undefined, withSeconds = false): string {
  if (input === null || input === undefined) return '—';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return String(input);
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      ...(withSeconds ? {second: '2-digit'} : {}),
      hour12: true,
    }).format(date) + ' IST'
  );
}

export function formatISTDateTime(input: number | string | Date | null | undefined): string {
  if (input === null || input === undefined) return '—';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return String(input);
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date) + ' IST'
  );
}

export const HonestyBadge: React.FC<{badge: DataBadge; compact?: boolean}> = ({badge, compact}) => {
  const tone =
    badge === 'LIVE'
      ? 'text-[#16A34A]'
      : badge === 'SIMULATED / PAPER'
        ? 'text-[#5B6675]'
        : 'text-[#DC2626]';
  const label = compact && badge === 'SIMULATED / PAPER' ? 'SIMULATED / PAPER' : badge;
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${tone}`}>
      {badge === 'LIVE' && <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A] live-dot" />}
      {label}
    </span>
  );
};

export const GateStatusText: React.FC<{status: GateStatus}> = ({status}) => {
  const cls =
    status === 'PASS'
      ? 'text-[#16A34A]'
      : status === 'FAIL'
        ? 'text-[#DC2626]'
        : status === 'WARNING'
          ? 'text-[#1B2430]'
          : 'text-[#5B6675]';
  return (
    <span className={`text-xs font-medium whitespace-nowrap shrink-0 ${cls}`}>
      {status === 'DATA_UNAVAILABLE' ? 'UNAVAILABLE' : status}
    </span>
  );
};
