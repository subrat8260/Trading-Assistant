import { useState, useEffect, useMemo } from 'react';
import { Timer, X, Play, Square } from 'lucide-react';
import { computeNextAutoSlot } from '../../utils/autoSignalTime';

const LEAD_OPTIONS = [
  { value: 0, label: '0s (Exact candle time)' },
  { value: 3, label: '3s before candle' },
  { value: 5, label: '5s before candle (Default)' },
  { value: 10, label: '10s before candle' },
  { value: 15, label: '15s before candle' },
  { value: 30, label: '30s before candle' },
];

const HOURS_12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MINUTES_60 = Array.from({ length: 60 }, (_, idx) => idx);

const pad2 = (n) => String(Math.max(0, Math.floor(Number(n) || 0))).padStart(2, '0');

const toTime24 = (date) => `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;

const parse24h = (timeStr = '12:00') => {
  const [hRaw, mRaw] = String(timeStr).split(':').map(Number);
  const h24 = Number.isNaN(hRaw) ? 12 : Math.max(0, Math.min(23, hRaw));
  const minute = Number.isNaN(mRaw) ? 0 : Math.max(0, Math.min(59, mRaw));
  const period = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute, period };
};

const to24h = (hour12, minute, period) => {
  let h24 = Number(hour12) || 12;
  if (period === 'AM') {
    h24 = h24 === 12 ? 0 : h24;
  } else {
    h24 = h24 === 12 ? 12 : h24 + 12;
  }
  return `${pad2(h24)}:${pad2(minute)}`;
};

const DashboardAutoModal = ({
  isOpen,
  onClose,
  selectedPair,
  selectedTimeframe,
  isAutoRunning,
  initialLeadSeconds = 5,
  onStartAuto,
  onStopAuto,
}) => {
  const [startTimeStr, setStartTimeStr] = useState(() => toTime24(new Date()));
  const [leadMode, setLeadMode] = useState('5');
  const [customLeadSec, setCustomLeadSec] = useState(5);

  useEffect(() => {
    if (isOpen) {
      setStartTimeStr(toTime24(new Date()));
      const presetMatch = LEAD_OPTIONS.some((opt) => opt.value === initialLeadSeconds);
      if (presetMatch) {
        setLeadMode(String(initialLeadSeconds));
      } else {
        setLeadMode('custom');
        setCustomLeadSec(initialLeadSeconds);
      }
    }
  }, [isOpen, initialLeadSeconds]);

  const leadSeconds = useMemo(() => {
    if (leadMode === 'custom') {
      return Math.max(0, Math.min(300, Math.floor(Number(customLeadSec) || 0)));
    }
    return Number(leadMode);
  }, [leadMode, customLeadSec]);

  const previewSlot = useMemo(() => {
    if (!isOpen) return null;
    return computeNextAutoSlot(startTimeStr, selectedTimeframe, leadSeconds, Date.now());
  }, [isOpen, startTimeStr, selectedTimeframe, leadSeconds]);

  if (!isOpen) return null;

  const { hour12, minute, period } = parse24h(startTimeStr);

  const handleSubmit = (e) => {
    e.preventDefault();
    onStartAuto({ startTimeStr, leadSeconds });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-md rounded-2xl border border-indigo-500/40 bg-slate-950 p-6 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
              <Timer className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white tracking-tight">Auto Signal Setup</h2>
              <p className="text-[11px] text-slate-400 font-mono">
                {selectedPair} · TF {selectedTimeframe}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 1. Start Time (Defaults to current local time) */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Start Time (Local)
              </label>
              <button
                type="button"
                onClick={() => setStartTimeStr(toTime24(new Date()))}
                className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/20 transition-colors"
              >
                Current Time
              </button>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={hour12}
                onChange={(e) => setStartTimeStr(to24h(Number(e.target.value), minute, period))}
                aria-label="Start Hour"
                className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-mono font-bold text-white focus:border-indigo-500 focus:outline-none cursor-pointer"
              >
                {HOURS_12.map((h) => (
                  <option key={h} value={h} className="bg-slate-950 text-white">
                    {pad2(h)}
                  </option>
                ))}
              </select>

              <span className="font-mono text-base font-bold text-slate-500">:</span>

              <select
                value={minute}
                onChange={(e) => setStartTimeStr(to24h(hour12, Number(e.target.value), period))}
                aria-label="Start Minute"
                className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-mono font-bold text-white focus:border-indigo-500 focus:outline-none cursor-pointer"
              >
                {MINUTES_60.map((m) => (
                  <option key={m} value={m} className="bg-slate-950 text-white">
                    {pad2(m)}
                  </option>
                ))}
              </select>

              <div className="ml-1 flex rounded-lg border border-slate-800 bg-slate-950 p-0.5">
                {['AM', 'PM'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setStartTimeStr(to24h(hour12, minute, p))}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-bold transition-all ${
                      period === p
                        ? 'bg-indigo-600 text-white shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 2. Lead Time (Default 5 sec before candle) */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Lead Time (Before Next Candle)
            </label>

            <select
              value={leadMode}
              onChange={(e) => setLeadMode(e.target.value)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-sm font-semibold text-amber-400 focus:border-amber-500 focus:outline-none cursor-pointer"
            >
              {LEAD_OPTIONS.map((opt) => (
                <option key={opt.value} value={String(opt.value)} className="bg-slate-950 text-slate-200">
                  {opt.label}
                </option>
              ))}
              <option value="custom" className="bg-slate-950 text-slate-200">
                Custom seconds...
              </option>
            </select>

            {leadMode === 'custom' && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  min={0}
                  max={300}
                  value={customLeadSec}
                  onChange={(e) => setCustomLeadSec(e.target.value)}
                  className="w-24 rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-sm font-mono text-white focus:border-amber-500 focus:outline-none"
                />
                <span className="text-xs text-slate-400">seconds before candle (0–300)</span>
              </div>
            )}
          </div>

          {/* Next Request Info */}
          {previewSlot && (
            <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-3.5 py-2.5 text-xs text-indigo-200">
              Next request fires at{' '}
              <strong className="font-mono text-amber-300">
                {new Date(previewSlot.nextFireMs).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                  hour12: true,
                })}
              </strong>{' '}
              ({leadSeconds}s before{' '}
              <strong className="font-mono text-white">
                {new Date(previewSlot.nextTargetMs).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                  hour12: true,
                })}
              </strong>{' '}
              candle)
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
            {isAutoRunning && (
              <button
                type="button"
                onClick={() => {
                  onStopAuto();
                  onClose();
                }}
                className="mr-auto flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-500 transition-colors"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop Auto
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              Cancel
            </button>

            <button
              type="submit"
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-500 transition-colors"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {isAutoRunning ? 'Restart Auto' : 'Start Auto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default DashboardAutoModal;
