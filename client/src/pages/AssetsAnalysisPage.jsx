import { useState, useMemo } from 'react';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  XCircle,
  ArrowUpRight,
  ArrowDownRight,
  Globe,
  Clock,
  Sparkles,
  Award,
  Activity,
  ChevronDown,
  ChevronUp,
  Loader2,
  Filter,
  RotateCcw,
  Lock,
  Unlock,
} from 'lucide-react';
import StatCard from '../components/common/StatCard';
import Badge from '../components/common/Badge';
import Toast from '../components/common/Toast';
import {
  useAssetsAnalysis,
  useUpdateSlotOutcome,
  useToggleAssetLock,
} from '../hooks/useAutoSignals';

const getLocalDateInput = (offsetDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const buildDayIsoRange = (dateStr) => {
  if (!dateStr) return {};
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return {};
  const start = new Date(y, m - 1, d, 0, 0, 0, 0);
  const end = new Date(y, m - 1, d, 23, 59, 59, 999);
  return {
    startDate: start.toISOString(),
    endDate: end.toISOString(),
  };
};

const formatSignalTime = (value, showDate = false) => {
  if (!value) return '—';
  const d = new Date(value);
  if (showDate) {
    return d.toLocaleString([], {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  }
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
};

const formatScheduleWindow = (startTime, endTime) => {
  if (!startTime || !endTime) return '';
  const start = new Date(startTime);
  const end = new Date(endTime);
  const startStr = start.toLocaleString([], {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  const endStr = end.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${startStr} → ${endStr}`;
};

const formatDurationLabel = (seconds) => {
  if (!seconds) return '—';
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
};

const AssetSignalCard = ({ signal, showDate, isUpdating, isLocked, onMarkOutcome }) => {
  const sigUpper = (signal.signal || '').toUpperCase();
  const isSell = sigUpper === 'SELL' || sigUpper === 'DOWN';
  const isBuy = sigUpper === 'BUY' || sigUpper === 'UP';
  const outcome = signal.marketOutcome || 'UNMARKED';

  const cardBorder =
    outcome === 'CORRECT'
      ? 'border-emerald-500/40 bg-emerald-950/15'
      : outcome === 'INCORRECT'
        ? 'border-rose-500/40 bg-rose-950/15'
        : 'border-slate-800 bg-slate-950/70';

  return (
    <div
      className={`rounded-xl border p-3.5 transition-all flex flex-col justify-between gap-3 ${cardBorder}`}
    >
      {/* Top Row: Candle Time & Timeframe */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-slate-200">
          <Clock className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
          <span>{formatSignalTime(signal.targetCandleTime, showDate)}</span>
        </div>
        <span className="rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-300">
          {signal.timeframe}
        </span>
      </div>

      {/* Middle Row: Signal Direction, Strength & Analyzer */}
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-extrabold ${
            isSell
              ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
              : isBuy
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                : 'bg-slate-800 text-slate-200'
          }`}
        >
          {isSell ? (
            <ArrowDownRight className="h-4 w-4" />
          ) : (
            <ArrowUpRight className="h-4 w-4" />
          )}
          {isSell ? 'SELL / DOWN' : isBuy ? 'BUY / UP' : signal.signal || '—'}
        </span>

        <div className="text-right text-[11px]">
          <div className="font-mono font-bold text-slate-200">
            Str: <span className="text-indigo-300">{signal.signalStrength || '—'}</span>
          </div>
          <div className="capitalize text-slate-400">
            {signal.currencyAnalyzer || 'neutral'}
          </div>
        </div>
      </div>

      {/* Bottom Row: Correct / Incorrect Action Buttons */}
      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800/70">
        <button
          type="button"
          disabled={isUpdating || isLocked}
          onClick={() =>
            onMarkOutcome(
              signal.jobId,
              signal.slotIndex,
              outcome === 'CORRECT' ? 'UNMARKED' : 'CORRECT'
            )
          }
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition-all disabled:cursor-not-allowed ${
            outcome === 'CORRECT'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
              : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-emerald-500/50 hover:text-emerald-400 disabled:opacity-40'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          Correct
        </button>

        <button
          type="button"
          disabled={isUpdating || isLocked}
          onClick={() =>
            onMarkOutcome(
              signal.jobId,
              signal.slotIndex,
              outcome === 'INCORRECT' ? 'UNMARKED' : 'INCORRECT'
            )
          }
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition-all disabled:cursor-not-allowed ${
            outcome === 'INCORRECT'
              ? 'bg-rose-600 text-white shadow-md shadow-rose-600/25'
              : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-rose-500/50 hover:text-rose-400 disabled:opacity-40'
          }`}
        >
          <XCircle className="h-3.5 w-3.5" />
          Incorrect
        </button>
      </div>
    </div>
  );
};

const AssetAnalysisBox = ({
  asset,
  showDate,
  updatingKey,
  isLocking,
  onMarkOutcome,
  onToggleLock,
}) => {
  const [collapsed, setCollapsed] = useState(true);
  const [outcomeFilter, setOutcomeFilter] = useState('ALL');
  const [confirmUnlock, setConfirmUnlock] = useState(false);

  const filteredSignals = useMemo(() => {
    if (outcomeFilter === 'ALL') return asset.signals;
    return asset.signals.filter((s) => (s.marketOutcome || 'UNMARKED') === outcomeFilter);
  }, [asset.signals, outcomeFilter]);

  const winPct = asset.winRate !== null ? asset.winRate : 0;
  const lossPct = asset.markedCount > 0 ? Number((100 - winPct).toFixed(1)) : 0;

  return (
    <div
      className={`rounded-2xl border bg-slate-900/75 shadow-xl backdrop-blur-md overflow-hidden transition-all ${
        asset.isFullyAnalyzed ? 'border-emerald-500/40' : 'border-slate-800'
      }`}
    >
      {/* Asset Box Header */}
      <div className="flex flex-col gap-3 border-b border-slate-800 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20">
            <Globe className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-white tracking-tight">
                {asset.currencyPair}
              </h2>
              <span className="rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-0.5 font-mono text-xs font-bold text-indigo-300">
                TF {asset.timeframe || asset.timeframes?.[0]}
              </span>
              {asset.isFullyAnalyzed ? (
                <Badge variant="success">
                  Final Win Ratio: {asset.winRate}%
                </Badge>
              ) : asset.markedCount > 0 ? (
                <Badge variant="info">
                  Live Win Ratio: {asset.winRate}% ({asset.unmarkedCount} left)
                </Badge>
              ) : (
                <Badge variant="warning">Pending Verification ({asset.totalSignals})</Badge>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>{asset.totalSignals} signals</span>
              {asset.startTime && asset.endTime && (
                <>
                  <span>·</span>
                  <span className="font-mono text-slate-300">
                    {formatScheduleWindow(asset.startTime, asset.endTime)}
                  </span>
                </>
              )}
              {asset.intervalSeconds && (
                <>
                  <span>·</span>
                  <span className="font-mono text-slate-400">
                    Int {formatDurationLabel(asset.intervalSeconds)} · -{asset.leadSeconds ?? 5}s
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {asset.isLocked ? (
            confirmUnlock ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isLocking}
                  onClick={() => {
                    setConfirmUnlock(false);
                    onToggleLock(asset, false);
                  }}
                  className="flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  Confirm Unlock
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmUnlock(false)}
                  className="rounded-xl border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmUnlock(true)}
                className="flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/25 transition-colors"
                title="Locked to prevent accidental edits — click to unlock"
              >
                <Lock className="h-3.5 w-3.5" />
                Locked
              </button>
            )
          ) : (
            <button
              type="button"
              disabled={!asset.isFullyAnalyzed || isLocking}
              onClick={() => onToggleLock(asset, true)}
              title={
                asset.isFullyAnalyzed
                  ? 'Lock all outcomes for this asset so they cannot be changed accidentally'
                  : 'Mark all signals as Correct or Incorrect before locking'
              }
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                asset.isFullyAnalyzed
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-500'
                  : 'border border-slate-800 bg-slate-950/60 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              Lock Analysis
            </button>
          )}

          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-slate-700 hover:text-white transition-colors"
          >
            {collapsed ? (
              <>
                <ChevronDown className="h-4 w-4" /> Show Signals
              </>
            ) : (
              <>
                <ChevronUp className="h-4 w-4" /> Hide Signals
              </>
            )}
          </button>
        </div>
      </div>

      {/* Detailed Asset Analysis Panel */}
      <div className="border-b border-slate-800/80 bg-slate-950/40 p-5 space-y-4">
        {/* Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-300">
              Market Accuracy ({asset.correctCount} Correct / {asset.incorrectCount} Incorrect
              {asset.unmarkedCount > 0 ? ` / ${asset.unmarkedCount} Unmarked` : ''})
            </span>
            <span className="font-mono font-bold text-emerald-400">
              {asset.winRate !== null ? `${asset.winRate}% Win Rate` : 'Mark signals below'}
            </span>
          </div>
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
            {asset.markedCount > 0 && (
              <>
                <div
                  className="bg-emerald-500 transition-all duration-300"
                  style={{ width: `${winPct}%` }}
                />
                <div
                  className="bg-rose-500 transition-all duration-300"
                  style={{ width: `${lossPct}%` }}
                />
              </>
            )}
          </div>
        </div>

        {/* Detailed Breakdown Metrics */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
          <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-3">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
              Win Ratio
            </span>
            <span className="mt-1 block text-base font-extrabold font-mono text-emerald-400">
              {asset.winRate !== null ? `${asset.winRate}%` : '—'}
            </span>
            <span className="text-[10px] text-slate-500">
              {asset.markedCount}/{asset.totalSignals} verified
            </span>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-3">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
              BUY / UP Win
            </span>
            <span className="mt-1 block text-base font-extrabold font-mono text-emerald-300">
              {asset.buyWinRate !== null ? `${asset.buyWinRate}%` : '—'}
            </span>
            <span className="text-[10px] text-slate-500">
              {asset.buyCorrect}W / {asset.buyIncorrect}L ({asset.buyTotal} total)
            </span>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-3">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
              SELL / DOWN Win
            </span>
            <span className="mt-1 block text-base font-extrabold font-mono text-rose-300">
              {asset.sellWinRate !== null ? `${asset.sellWinRate}%` : '—'}
            </span>
            <span className="text-[10px] text-slate-500">
              {asset.sellCorrect}W / {asset.sellIncorrect}L ({asset.sellTotal} total)
            </span>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-3">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
              Avg Str (Win)
            </span>
            <span className="mt-1 block text-base font-extrabold font-mono text-indigo-300">
              {asset.avgStrengthCorrect !== null ? asset.avgStrengthCorrect : '—'}
            </span>
            <span className="text-[10px] text-slate-500">
              All: {asset.avgStrengthAll !== null ? asset.avgStrengthAll : '—'}
            </span>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-3">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
              Avg Str (Loss)
            </span>
            <span className="mt-1 block text-base font-extrabold font-mono text-amber-300">
              {asset.avgStrengthIncorrect !== null ? asset.avgStrengthIncorrect : '—'}
            </span>
            <span className="text-[10px] text-slate-500">Compare vs Win Str</span>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-3">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
              Best Win Streak
            </span>
            <span className="mt-1 block text-base font-extrabold font-mono text-white">
              {asset.bestWinStreak}
            </span>
            <span className="text-[10px] text-slate-500">
              {asset.currentStreak
                ? `Current: ${asset.currentStreak.count} ${
                    asset.currentStreak.type === 'CORRECT' ? 'Win' : 'Loss'
                  }`
                : 'No streak yet'}
            </span>
          </div>
        </div>

        {/* Analyzer Accuracy Pills */}
        {asset.analyzerStats.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Analyzer Accuracy:
            </span>
            {asset.analyzerStats.map((item) => (
              <span
                key={item.analyzer}
                className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-slate-200 capitalize"
              >
                {item.analyzer}:{' '}
                <strong className="text-indigo-300">
                  {item.winRate !== null ? `${item.winRate}%` : `${item.total} sig`}
                </strong>{' '}
                <span className="text-[10px] text-slate-400">
                  ({item.correct}W/{item.incorrect}L)
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Signals Grid inside this Asset Box */}
      {!collapsed && (
        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'ALL', label: `All (${asset.totalSignals})` },
                { id: 'UNMARKED', label: `Unmarked (${asset.unmarkedCount})` },
                { id: 'CORRECT', label: `Correct (${asset.correctCount})` },
                { id: 'INCORRECT', label: `Incorrect (${asset.incorrectCount})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOutcomeFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    outcomeFilter === tab.id
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {asset.isFullyAnalyzed && (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <Sparkles className="h-3.5 w-3.5" />
                All signals verified! Final Win Ratio: {asset.winRate}%
              </div>
            )}
          </div>

          {filteredSignals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
              No signals match this filter.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredSignals.map((sig) => {
                const key = `${sig.jobId}:${sig.slotIndex}`;
                return (
                  <AssetSignalCard
                    key={key}
                    signal={sig}
                    showDate={showDate}
                    isUpdating={updatingKey === key}
                    isLocked={asset.isLocked}
                    onMarkOutcome={onMarkOutcome}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const AssetsAnalysisPage = () => {
  const [dateMode, setDateMode] = useState('TODAY'); // TODAY | YESTERDAY | CUSTOM | ALL
  const [selectedDate, setSelectedDate] = useState(() => getLocalDateInput(0));
  const [selectedPair, setSelectedPair] = useState('ALL');
  const [selectedTimeframe, setSelectedTimeframe] = useState('ALL');
  const [updatingKey, setUpdatingKey] = useState(null);
  const [lockingJobId, setLockingJobId] = useState(null);
  const [toast, setToast] = useState({ message: '', type: 'success' });

  const queryParams = useMemo(() => {
    const params = {};
    if (dateMode === 'TODAY') {
      Object.assign(params, buildDayIsoRange(getLocalDateInput(0)));
    } else if (dateMode === 'YESTERDAY') {
      Object.assign(params, buildDayIsoRange(getLocalDateInput(-1)));
    } else if (dateMode === 'CUSTOM' && selectedDate) {
      Object.assign(params, buildDayIsoRange(selectedDate));
    }
    if (selectedPair !== 'ALL') {
      params.pair = selectedPair;
    }
    if (selectedTimeframe !== 'ALL') {
      params.timeframe = selectedTimeframe;
    }
    return params;
  }, [dateMode, selectedDate, selectedPair, selectedTimeframe]);

  const { data, isLoading } = useAssetsAnalysis(queryParams);
  const updateOutcomeMutation = useUpdateSlotOutcome();
  const toggleLockMutation = useToggleAssetLock();

  const analysis = data?.data || {};
  const assets = analysis.assets || [];
  const availablePairs = analysis.availablePairs || [];
  const availableTimeframes = analysis.availableTimeframes || [];
  const overall = analysis.overallSummary || {
    totalAssets: 0,
    totalSchedules: 0,
    totalSignals: 0,
    correctCount: 0,
    incorrectCount: 0,
    unmarkedCount: 0,
    overallWinRate: null,
  };

  const handleMarkOutcome = async (jobId, slotIndex, outcome) => {
    const key = `${jobId}:${slotIndex}`;
    setUpdatingKey(key);
    try {
      await updateOutcomeMutation.mutateAsync({ jobId, slotIndex, outcome });
    } catch (err) {
      setToast({
        message: err.message || 'Failed to update signal outcome',
        type: 'error',
      });
    } finally {
      setUpdatingKey(null);
    }
  };

  const handleToggleLock = async (asset, locked) => {
    const boxId = asset.jobId || asset.currencyPair;
    setLockingJobId(boxId);
    try {
      const slots = asset.signals.map((s) => ({
        jobId: s.jobId,
        slotIndex: s.slotIndex,
      }));
      await toggleLockMutation.mutateAsync({ locked, slots });
      setToast({
        message: locked
          ? `${asset.currencyPair} (${asset.timeframe}) schedule locked.`
          : `${asset.currencyPair} (${asset.timeframe}) schedule unlocked.`,
        type: locked ? 'success' : 'info',
      });
    } catch (err) {
      setToast({
        message: err.message || 'Failed to update lock status',
        type: 'error',
      });
    } finally {
      setLockingJobId(null);
    }
  };

  return (
    <div className="space-y-6">
      <Toast
        message={toast.message}
        type={toast.type}
        onClose={() => setToast({ message: '', type: 'success' })}
      />

      {/* PAGE HEADER */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <BarChart3 className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              Assets Analysis
            </h1>
            <p className="text-xs text-slate-400">
              Review generated Auto Signals per asset, mark real market outcomes (Correct / Incorrect), and analyze win ratios
            </p>
          </div>
        </div>
      </div>

      {/* FILTER BAR (DEFAULTS TO CURRENT DATE) */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 shadow-lg backdrop-blur-md lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 mr-1">
            <Calendar className="h-4 w-4 text-emerald-400" />
            Date:
          </span>

          {[
            { id: 'TODAY', label: 'Today' },
            { id: 'YESTERDAY', label: 'Yesterday' },
            { id: 'ALL', label: 'All Dates' },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => {
                setDateMode(btn.id);
                if (btn.id === 'TODAY') setSelectedDate(getLocalDateInput(0));
                if (btn.id === 'YESTERDAY') setSelectedDate(getLocalDateInput(-1));
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                dateMode === btn.id
                  ? 'bg-emerald-600 text-white shadow'
                  : 'border border-slate-800 bg-slate-950 text-slate-300 hover:text-white'
              }`}
            >
              {btn.label}
            </button>
          ))}

          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              setSelectedDate(e.target.value);
              setDateMode('CUSTOM');
            }}
            className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs font-mono text-white focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Filter className="h-3.5 w-3.5 text-sky-400" />
            Asset:
          </span>

          <select
            value={selectedPair}
            onChange={(e) => setSelectedPair(e.target.value)}
            className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-sky-300 focus:border-sky-500 focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Assets ({availablePairs.length})</option>
            {availablePairs.map((pair) => (
              <option key={pair} value={pair}>
                {pair}
              </option>
            ))}
          </select>

          <select
            value={selectedTimeframe}
            onChange={(e) => setSelectedTimeframe(e.target.value)}
            className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs font-mono font-semibold text-indigo-300 focus:border-indigo-500 focus:outline-none cursor-pointer"
          >
            <option value="ALL">All TF ({availableTimeframes.length})</option>
            {availableTimeframes.map((tf) => (
              <option key={tf} value={tf}>
                TF {tf}
              </option>
            ))}
          </select>

          {(dateMode !== 'TODAY' || selectedPair !== 'ALL' || selectedTimeframe !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setDateMode('TODAY');
                setSelectedDate(getLocalDateInput(0));
                setSelectedPair('ALL');
                setSelectedTimeframe('ALL');
              }}
              className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-slate-400 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          )}
        </div>
      </div>

      {/* OVERALL SUMMARY STRIP */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          title="Schedules Shown"
          value={overall.totalSchedules ?? assets.length}
          change={`${overall.totalAssets} assets · ${overall.totalSignals} signals`}
          isPositive={true}
          icon={Globe}
        />
        <StatCard
          title="Marked Correct"
          value={overall.correctCount}
          change={`${overall.unmarkedCount} unmarked`}
          isPositive={true}
          icon={CheckCircle2}
        />
        <StatCard
          title="Marked Incorrect"
          value={overall.incorrectCount}
          change="Real market misses"
          isPositive={false}
          icon={XCircle}
        />
        <StatCard
          title="Overall Win Ratio"
          value={overall.overallWinRate !== null ? `${overall.overallWinRate}%` : '—'}
          change={
            overall.markedCount > 0
              ? `${overall.correctCount}/${overall.markedCount} verified`
              : 'No signals verified yet'
          }
          isPositive={(overall.overallWinRate ?? 0) >= 50}
          icon={Award}
        />
      </div>

      {/* PER-ASSET ANALYSIS DIV BOXES */}
      {isLoading ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/50 text-slate-400">
          <Loader2 className="h-7 w-7 animate-spin text-emerald-500" />
          <p className="mt-3 text-xs">Loading asset signal history...</p>
        </div>
      ) : assets.length === 0 ? (
        <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
          <Activity className="h-10 w-10 text-slate-600 mb-3" />
          <h3 className="text-sm font-bold text-slate-200">
            No Auto Signals Found for{' '}
            {dateMode === 'TODAY'
              ? 'Today'
              : dateMode === 'YESTERDAY'
                ? 'Yesterday'
                : dateMode === 'ALL'
                  ? 'Selected Filter'
                  : selectedDate}
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-400">
            Generate signals from the Auto Signals page first, or switch the date filter to Yesterday / All Dates to inspect earlier runs.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {assets.map((asset) => {
            const boxId = asset.jobId || `${asset.currencyPair}::${asset.timeframe}`;
            return (
              <AssetAnalysisBox
                key={boxId}
                asset={asset}
                showDate={dateMode === 'ALL'}
                updatingKey={updatingKey}
                isLocking={lockingJobId === boxId}
                onMarkOutcome={handleMarkOutcome}
                onToggleLock={handleToggleLock}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AssetsAnalysisPage;
