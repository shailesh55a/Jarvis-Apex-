import React, { useEffect, useState } from 'react';
import { AlertTriangle, Inbox, RefreshCw, WifiOff } from 'lucide-react';
import { formatINR } from '../../domain/calculations';

interface FlashPriceProps {
  value: number;
  flash?: 'up' | 'down' | null;
  decimals?: number;
  showSymbol?: boolean;
  className?: string;
}

export const FlashPrice: React.FC<FlashPriceProps> = ({
  value,
  flash,
  decimals = 2,
  showSymbol = true,
  className = '',
}) => {
  const [animClass, setAnimClass] = useState('');

  useEffect(() => {
    if (!flash) return;
    setAnimClass(flash === 'up' ? 'flash-gain' : 'flash-loss');
    const timer = setTimeout(() => setAnimClass(''), 620);
    return () => clearTimeout(timer);
  }, [value, flash]);

  return (
    <span
      className={`tabular-nums rounded px-1 py-0.5 transition-colors inline-block text-right ${animClass} ${className}`}
    >
      {formatINR(value, { decimals, showSymbol })}
    </span>
  );
};

interface ChangeTextProps {
  change: number;
  pct: number;
  compact?: boolean;
  className?: string;
}

export const ChangeText: React.FC<ChangeTextProps> = ({ change, pct, compact = false, className = '' }) => {
  const isPos = change > 0;
  const isNeg = change < 0;
  const color = isPos ? 'text-[#22C55E]' : isNeg ? 'text-[#EF4444]' : 'text-[#94A3B8]';
  const sign = isPos ? '+' : '';
  return (
    <span className={`tabular-nums text-right ${color} ${className}`}>
      {compact
        ? `${sign}${pct.toFixed(2)}%`
        : `${sign}${change.toFixed(2)} (${sign}${pct.toFixed(2)}%)`}
    </span>
  );
};

interface BadgeProps {
  children: React.ReactNode;
  tone?: 'paper' | 'accent' | 'gain' | 'loss' | 'warning' | 'neutral' | 'itm' | 'atm' | 'otm';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ children, tone = 'neutral', className = '' }) => {
  const styles: Record<NonNullable<BadgeProps['tone']>, string> = {
    paper: 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/40',
    accent: 'bg-[#14B8A6]/15 text-[#14B8A6] border border-[#14B8A6]/35',
    gain: 'bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/30',
    loss: 'bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30',
    warning: 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30',
    neutral: 'bg-[#252C38] text-[#CBD5E1] border border-[#2A313C]',
    itm: 'bg-[#22C55E]/15 text-[#4ADE80] border border-[#22C55E]/35',
    atm: 'bg-[#14B8A6]/20 text-[#2DD4BF] border border-[#14B8A6]/45',
    otm: 'bg-[#2A313C]/70 text-[#94A3B8] border border-[#3B4453]',
  };
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded ${styles[tone]} ${className}`}
    >
      {children}
    </span>
  );
};

export const Skeleton: React.FC<{ className?: string }> = ({ className = 'h-4 w-full' }) => (
  <div className={`skeleton-shimmer rounded ${className}`} aria-hidden="true" />
);

export const SkeletonList: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="space-y-2.5">
    {Array.from({ length: rows }).map((_, i) => (
      <div
        key={i}
        className="flex items-center justify-between p-3 rounded-xl bg-[#1A1F27] border border-[#2A313C]"
      >
        <div className="space-y-1.5 w-1/2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-2.5 w-32" />
        </div>
        <div className="space-y-1.5 flex flex-col items-end">
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="h-2.5 w-14" />
        </div>
      </div>
    ))}
  </div>
);

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
  icon,
}) => (
  <div className="flex flex-col items-center justify-center text-center px-5 py-10 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
    <div className="w-11 h-11 rounded-full bg-[#252C38] flex items-center justify-center text-[#94A3B8] mb-3">
      {icon ?? <Inbox className="w-5 h-5" />}
    </div>
    <h3 className="text-sm font-semibold text-[#F1F5F9]">{title}</h3>
    <p className="text-xs text-[#94A3B8] mt-1 max-w-[260px]">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-4 min-h-[44px] px-4 rounded-lg bg-[#14B8A6] text-[#0F1217] text-xs font-semibold hover:bg-[#0D9488] transition-colors cursor-pointer"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
}

export const ErrorState: React.FC<ErrorStateProps> = ({ message, onRetry }) => (
  <div className="flex flex-col items-center justify-center text-center px-5 py-8 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/35">
    <AlertTriangle className="w-6 h-6 text-[#EF4444] mb-2" />
    <p className="text-sm font-semibold text-[#FCA5A5]">Something went wrong</p>
    <p className="text-xs text-[#CBD5E1] mt-1">{message}</p>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 min-h-[44px] px-4 rounded-lg bg-[#1A1F27] border border-[#2A313C] text-xs font-semibold text-white flex items-center gap-2 hover:bg-[#252C38] cursor-pointer"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        Retry
      </button>
    )}
  </div>
);

export const OfflineBanner: React.FC<{ onReconnect: () => void }> = ({ onReconnect }) => (
  <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#F59E0B]/15 border-b border-[#F59E0B]/35 text-[#FDE68A] text-xs">
    <div className="flex items-center gap-2 min-w-0">
      <WifiOff className="w-4 h-4 shrink-0 text-[#F59E0B]" />
      <span className="truncate font-medium">Offline mode — showing last saved prices</span>
    </div>
    <button
      type="button"
      onClick={onReconnect}
      className="min-h-[32px] px-2.5 rounded-md bg-[#F59E0B] text-[#0F1217] font-semibold text-[11px] shrink-0 cursor-pointer"
    >
      Go Live
    </button>
  </div>
);

export const SectionHeader: React.FC<{
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, actionLabel, onAction }) => (
  <div className="flex items-center justify-between mb-2.5">
    <h2 className="text-[13px] font-semibold text-[#E2E8F0] tracking-tight">{title}</h2>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="min-h-[36px] px-2 text-xs font-medium text-[#14B8A6] hover:text-[#2DD4BF] cursor-pointer"
      >
        {actionLabel}
      </button>
    )}
  </div>
);
