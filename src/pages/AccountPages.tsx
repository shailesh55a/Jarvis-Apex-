import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  BellRing,
  CheckCheck,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
  User,
  Wallet,
  WifiOff,
} from 'lucide-react';
import { formatINR, formatIST } from '../domain/calculations';
import { useApexStore } from '../store/useApexStore';
import { Badge, EmptyState } from '../components/ui/Common';

const SubHeader: React.FC<{ title: string; subtitle?: string }> = ({ title, subtitle }) => {
  const navigate = useNavigate();
  return (
    <div className="flex items-center gap-2 mb-3">
      <button
        type="button"
        onClick={() => navigate(-1)}
        aria-label="Go back"
        className="w-11 h-11 rounded-xl bg-[#1A1F27] border border-[#2A313C] flex items-center justify-center text-[#CBD5E1] cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
      </button>
      <div>
        <h1 className="text-base font-bold text-white">{title}</h1>
        {subtitle && <p className="text-[11px] text-[#94A3B8]">{subtitle}</p>}
      </div>
    </div>
  );
};

// 1. Notifications
export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const { notifications, markAllNotificationsRead, clearNotifications } = useApexStore();

  return (
    <div className="space-y-3">
      <SubHeader title="Notifications" subtitle="Orders, alerts, and risk events" />
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate('/account/alerts')}
          className="min-h-[40px] px-3 rounded-lg bg-[#14B8A6]/15 border border-[#14B8A6]/40 text-xs font-semibold text-[#14B8A6] flex items-center gap-1.5 cursor-pointer"
        >
          <BellRing className="w-3.5 h-3.5" />
          Manage Price Alerts
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={markAllNotificationsRead}
            className="min-h-[40px] px-2.5 rounded-lg bg-[#1A1F27] border border-[#2A313C] text-[11px] font-medium text-[#CBD5E1] flex items-center gap-1 cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Read All
          </button>
          <button
            type="button"
            onClick={clearNotifications}
            aria-label="Clear notifications"
            className="min-h-[40px] min-w-[40px] rounded-lg bg-[#1A1F27] border border-[#2A313C] text-[#94A3B8] flex items-center justify-center cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          title="All caught up"
          description="No unread notifications right now."
          icon={<Bell className="w-5 h-5" />}
        />
      ) : (
        <div className="space-y-2">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`p-3 rounded-xl border ${
                n.read
                  ? 'bg-[#1A1F27] border-[#2A313C]'
                  : 'bg-[#1E2530] border-[#14B8A6]/45'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white">{n.title}</span>
                <Badge
                  tone={
                    n.kind === 'RISK'
                      ? 'loss'
                      : n.kind === 'ALERT'
                        ? 'warning'
                        : n.kind === 'ORDER'
                          ? 'gain'
                          : 'neutral'
                  }
                >
                  {n.kind}
                </Badge>
              </div>
              <p className="text-xs text-[#CBD5E1] mt-1">{n.message}</p>
              <p className="text-[10px] text-[#64748B] mt-1.5">{formatIST(n.createdAt)}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// 2. Price Alerts
export const AlertsPage: React.FC = () => {
  const { instruments, alerts, addPriceAlert, togglePriceAlert, deletePriceAlert } = useApexStore();
  const [symbol, setSymbol] = useState('NIFTY 50');
  const [condition, setCondition] = useState<'ABOVE' | 'BELOW'>('ABOVE');
  const [target, setTarget] = useState('24500');
  const [note, setNote] = useState('');

  const handleCreate = () => {
    const num = Number(target);
    if (!Number.isFinite(num) || num <= 0) return;
    addPriceAlert(symbol, condition, num, note.trim() || undefined);
    setNote('');
  };

  return (
    <div className="space-y-3.5">
      <SubHeader title="Price Alerts" subtitle="Triggers live from 1-second price ticks" />

      <div className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-2.5">
        <p className="text-xs font-semibold text-white">Create Alert</p>
        <div className="grid grid-cols-2 gap-2">
          <select
            value={symbol}
            onChange={(e) => {
              const s = e.target.value;
              setSymbol(s);
              const found = instruments.find((i) => i.symbol === s);
              if (found) setTarget(String(Math.round(found.ltp * 1.01)));
            }}
            className="min-h-[44px] px-2.5 rounded-lg bg-[#0F1217] border border-[#2A313C] text-xs font-semibold text-white"
          >
            {instruments.map((i) => (
              <option key={i.symbol} value={i.symbol}>
                {i.symbol}
              </option>
            ))}
          </select>
          <select
            value={condition}
            onChange={(e) => setCondition(e.target.value as 'ABOVE' | 'BELOW')}
            className="min-h-[44px] px-2.5 rounded-lg bg-[#0F1217] border border-[#2A313C] text-xs font-semibold text-white"
          >
            <option value="ABOVE">Crosses Above</option>
            <option value="BELOW">Crosses Below</option>
          </select>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <input
            type="number"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="Price ₹"
            className="col-span-1 min-h-[44px] px-2.5 rounded-lg bg-[#0F1217] border border-[#2A313C] text-xs font-bold text-white tabular-nums"
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note"
            className="col-span-2 min-h-[44px] px-2.5 rounded-lg bg-[#0F1217] border border-[#2A313C] text-xs text-white"
          />
        </div>
        <button
          type="button"
          onClick={handleCreate}
          className="w-full min-h-[44px] rounded-xl bg-[#14B8A6] text-[#0F1217] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Set Price Alert
        </button>
      </div>

      {alerts.length === 0 ? (
        <EmptyState title="No active alerts" description="Add a threshold above to get notified immediately." />
      ) : (
        <div className="space-y-2">
          {alerts.map((al) => (
            <div
              key={al.id}
              className="p-3 rounded-xl bg-[#1A1F27] border border-[#2A313C] flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold text-white">{al.symbol}</span>
                  <Badge tone={al.triggered ? 'warning' : al.active ? 'gain' : 'neutral'}>
                    {al.triggered ? 'Triggered' : al.active ? 'Active' : 'Paused'}
                  </Badge>
                </div>
                <p className="text-xs text-[#CBD5E1] tabular-nums mt-0.5">
                  {al.condition === 'ABOVE' ? '≥' : '≤'} {formatINR(al.targetPrice)}
                </p>
                {al.note && <p className="text-[11px] text-[#94A3B8] truncate">{al.note}</p>}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => togglePriceAlert(al.id)}
                  className="min-h-[38px] px-2.5 rounded-lg bg-[#252C38] text-[11px] font-semibold text-white cursor-pointer"
                >
                  {al.active ? 'Pause' : 'Enable'}
                </button>
                <button
                  type="button"
                  onClick={() => deletePriceAlert(al.id)}
                  aria-label="Delete alert"
                  className="min-h-[38px] min-w-[38px] rounded-lg bg-[#0F1217] text-[#94A3B8] hover:text-[#EF4444] flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// 3. Profile
export const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { profile, updateProfile } = useApexStore();
  const [name, setName] = useState(profile.name);
  const [exp, setExp] = useState(profile.experience);

  return (
    <div className="space-y-3.5">
      <SubHeader title="Profile" subtitle="JARVIS APEX paper trading account" />

      <div className="p-4 rounded-xl bg-[#1A1F27] border border-[#2A313C] flex items-center gap-3">
        <div className="w-12 h-12 rounded-full bg-[#14B8A6]/15 border border-[#14B8A6]/40 flex items-center justify-center text-[#14B8A6]">
          <User className="w-6 h-6" />
        </div>
        <div>
          <p className="text-sm font-bold text-white">{profile.name}</p>
          <p className="text-xs text-[#94A3B8]">{profile.handle} · {profile.experience}</p>
          <Badge tone="paper" className="mt-1">PAPER ACCOUNT</Badge>
        </div>
      </div>

      <div className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-2.5">
        <label className="block">
          <span className="text-[11px] text-[#94A3B8]">Display Name</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full min-h-[44px] px-3 rounded-lg bg-[#0F1217] border border-[#2A313C] text-sm text-white"
          />
        </label>
        <label className="block">
          <span className="text-[11px] text-[#94A3B8]">Experience Level</span>
          <select
            value={exp}
            onChange={(e) => setExp(e.target.value as typeof exp)}
            className="mt-1 w-full min-h-[44px] px-3 rounded-lg bg-[#0F1217] border border-[#2A313C] text-sm text-white"
          >
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Active Trader">Active Trader</option>
          </select>
        </label>
        <button
          type="button"
          onClick={() => updateProfile({ name: name.trim() || 'Paper Trader', experience: exp })}
          className="w-full min-h-[44px] rounded-xl bg-[#14B8A6] text-[#0F1217] text-xs font-bold cursor-pointer"
        >
          Save Profile
        </button>
      </div>

      <div className="space-y-2">
        {[
          { label: 'Risk Controls & Settings', sub: 'Daily loss limit, max trades, kill switch', to: '/account/settings' },
          { label: 'Virtual Funds Wallet', sub: 'Add virtual INR or reset paper ledger', to: '/account/funds' },
          { label: 'Price Alerts', sub: 'Manage automated price alerts', to: '/account/alerts' },
          { label: 'Ask Apex Trade Journal', sub: 'Win rate, avg win/loss & mistakes', to: '/ask-apex?tab=journal' },
        ].map((item) => (
          <button
            key={item.to}
            type="button"
            onClick={() => navigate(item.to)}
            className="w-full min-h-[56px] p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] hover:border-[#14B8A6]/50 text-left cursor-pointer"
          >
            <p className="text-sm font-semibold text-white">{item.label}</p>
            <p className="text-[11px] text-[#94A3B8]">{item.sub}</p>
          </button>
        ))}
      </div>
    </div>
  );
};

// 4. Settings & Risk Controls
export const SettingsRiskPage: React.FC = () => {
  const {
    risk,
    updateRiskConfig,
    toggleKillSwitch,
    clearCooldown,
    isOffline,
    setSimulatedOffline,
    integrationStatus,
  } = useApexStore();

  const [dailyLoss, setDailyLoss] = useState(String(risk.dailyLossLimit));
  const [maxTrades, setMaxTrades] = useState(String(risk.maxTradesPerDay));
  const [consecThreshold, setConsecThreshold] = useState(String(risk.consecutiveLossCooldownThreshold));
  const [cooldownMins, setCooldownMins] = useState(String(risk.cooldownMinutes));
  const [capPct, setCapPct] = useState(String(risk.defaultCapitalPctLimit));
  const [confirmKill, setConfirmKill] = useState(false);

  const cooldownActive = Boolean(risk.cooldownUntil && risk.cooldownUntil > Date.now());
  const cooldownMinsLeft = cooldownActive
    ? Math.max(1, Math.ceil((risk.cooldownUntil! - Date.now()) / 60000))
    : 0;

  const saveRules = () => {
    updateRiskConfig({
      dailyLossLimit: Math.max(500, Number(dailyLoss) || 5000),
      maxTradesPerDay: Math.max(1, Math.min(50, Math.round(Number(maxTrades) || 8))),
      consecutiveLossCooldownThreshold: Math.max(1, Math.min(10, Math.round(Number(consecThreshold) || 2))),
      cooldownMinutes: Math.max(5, Math.min(180, Math.round(Number(cooldownMins) || 15))),
      defaultCapitalPctLimit: Math.max(5, Math.min(100, Math.round(Number(capPct) || 25))),
    });
  };

  return (
    <div className="space-y-4">
      <SubHeader title="Risk Controls & Settings" subtitle="Hard guardrails enforced on every order" />

      {/* Kill Switch */}
      <div
        className={`p-4 rounded-xl border space-y-3 ${
          risk.killSwitchActive
            ? 'bg-[#EF4444]/15 border-[#EF4444]/50'
            : 'bg-[#1A1F27] border-[#2A313C]'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <ShieldAlert className={`w-4 h-4 ${risk.killSwitchActive ? 'text-[#EF4444]' : 'text-[#F59E0B]'}`} />
              <span className="text-sm font-bold text-white">Emergency Kill Switch</span>
            </div>
            <p className="text-xs text-[#CBD5E1] mt-1">
              {risk.killSwitchActive
                ? 'All new orders are blocked. Release when you are ready to resume.'
                : 'Instantly closes all open paper positions and blocks new trades.'}
            </p>
          </div>
          <Badge tone={risk.killSwitchActive ? 'loss' : 'gain'}>
            {risk.killSwitchActive ? 'ACTIVE' : 'READY'}
          </Badge>
        </div>

        {risk.killSwitchActive ? (
          <button
            type="button"
            onClick={() => toggleKillSwitch(false)}
            className="w-full min-h-[44px] rounded-xl bg-[#22C55E] text-[#052E16] text-xs font-bold cursor-pointer"
          >
            Release Kill Switch
          </button>
        ) : !confirmKill ? (
          <button
            type="button"
            onClick={() => setConfirmKill(true)}
            className="w-full min-h-[44px] rounded-xl bg-[#EF4444]/20 border border-[#EF4444]/50 text-[#FCA5A5] text-xs font-bold cursor-pointer"
          >
            Activate Kill Switch
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setConfirmKill(false)}
              className="min-h-[44px] rounded-xl bg-[#252C38] text-xs font-semibold text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                toggleKillSwitch(true);
                setConfirmKill(false);
              }}
              className="min-h-[44px] rounded-xl bg-[#EF4444] text-xs font-bold text-white cursor-pointer"
            >
              Confirm Halt
            </button>
          </div>
        )}
      </div>

      {/* Live Status */}
      <div className="grid grid-cols-3 gap-2">
        <div className="p-2.5 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
          <p className="text-[10px] text-[#64748B] font-semibold">Trades Today</p>
          <p className="text-sm font-bold tabular-nums text-white mt-0.5">
            {risk.tradesToday}/{risk.maxTradesPerDay}
          </p>
        </div>
        <div className="p-2.5 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
          <p className="text-[10px] text-[#64748B] font-semibold">Realized P&L</p>
          <p
            className={`text-sm font-bold tabular-nums mt-0.5 ${
              risk.dailyRealizedPnl >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
            }`}
          >
            {formatINR(risk.dailyRealizedPnl, { decimals: 0, showSign: true })}
          </p>
        </div>
        <div className="p-2.5 rounded-xl bg-[#1A1F27] border border-[#2A313C]">
          <p className="text-[10px] text-[#64748B] font-semibold">Consec Loss</p>
          <p className="text-sm font-bold tabular-nums text-white mt-0.5">
            {risk.consecutiveLosses}/{risk.consecutiveLossCooldownThreshold}
          </p>
        </div>
      </div>

      {cooldownActive && (
        <div className="p-3 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 flex items-center justify-between gap-2 text-xs text-[#FDE68A]">
          <span>Cooldown active ({cooldownMinsLeft}m remaining)</span>
          <button
            type="button"
            onClick={clearCooldown}
            className="min-h-[36px] px-2.5 rounded-lg bg-[#F59E0B] text-[#0F1217] font-bold text-[11px] cursor-pointer"
          >
            Override
          </button>
        </div>
      )}

      {/* Configurable Limits */}
      <div className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-3">
        <p className="text-xs font-bold text-white">Guardrail Thresholds</p>
        <div className="grid grid-cols-2 gap-2.5">
          <label className="block">
            <span className="text-[11px] text-[#94A3B8]">Daily Loss Limit (₹)</span>
            <input
              type="number"
              value={dailyLoss}
              onChange={(e) => setDailyLoss(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 rounded-lg bg-[#0F1217] border border-[#2A313C] text-sm font-bold text-white tabular-nums"
            />
          </label>
          <label className="block">
            <span className="text-[11px] text-[#94A3B8]">Max Trades / Day</span>
            <input
              type="number"
              value={maxTrades}
              onChange={(e) => setMaxTrades(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 rounded-lg bg-[#0F1217] border border-[#2A313C] text-sm font-bold text-white tabular-nums"
            />
          </label>
          <label className="block">
            <span className="text-[11px] text-[#94A3B8]">Loss Streak Cooldown</span>
            <input
              type="number"
              value={consecThreshold}
              onChange={(e) => setConsecThreshold(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 rounded-lg bg-[#0F1217] border border-[#2A313C] text-sm font-bold text-white tabular-nums"
            />
          </label>
          <label className="block">
            <span className="text-[11px] text-[#94A3B8]">Cooldown Minutes</span>
            <input
              type="number"
              value={cooldownMins}
              onChange={(e) => setCooldownMins(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 rounded-lg bg-[#0F1217] border border-[#2A313C] text-sm font-bold text-white tabular-nums"
            />
          </label>
        </div>
        <label className="block">
          <span className="text-[11px] text-[#94A3B8]">Max Capital per Trade Warning (%)</span>
          <input
            type="number"
            value={capPct}
            onChange={(e) => setCapPct(e.target.value)}
            className="mt-1 w-full min-h-[44px] px-3 rounded-lg bg-[#0F1217] border border-[#2A313C] text-sm font-bold text-white tabular-nums"
          />
        </label>
        <button
          type="button"
          onClick={saveRules}
          className="w-full min-h-[44px] rounded-xl bg-[#14B8A6] text-[#0F1217] text-xs font-bold cursor-pointer"
        >
          Save Risk Rules
        </button>
      </div>

      {/* Offline simulation toggle */}
      <div className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <WifiOff className="w-4 h-4 text-[#F59E0B]" />
          <div>
            <p className="text-xs font-semibold text-white">Simulate Offline Mode</p>
            <p className="text-[11px] text-[#94A3B8]">Preview offline banners & fallback states</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSimulatedOffline(!isOffline)}
          className={`min-h-[40px] px-3 rounded-lg text-xs font-bold cursor-pointer ${
            isOffline ? 'bg-[#F59E0B] text-[#0F1217]' : 'bg-[#252C38] text-white'
          }`}
        >
          {isOffline ? 'Go Live' : 'Test'}
        </button>
      </div>

      {/* Server Integrations Status (Read-Only — Secrets Stay Server-Side in .env) */}
      <div className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-2.5">
        <p className="text-xs font-bold text-white">Server Connections (Read-Only)</p>
        {[
          {
            label: 'Upstox Live Data Feed',
            ok: integrationStatus.upstoxConfigured,
            envHint: 'UPSTOX_ACCESS_TOKEN in server environment',
          },
          {
            label: 'Telegram Signal Alerts',
            ok: integrationStatus.telegramConfigured,
            envHint: 'TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID',
          },
          {
            label: 'Gemini AI (Ask Apex)',
            ok: integrationStatus.geminiConfigured,
            envHint: 'GEMINI_API_KEY in server environment',
          },
        ].map((item) => (
          <div
            key={item.label}
            className="flex items-center justify-between gap-2 py-1.5 border-b border-[#2A313C]/60 last:border-b-0"
          >
            <div>
              <p className="text-xs font-semibold text-[#E2E8F0]">{item.label}</p>
              <p className="text-[10px] text-[#64748B]">{item.envHint}</p>
            </div>
            <Badge tone={item.ok ? 'gain' : 'warning'}>
              {item.ok ? 'Connected' : 'Simulated'}
            </Badge>
          </div>
        ))}
        <p className="text-[10px] text-[#64748B]">
          For your security, tokens and API keys are configured on the server only — never entered in browser forms.
        </p>
      </div>
    </div>
  );
};

// 5. Virtual Funds Wallet
export const VirtualFundsPage: React.FC = () => {
  const { wallet, addVirtualFunds, resetVirtualAccount } = useApexStore();
  const [customAmt, setCustomAmt] = useState('50000');
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="space-y-4">
      <SubHeader title="Virtual Funds" subtitle="Simulated INR only — zero real money" />

      <div className="p-4 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-3">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#94A3B8] font-semibold">
              Available Cash
            </p>
            <p className="text-2xl font-bold tabular-nums text-white mt-0.5">
              {formatINR(wallet.availableCash)}
            </p>
          </div>
          <Wallet className="w-6 h-6 text-[#14B8A6]" />
        </div>
        <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-[#2A313C] text-xs">
          <div>
            <p className="text-[#64748B]">Used Margin</p>
            <p className="font-bold tabular-nums text-[#F59E0B] mt-0.5">
              {formatINR(wallet.usedMargin)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[#64748B]">Total Seeded Capital</p>
            <p className="font-bold tabular-nums text-[#E2E8F0] mt-0.5">
              {formatINR(wallet.initialCapital)}
            </p>
          </div>
        </div>
      </div>

      <div className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-3">
        <p className="text-xs font-bold text-white">Add Virtual Cash</p>
        <div className="grid grid-cols-3 gap-2">
          {[50000, 100000, 500000].map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => addVirtualFunds(amt)}
              className="min-h-[44px] rounded-xl bg-[#252C38] border border-[#2A313C] hover:border-[#14B8A6] text-xs font-bold text-white cursor-pointer tabular-nums"
            >
              +₹{(amt / 100000).toFixed(amt === 50000 ? 1 : 0)}L
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input
            type="number"
            value={customAmt}
            onChange={(e) => setCustomAmt(e.target.value)}
            className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#0F1217] border border-[#2A313C] text-sm font-bold text-white tabular-nums"
          />
          <button
            type="button"
            onClick={() => addVirtualFunds(Number(customAmt))}
            className="min-h-[44px] px-4 rounded-xl bg-[#14B8A6] text-[#0F1217] text-xs font-bold cursor-pointer"
          >
            Add
          </button>
        </div>
      </div>

      <div className="p-3.5 rounded-xl bg-[#1A1F27] border border-[#2A313C] space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-white">
          <RotateCcw className="w-4 h-4 text-[#EF4444]" />
          Reset Paper Account
        </div>
        <p className="text-[11px] text-[#94A3B8]">
          Restores default ₹5,00,000 balance, sample orders, holdings, and clears custom changes.
        </p>
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="w-full min-h-[44px] rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/35 text-xs font-bold text-[#FCA5A5] cursor-pointer"
          >
            Reset All Paper Data
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="min-h-[44px] rounded-xl bg-[#252C38] text-xs font-semibold text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                resetVirtualAccount();
                setConfirmReset(false);
              }}
              className="min-h-[44px] rounded-xl bg-[#EF4444] text-xs font-bold text-white cursor-pointer"
            >
              Confirm Reset
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
