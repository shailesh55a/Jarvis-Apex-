import React, { useRef, useState } from 'react';
import { GripVertical, Maximize2, Send, Sparkles, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { calcJournalStats, calcPositionPnl } from '../domain/calculations';
import { computeAdaptiveLearning } from '../domain/signalEngine';
import { useApexStore } from '../store/useApexStore';
import { Skeleton } from './ui/Common';

export const FloatingApexChat: React.FC = () => {
  const navigate = useNavigate();
  const {
    floatingChatOpen,
    setFloatingChatOpen,
    instruments,
    positions,
    wallet,
    risk,
    journal,
    vix,
    chatMessages,
    addChatMessage,
    generateLiveSignal,
    setSignalInboxOpen,
  } = useApexStore();

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  // Draggable bubble coordinates (px from top-left)
  const [pos, setPos] = useState({ x: 300, y: 520 });
  const dragRef = useRef<{ dragging: boolean; moved: boolean; startX: number; startY: number; origX: number; origY: number }>({
    dragging: false,
    moved: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      dragging: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragRef.current.moved = true;
    }
    const maxX = Math.max(20, window.innerWidth - 76);
    const maxY = Math.max(80, window.innerHeight - 130);
    setPos({
      x: Math.min(maxX, Math.max(12, dragRef.current.origX + dx)),
      y: Math.min(maxY, Math.max(64, dragRef.current.origY + dy)),
    });
  };

  const handlePointerUp = () => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.dragging = false;
    if (!wasMoved) {
      setFloatingChatOpen(true);
    }
  };

  const sendMessage = async (promptText?: string) => {
    const q = (promptText ?? input).trim();
    if (!q || loading) return;
    setInput('');
    addChatMessage({ id: `u-${Date.now()}`, role: 'user', content: q, createdAt: Date.now() });
    setLoading(true);

    const learning = computeAdaptiveLearning(journal);
    const snapshot = {
      vix,
      indices: instruments.filter((i) => i.kind === 'INDEX').map((i) => ({ symbol: i.symbol, ltp: i.ltp, dayChangePct: i.dayChangePct })),
      positions: positions.map((p) => ({ symbol: p.symbol, side: p.side, qty: p.qty, unrealizedPnl: calcPositionPnl(p).unrealizedPnl, stopLoss: p.stopLoss ?? null })),
      wallet: { availableCash: wallet.availableCash },
      risk: { tradesToday: risk.tradesToday, maxTradesPerDay: risk.maxTradesPerDay, dailyRealizedPnl: risk.dailyRealizedPnl },
      journalStats: calcJournalStats(journal),
      learning,
      missingDataNotes: ['Live Upstox feed token not connected; using simulated prices.'],
    };

    try {
      const resp = await fetch('/api/ask-apex', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: q, mode: 'FLOATING_CHAT', snapshot }),
      });
      const data = (await resp.json()) as { answer?: string; error?: string };
      addChatMessage({
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: resp.ok && data.answer ? data.answer : data.error ?? 'Error reaching Ask Apex.',
        isError: !resp.ok,
        createdAt: Date.now(),
      });
    } catch (err) {
      addChatMessage({
        id: `e-${Date.now()}`,
        role: 'assistant',
        content: `Network error: ${err instanceof Error ? err.message : 'failed'}.`,
        isError: true,
        createdAt: Date.now(),
      });
    } finally {
      setLoading(false);
    }
  };

  // Initial safe position right side
  const clampedX = Math.min(Math.max(12, pos.x), typeof window !== 'undefined' ? Math.max(12, window.innerWidth - 76) : 300);
  const clampedY = Math.min(Math.max(64, pos.y), typeof window !== 'undefined' ? Math.max(80, window.innerHeight - 135) : 520);

  return (
    <>
      {/* Draggable Gemini/ChatGPT-style floating bubble */}
      {!floatingChatOpen && (
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          aria-label="Drag or tap to open Ask Apex AI chat"
          style={{ left: `${clampedX}px`, top: `${clampedY}px`, touchAction: 'none' }}
          className="fixed z-40 w-[56px] h-[56px] rounded-full bg-gradient-to-br from-[#14B8A6] to-[#0EA5E9] text-[#0F1217] shadow-xl shadow-[#14B8A6]/35 border-2 border-white/25 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing select-none"
        >
          <Sparkles className="w-5 h-5" />
          <span className="text-[8px] font-extrabold leading-none mt-0.5 tracking-tight">APEX</span>
        </button>
      )}

      {/* Floating Chat Panel */}
      {floatingChatOpen && (
        <div
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 w-[94vw] max-w-[404px] h-[64vh] max-h-[520px] rounded-2xl bg-[#141820]/98 backdrop-blur-xl border border-[#2A313C] shadow-2xl flex flex-col overflow-hidden animate-fade-in"
        >
          {/* Chat Header */}
          <div className="px-3.5 py-2.5 bg-[#1A1F27] border-b border-[#2A313C] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <GripVertical className="w-4 h-4 text-[#64748B]" />
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#14B8A6] to-[#0EA5E9] flex items-center justify-center text-[#0F1217]">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white leading-tight">Ask Apex AI</p>
                <p className="text-[10px] text-[#94A3B8]">Gemini-style assistant · Not advice</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setFloatingChatOpen(false);
                  navigate('/ask-apex');
                }}
                aria-label="Open full Ask Apex studio"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setFloatingChatOpen(false)}
                aria-label="Close floating chat"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick prompts */}
          <div className="px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-[#2A313C]/70">
            <button
              type="button"
              onClick={async () => {
                setFloatingChatOpen(false);
                setSignalInboxOpen(true);
                await generateLiveSignal('NIFTY 50', 15);
              }}
              className="min-h-[32px] px-2.5 rounded-full bg-[#22C55E]/15 border border-[#22C55E]/40 text-[10px] font-bold text-[#4ADE80] shrink-0 cursor-pointer"
            >
              ⚡ Live 15-pt Signal
            </button>
            {[
              'Next day open prediction?',
              'What did the bot learn?',
              'Check my 3-trade risk today',
            ].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendMessage(q)}
                className="min-h-[32px] px-2.5 rounded-full bg-[#1A1F27] border border-[#2A313C] text-[10px] text-[#CBD5E1] shrink-0 cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={`p-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#14B8A6] text-[#0F1217] font-medium ml-8 rounded-br-sm'
                    : msg.isError
                      ? 'bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#FCA5A5] mr-4 rounded-bl-sm'
                      : 'bg-[#1A1F27] border border-[#2A313C] text-[#E2E8F0] mr-4 rounded-bl-sm'
                }`}
              >
                {msg.content}
              </div>
            ))}
            {loading && <Skeleton className="h-12 w-3/4 rounded-xl" />}
          </div>

          {/* Input */}
          <div className="p-2.5 border-t border-[#2A313C] bg-[#1A1F27] flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
              placeholder="Message Ask Apex..."
              className="flex-1 min-h-[42px] px-3 rounded-full bg-[#0F1217] border border-[#2A313C] text-xs text-white placeholder-[#64748B] focus:outline-none focus:border-[#14B8A6]"
            />
            <button
              type="button"
              disabled={loading || !input.trim()}
              onClick={() => sendMessage()}
              aria-label="Send message"
              className="w-[42px] h-[42px] rounded-full bg-[#14B8A6] text-[#0F1217] flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
};
