import { useState, useEffect } from 'react';
import { Clock, X, Check, SlidersHorizontal } from 'lucide-react';

export const TIMEFRAME_OPTIONS = [
  { value: '00:05', label: '5 Sec' },
  { value: '00:10', label: '10 Sec' },
  { value: '00:15', label: '15 Sec' },
  { value: '00:30', label: '30 Sec' },
  { value: '01:00', label: '1 Min' },
  { value: '02:00', label: '2 Min' },
  { value: '03:00', label: '3 Min' },
  { value: '05:00', label: '5 Min' },
  { value: '15:00', label: '15 Min' },
  { value: '30:00', label: '30 Min' },
  { value: '60:00', label: '1 Hr' },
];

const parseMinutesSeconds = (value = '01:00') => {
  const parts = String(value).split(':').map((n) => Number(n) || 0);
  if (parts.length === 3) {
    return { mins: parts[0] * 60 + parts[1], secs: parts[2] };
  }
  return { mins: parts[0] ?? 1, secs: parts[1] ?? 0 };
};

const SelectTimeframeModal = ({ isOpen, onClose, selectedTimeframe, onSelectTimeframe }) => {
  const isPreset = TIMEFRAME_OPTIONS.some((tf) => tf.value === selectedTimeframe);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customMins, setCustomMins] = useState(15);
  const [customSecs, setCustomSecs] = useState(0);

  useEffect(() => {
    if (isOpen) {
      const parsed = parseMinutesSeconds(selectedTimeframe);
      setCustomMins(parsed.mins);
      setCustomSecs(parsed.secs);
      setShowCustomInput(!isPreset);
    }
  }, [isOpen, selectedTimeframe, isPreset]);

  if (!isOpen) return null;

  const pad = (n) => String(Math.max(0, Math.floor(Number(n) || 0))).padStart(2, '0');
  const clampedMins = Math.max(0, Math.min(1440, Math.floor(Number(customMins) || 0)));
  const clampedSecs = Math.max(0, Math.min(59, Math.floor(Number(customSecs) || 0)));
  const totalSeconds = clampedMins * 60 + clampedSecs;
  const formattedCustom = `${pad(clampedMins)}:${pad(clampedSecs)}`;

  const handleApplyCustom = (e) => {
    e.preventDefault();
    if (totalSeconds < 5) return;
    onSelectTimeframe(formattedCustom);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="relative flex flex-col w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-950 p-5 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
              <Clock className="h-4 w-4" />
            </div>
            <h2 className="text-lg font-bold text-white tracking-tight">Select Timeframe</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 3-Column Timeframe Grid (11 presets + 1 Custom button) */}
        <div className="grid grid-cols-3 gap-3 pt-1">
          {TIMEFRAME_OPTIONS.map((tf) => {
            const isSelected = selectedTimeframe === tf.value;
            return (
              <button
                key={tf.value}
                type="button"
                onClick={() => {
                  onSelectTimeframe(tf.value);
                  onClose();
                }}
                className={`relative flex flex-col items-center justify-center rounded-xl p-3.5 transition-all border font-mono ${
                  isSelected
                    ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-600/30 scale-105 font-extrabold'
                    : 'bg-slate-900/90 border-slate-800/90 text-slate-200 hover:bg-slate-800 hover:border-slate-700 hover:text-white font-semibold'
                }`}
              >
                <span className="text-base tracking-tight">{tf.value}</span>
                <span
                  className={`text-[10px] font-sans font-medium mt-0.5 ${
                    isSelected ? 'text-indigo-100' : 'text-slate-400'
                  }`}
                >
                  {tf.label}
                </span>

                {isSelected && (
                  <div className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-indigo-400 text-slate-950">
                    <Check className="h-3 w-3 stroke-[3]" />
                  </div>
                )}
              </button>
            );
          })}

          {/* Custom Timeframe Button */}
          <button
            type="button"
            onClick={() => setShowCustomInput((prev) => !prev)}
            className={`relative flex flex-col items-center justify-center rounded-xl p-3.5 transition-all border ${
              !isPreset || showCustomInput
                ? 'bg-amber-500/20 border-amber-500/60 text-amber-300 shadow-lg shadow-amber-500/10 font-bold'
                : 'bg-slate-900/90 border-slate-800/90 text-slate-200 hover:bg-slate-800 hover:border-amber-500/40 hover:text-white font-semibold'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4 mb-1" />
            <span className="text-xs font-sans">
              {!isPreset ? selectedTimeframe : 'Custom'}
            </span>
            <span className="text-[10px] font-sans font-normal text-slate-400 mt-0.5">
              Set Time
            </span>

            {!isPreset && (
              <div className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                <Check className="h-3 w-3 stroke-[3]" />
              </div>
            )}
          </button>
        </div>

        {/* Custom Timeframe Picker */}
        {showCustomInput && (
          <form
            onSubmit={handleApplyCustom}
            className="rounded-xl border border-amber-500/30 bg-slate-900/80 p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                Custom Timeframe
              </span>
              <span className="font-mono text-xs font-bold text-white bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                {formattedCustom}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                  Minutes (0–1440)
                </label>
                <input
                  type="number"
                  min={0}
                  max={1440}
                  value={customMins}
                  onChange={(e) => setCustomMins(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-mono text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                  Seconds (0–59)
                </label>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={customSecs}
                  onChange={(e) => setCustomSecs(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-mono text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            {totalSeconds < 5 && (
              <p className="text-[11px] text-rose-400">Minimum timeframe is 5 seconds.</p>
            )}

            <button
              type="submit"
              disabled={totalSeconds < 5}
              className="w-full rounded-lg bg-amber-500 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
            >
              Apply Custom ({formattedCustom})
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default SelectTimeframeModal;
