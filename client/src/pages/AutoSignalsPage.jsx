import { useState, useEffect, useMemo } from 'react';
import {
  Timer,
  Globe,
  Clock,
  ChevronDown,
  Play,
  Square,
  Trash2,
  Download,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  CheckCircle2,
  XCircle,
  Loader2,
  SlidersHorizontal,
  AlertCircle,
  X,
} from 'lucide-react';
import StatCard from '../components/common/StatCard';
import Badge from '../components/common/Badge';
import Toast from '../components/common/Toast';
import SelectPairModal from '../components/common/SelectPairModal';
import SelectTimeframeModal, { TIMEFRAME_OPTIONS } from '../components/common/SelectTimeframeModal';
import LiveClockWidget from '../components/common/LiveClockWidget';
import {
  useAutoSignalJobs,
  useAutoSignalJob,
  useCreateAutoSignalJob,
  useStopAutoSignalJob,
  useDeleteAutoSignalJob,
} from '../hooks/useAutoSignals';
import autoSignalService from '../services/autoSignalService';

const LEAD_TIME_PRESETS = [
  { value: 0, label: '0s before' },
  { value: 3, label: '3s before' },
  { value: 5, label: '5s before (Default)' },
  { value: 10, label: '10s before' },
  { value: 15, label: '15s before' },
  { value: 30, label: '30s before' },
];

const toTimeInputValue = (date) => {
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const parse24hTime = (timeStr = '12:00') => {
  const [hRaw, mRaw] = String(timeStr).split(':').map(Number);
  const h24 = Number.isNaN(hRaw) ? 12 : Math.max(0, Math.min(23, hRaw));
  const minute = Number.isNaN(mRaw) ? 0 : Math.max(0, Math.min(59, mRaw));
  const period = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute, period };
};

const to24hTime = (hour12, minute, period) => {
  const pad = (n) => String(n).padStart(2, '0');
  let h24 = Number(hour12) || 12;
  if (period === 'AM') {
    h24 = h24 === 12 ? 0 : h24;
  } else {
    h24 = h24 === 12 ? 12 : h24 + 12;
  }
  return `${pad(h24)}:${pad(minute)}`;
};

const HOURS_12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MINUTES_60 = Array.from({ length: 60 }, (_, idx) => idx);

/**
 * Clean 12-hour Hour / Minute / AM-PM selector without native <input type="time"> quirks
 */
const CleanTimeSelector = ({ value, onChange }) => {
  const { hour12, minute, period } = parse24hTime(value);
  const pad = (n) => String(n).padStart(2, '0');

  return (
    <div className="flex items-center gap-1.5">
      <select
        value={hour12}
        onChange={(e) => onChange(to24hTime(Number(e.target.value), minute, period))}
        aria-label="Hour"
        className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-2 text-sm font-mono font-bold text-white focus:border-emerald-500 focus:outline-none cursor-pointer"
      >
        {HOURS_12.map((h) => (
          <option key={h} value={h} className="bg-slate-950 text-white">
            {pad(h)}
          </option>
        ))}
      </select>

      <span className="font-mono text-base font-bold text-slate-500">:</span>

      <select
        value={minute}
        onChange={(e) => onChange(to24hTime(hour12, Number(e.target.value), period))}
        aria-label="Minute"
        className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-2 text-sm font-mono font-bold text-white focus:border-emerald-500 focus:outline-none cursor-pointer"
      >
        {MINUTES_60.map((m) => (
          <option key={m} value={m} className="bg-slate-950 text-white">
            {pad(m)}
          </option>
        ))}
      </select>

      <div className="ml-1 flex rounded-lg border border-slate-800 bg-slate-900 p-0.5">
        {['AM', 'PM'].map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onChange(to24hTime(hour12, minute, p))}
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
  );
};

const resolveScheduleWindow = (startTimeStr, endTimeStr, nowMs) => {
  if (!startTimeStr || !endTimeStr) return null;
  const [sh, sm, ss = 0] = startTimeStr.split(':').map(Number);
  const [eh, em, es = 0] = endTimeStr.split(':').map(Number);
  if ([sh, sm, ss, eh, em, es].some((n) => Number.isNaN(n))) return null;

  const start = new Date(nowMs);
  start.setHours(sh, sm, ss, 0);
  if (start.getTime() < nowMs - 5 * 60 * 1000) {
    start.setDate(start.getDate() + 1);
  }

  const end = new Date(start);
  end.setHours(eh, em, es, 0);
  if (end.getTime() <= start.getTime()) {
    end.setDate(end.getDate() + 1);
  }

  return { start, end };
};

const formatFriendlyDayTime = (date, nowMs) => {
  if (!date) return '—';
  const today = new Date(nowMs);
  const isToday =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();
  const timeStr = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
  return `${isToday ? 'Today' : 'Tomorrow'} ${timeStr}`;
};

const parseTimeframeToSeconds = (tf) => {
  const parts = String(tf || '01:00')
    .split(':')
    .map((n) => Number(n) || 0);
  if (parts.length === 3) {
    return Math.max(5, parts[0] * 3600 + parts[1] * 60 + parts[2]);
  }
  const mins = parts[0] || 0;
  const secs = parts[1] || 0;
  return Math.max(5, mins * 60 + secs);
};

const getTimeframeLabel = (tf) => {
  const match = TIMEFRAME_OPTIONS.find((item) => item.value === tf);
  if (match) return match.label;
  return `Custom (${formatDurationLabel(parseTimeframeToSeconds(tf))})`;
};

const getNextCandleDate = (intervalSec, leadSec) => {
  const now = new Date();
  const minValidTargetMs = now.getTime() + (leadSec + 3) * 1000;
  const stepMs = Math.max(5, intervalSec) * 1000;

  // Align to whole minutes if interval is >= 60s and divisible by 60s
  if (intervalSec >= 60 && intervalSec % 60 === 0) {
    const startOfMinute = new Date(now);
    startOfMinute.setSeconds(0, 0);
    let candidate = startOfMinute.getTime() + 60000;
    while (candidate < minValidTargetMs) {
      candidate += 60000;
    }
    return new Date(candidate);
  }

  return new Date(Math.ceil(minValidTargetMs / stepMs) * stepMs);
};

const formatDateTime = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleString([], {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
};

const formatTimeOnly = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
};

const formatDurationLabel = (seconds) => {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
};

const formatCountdown = (ms) => {
  if (ms <= 0) return '00:00';
  const totalSec = Math.ceil(ms / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
};

const getJobStatusVariant = (status) => {
  switch (status) {
    case 'RUNNING':
      return 'info';
    case 'SCHEDULED':
      return 'warning';
    case 'COMPLETED':
      return 'success';
    case 'STOPPED':
    case 'FAILED':
      return 'danger';
    default:
      return 'neutral';
  }
};

const AutoSignalsPage = () => {
  // Configuration State
  const [selectedPair, setSelectedPair] = useState('USD/BDT (OTC)');
  const [selectedTimeframe, setSelectedTimeframe] = useState('02:00');
  const [matchTimeframeInterval, setMatchTimeframeInterval] = useState(true);
  const [customIntervalMin, setCustomIntervalMin] = useState(2);
  const [customIntervalSec, setCustomIntervalSec] = useState(0);

  const [leadMode, setLeadMode] = useState('5'); // preset string or 'custom'
  const [customLeadSec, setCustomLeadSec] = useState(5);

  const [startTimeInput, setStartTimeInput] = useState(() => toTimeInputValue(new Date()));
  const [endTimeInput, setEndTimeInput] = useState(() =>
    toTimeInputValue(new Date(Date.now() + 30 * 60 * 1000))
  );

  // Modals & UI State
  const [isPairModalOpen, setIsPairModalOpen] = useState(false);
  const [isTimeframeModalOpen, setIsTimeframeModalOpen] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState(null);
  const [slotFilter, setSlotFilter] = useState('ALL');
  const [isExporting, setIsExporting] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const [toast, setToast] = useState({ message: '', type: 'success' });

  // Queries & Mutations
  const { data: jobsResponse, isLoading: jobsLoading } = useAutoSignalJobs();
  const jobs = jobsResponse?.data?.jobs || [];

  const activeRunningJob = jobs.find(
    (j) => j.status === 'RUNNING' || j.status === 'SCHEDULED'
  );
  const effectiveJobId =
    selectedJobId === '' ? null : selectedJobId || activeRunningJob?._id || null;
  const { data: jobDetailResponse, isLoading: detailLoading } = useAutoSignalJob(effectiveJobId);
  const activeJob = jobDetailResponse?.data?.job || null;

  const createJobMutation = useCreateAutoSignalJob();
  const stopJobMutation = useStopAutoSignalJob();
  const deleteJobMutation = useDeleteAutoSignalJob();

  // Live 1s ticker for countdowns & past/upcoming preview indicators
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
  };

  const intervalSeconds = useMemo(() => {
    if (matchTimeframeInterval) {
      return parseTimeframeToSeconds(selectedTimeframe);
    }
    return Math.max(5, (Number(customIntervalMin) || 0) * 60 + (Number(customIntervalSec) || 0));
  }, [matchTimeframeInterval, selectedTimeframe, customIntervalMin, customIntervalSec]);

  const leadSeconds = useMemo(() => {
    if (leadMode === 'custom') {
      return Math.max(0, Math.min(300, Number(customLeadSec) || 0));
    }
    return Number(leadMode);
  }, [leadMode, customLeadSec]);

  const scheduleWindow = useMemo(
    () => resolveScheduleWindow(startTimeInput, endTimeInput, nowMs),
    [startTimeInput, endTimeInput, nowMs]
  );

  // Live schedule preview
  const schedulePreview = useMemo(() => {
    if (!scheduleWindow) {
      return { valid: false, error: 'Choose valid start and end times.', slots: [] };
    }
    const { start, end } = scheduleWindow;

    const stepMs = intervalSeconds * 1000;
    const leadMs = leadSeconds * 1000;
    const slots = [];
    let cursor = start.getTime();
    let idx = 1;

    while (cursor <= end.getTime()) {
      if (slots.length >= 2000) {
        return {
          valid: false,
          error: 'Schedule exceeds 2,000 requests max. Increase interval or shorten window.',
          slots,
        };
      }
      const targetCandleTime = new Date(cursor);
      const scheduledRequestTime = new Date(cursor - leadMs);
      const isPast = scheduledRequestTime.getTime() < nowMs - 2000;
      slots.push({
        slotIndex: idx,
        targetCandleTime,
        scheduledRequestTime,
        isPast,
      });
      idx += 1;
      cursor += stepMs;
    }

    const upcomingCount = slots.filter((s) => !s.isPast).length;
    if (upcomingCount === 0) {
      return {
        valid: false,
        error: 'All scheduled request times are already in the past.',
        slots,
      };
    }

    return {
      valid: true,
      error: '',
      slots,
      upcomingCount,
      skippedCount: slots.length - upcomingCount,
    };
  }, [scheduleWindow, intervalSeconds, leadSeconds, nowMs]);

  const handleSnapStartNextCandle = () => {
    const nextStart = getNextCandleDate(intervalSeconds, leadSeconds);
    const durationMs = scheduleWindow
      ? scheduleWindow.end.getTime() - scheduleWindow.start.getTime()
      : 30 * 60 * 1000;

    setStartTimeInput(toTimeInputValue(nextStart));
    setEndTimeInput(toTimeInputValue(new Date(nextStart.getTime() + durationMs)));
  };

  const handleEndPresetDuration = (minutes) => {
    const startRef = scheduleWindow?.start || new Date();
    setEndTimeInput(toTimeInputValue(new Date(startRef.getTime() + minutes * 60 * 1000)));
  };

  const handleEndPresetClock = (hourStr) => {
    setEndTimeInput(hourStr);
  };

  const handleStartSchedule = async (e) => {
    e.preventDefault();
    if (!schedulePreview.valid || !scheduleWindow) {
      showToast(schedulePreview.error || 'Invalid schedule configuration', 'error');
      return;
    }

    try {
      const res = await createJobMutation.mutateAsync({
        currencyPair: selectedPair,
        timeframe: selectedTimeframe,
        startTime: scheduleWindow.start.toISOString(),
        endTime: scheduleWindow.end.toISOString(),
        intervalSeconds,
        leadSeconds,
      });

      const createdJob = res.data?.job;
      if (createdJob?._id) {
        setSelectedJobId(createdJob._id);
      }
      showToast(
        `Auto-signal schedule started (${schedulePreview.upcomingCount} requests queued)!`,
        'success'
      );
    } catch (err) {
      showToast(err.message || 'Failed to start auto-signal schedule', 'error');
    }
  };

  const handleStopJob = async (jobId) => {
    try {
      await stopJobMutation.mutateAsync(jobId);
      showToast('Auto-signal schedule stopped.', 'info');
    } catch (err) {
      showToast(err.message || 'Failed to stop schedule', 'error');
    }
  };

  const handleDeleteJob = async (jobId) => {
    try {
      await deleteJobMutation.mutateAsync(jobId);
      if (selectedJobId === jobId) {
        setSelectedJobId(null);
      }
      showToast('Auto-signal report deleted.', 'info');
    } catch (err) {
      showToast(err.message || 'Failed to delete report', 'error');
    }
  };

  const handleExportCsv = async (job) => {
    if (!job?._id) return;
    setIsExporting(true);
    try {
      const safePair = job.currencyPair.replace(/[^a-zA-Z0-9_-]+/g, '_');
      await autoSignalService.exportCsv(job._id, `auto_signals_${safePair}`);
      showToast('CSV report downloaded.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to export CSV report', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const filteredReportSlots = useMemo(() => {
    const slots = activeJob?.slots || [];
    if (slotFilter === 'ALL') return slots;
    if (slotFilter === 'EXECUTED') {
      return slots.filter((s) => s.status === 'SUCCESS' || s.status === 'FAILED');
    }
    if (slotFilter === 'BUY') {
      return slots.filter((s) => ['BUY', 'UP'].includes((s.signal || '').toUpperCase()));
    }
    if (slotFilter === 'SELL') {
      return slots.filter((s) => ['SELL', 'DOWN'].includes((s.signal || '').toUpperCase()));
    }
    if (slotFilter === 'FAILED') {
      return slots.filter((s) => s.status === 'FAILED');
    }
    return slots;
  }, [activeJob, slotFilter]);

  const nextSlot = activeJob?.summary?.nextScheduledSlot || null;
  const countdownMs = nextSlot ? new Date(nextSlot.scheduledRequestTime).getTime() - nowMs : 0;

  return (
    <div className="space-y-6">
      <Toast
        message={toast.message}
        type={toast.type}
        onClose={() => setToast({ message: '', type: 'success' })}
      />

      <SelectPairModal
        isOpen={isPairModalOpen}
        onClose={() => setIsPairModalOpen(false)}
        selectedPair={selectedPair}
        onSelectPair={setSelectedPair}
      />

      <SelectTimeframeModal
        isOpen={isTimeframeModalOpen}
        onClose={() => setIsTimeframeModalOpen(false)}
        selectedTimeframe={selectedTimeframe}
        onSelectTimeframe={setSelectedTimeframe}
      />

      {/* PAGE HEADER */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <Timer className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              Auto Signal Scheduler &amp; Report
            </h1>
            <p className="text-xs text-slate-400">
              Schedule automated Signal24x7 requests before each candle timestamp and generate an analysis report
            </p>
          </div>
        </div>

        <LiveClockWidget />
      </div>

      {/* CLEAN & LIGHTWEIGHT AUTO REQUEST BAR */}
      <form
        onSubmit={handleStartSchedule}
        className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-xl backdrop-blur-md space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
              Auto Request Setup
            </h2>
          </div>

          {scheduleWindow && (
            <span className="text-xs font-medium text-slate-400">
              {formatFriendlyDayTime(scheduleWindow.start, nowMs)} →{' '}
              <span className="text-slate-200 font-semibold">
                {formatFriendlyDayTime(scheduleWindow.end, nowMs)}
              </span>
            </span>
          )}
        </div>

        {/* Row 1: Pair & Timeframe */}
        <div className="grid gap-3 sm:grid-cols-2">
          {/* Pair */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Currency Pair
            </span>
            <button
              type="button"
              onClick={() => setIsPairModalOpen(true)}
              className="mt-1.5 flex w-full items-center justify-between text-sm font-bold text-sky-400 hover:text-sky-300 transition-colors"
            >
              <span className="flex items-center gap-2 truncate">
                <Globe className="h-4 w-4 shrink-0" />
                <span className="truncate">{selectedPair}</span>
              </span>
              <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
            </button>
          </div>

          {/* Timeframe */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Timeframe
            </span>
            <button
              type="button"
              onClick={() => setIsTimeframeModalOpen(true)}
              className="mt-1.5 flex w-full items-center justify-between text-sm font-bold text-indigo-400 font-mono hover:text-indigo-300 transition-colors"
            >
              <span className="flex items-center gap-2 truncate">
                <Clock className="h-4 w-4 shrink-0 font-sans" />
                <span>{selectedTimeframe}</span>
                <span className="text-xs font-sans font-normal text-slate-400">
                  ({getTimeframeLabel(selectedTimeframe)})
                </span>
              </span>
              <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
            </button>
          </div>
        </div>

        {/* Row 2: Start Time & Run Until */}
        <div className="grid gap-3 sm:grid-cols-2">
          {/* Start Time Card */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Start From
              </span>
              <span className="text-[11px] font-semibold text-emerald-400">
                {scheduleWindow ? formatFriendlyDayTime(scheduleWindow.start, nowMs) : '—'}
              </span>
            </div>

            <CleanTimeSelector value={startTimeInput} onChange={setStartTimeInput} />

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  const durMs = scheduleWindow
                    ? scheduleWindow.end.getTime() - scheduleWindow.start.getTime()
                    : 30 * 60 * 1000;
                  setStartTimeInput(toTimeInputValue(now));
                  setEndTimeInput(toTimeInputValue(new Date(now.getTime() + durMs)));
                }}
                className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/20 transition-colors"
              >
                Now
              </button>
              <button
                type="button"
                onClick={handleSnapStartNextCandle}
                className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors"
              >
                Next Candle
              </button>
              {[
                { label: 'In 5m', mins: 5 },
                { label: 'In 15m', mins: 15 },
                { label: 'In 30m', mins: 30 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    const target = new Date(Date.now() + preset.mins * 60 * 1000);
                    const durMs = scheduleWindow
                      ? scheduleWindow.end.getTime() - scheduleWindow.start.getTime()
                      : 30 * 60 * 1000;
                    setStartTimeInput(toTimeInputValue(target));
                    setEndTimeInput(toTimeInputValue(new Date(target.getTime() + durMs)));
                  }}
                  className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:border-slate-700 hover:text-white transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Run Until Card */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Run Until
              </span>
              <span className="text-[11px] font-semibold text-indigo-300">
                {scheduleWindow ? formatFriendlyDayTime(scheduleWindow.end, nowMs) : '—'}
              </span>
            </div>

            <CleanTimeSelector value={endTimeInput} onChange={setEndTimeInput} />

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {[
                { label: '+30m', onClick: () => handleEndPresetDuration(30) },
                { label: '+1h', onClick: () => handleEndPresetDuration(60) },
                { label: '+2h', onClick: () => handleEndPresetDuration(120) },
                { label: '8:00 PM', onClick: () => handleEndPresetClock('20:00') },
                { label: '10:00 PM', onClick: () => handleEndPresetClock('22:00') },
                { label: '1:00 AM', onClick: () => handleEndPresetClock('01:00') },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={preset.onClick}
                  className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:border-indigo-500/50 hover:bg-indigo-600/20 hover:text-white transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Compact Bottom Options & Start Action */}
        <div className="flex flex-col gap-3 border-t border-slate-800/80 pt-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {/* Lead Time selector */}
            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5">
              <span className="text-slate-400 font-medium">Lead:</span>
              <select
                value={leadMode}
                onChange={(e) => setLeadMode(e.target.value)}
                className="bg-transparent font-semibold text-amber-400 focus:outline-none cursor-pointer"
              >
                {LEAD_TIME_PRESETS.map((opt) => (
                  <option key={opt.value} value={String(opt.value)} className="bg-slate-950 text-slate-200">
                    {opt.label}
                  </option>
                ))}
                <option value="custom" className="bg-slate-950 text-slate-200">
                  Custom...
                </option>
              </select>
              {leadMode === 'custom' && (
                <input
                  type="number"
                  min={0}
                  max={300}
                  value={customLeadSec}
                  onChange={(e) => setCustomLeadSec(e.target.value)}
                  className="w-14 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-center font-mono text-white focus:border-amber-500 focus:outline-none"
                  title="Seconds before candle"
                />
              )}
            </div>

            {/* Interval selector */}
            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5">
              <span className="text-slate-400 font-medium">Every:</span>
              <select
                value={matchTimeframeInterval ? 'match' : 'custom'}
                onChange={(e) => setMatchTimeframeInterval(e.target.value === 'match')}
                className="bg-transparent font-semibold text-indigo-400 focus:outline-none cursor-pointer"
              >
                <option value="match" className="bg-slate-950 text-slate-200">
                  {formatDurationLabel(parseTimeframeToSeconds(selectedTimeframe))} (Match TF)
                </option>
                <option value="custom" className="bg-slate-950 text-slate-200">
                  Custom interval...
                </option>
              </select>
              {!matchTimeframeInterval && (
                <div className="flex items-center gap-1 font-mono">
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    value={customIntervalMin}
                    onChange={(e) => setCustomIntervalMin(e.target.value)}
                    className="w-12 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-center text-white focus:border-indigo-500 focus:outline-none"
                  />
                  <span className="text-slate-400">m</span>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={customIntervalSec}
                    onChange={(e) => setCustomIntervalSec(e.target.value)}
                    className="w-12 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-center text-white focus:border-indigo-500 focus:outline-none"
                  />
                  <span className="text-slate-400">s</span>
                </div>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={!schedulePreview.valid || createJobMutation.isPending}
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-500 transition-all disabled:opacity-50"
          >
            {createJobMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Starting...
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current" />
                Start Auto Signals ({schedulePreview.upcomingCount || 0})
              </>
            )}
          </button>
        </div>

        {!schedulePreview.valid && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{schedulePreview.error}</span>
          </div>
        )}
      </form>

      {/* SAVED / ACTIVE SCHEDULES & COMPLETE REPORT */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT: RUNS LIST */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-xl backdrop-blur-md space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
              Auto Signal Runs ({jobs.length})
            </h2>
          </div>

          {jobsLoading ? (
            <div className="flex items-center justify-center py-10 text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
            </div>
          ) : jobs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-400">
              No auto-signal runs yet. Configure one above to start collecting signals and building reports.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
              {jobs.map((job) => {
                const isSelected = job._id === effectiveJobId;
                const isRunning = job.status === 'RUNNING' || job.status === 'SCHEDULED';
                const doneCount = (job.summary?.successCount || 0) + (job.summary?.failedCount || 0);
                return (
                  <div
                    key={job._id}
                    onClick={() =>
                      setSelectedJobId(effectiveJobId === job._id ? '' : job._id)
                    }
                    className={`cursor-pointer rounded-xl border p-3.5 transition-all ${
                      isSelected
                        ? 'border-indigo-500/60 bg-indigo-500/10 shadow-md'
                        : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm text-white">{job.currencyPair}</div>
                        <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                          TF {job.timeframe} · Int {formatDurationLabel(job.intervalSeconds)} · -{job.leadSeconds}s
                        </div>
                      </div>
                      <Badge variant={getJobStatusVariant(job.status)}>{job.status}</Badge>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        {doneCount}/{job.summary?.totalSlots || 0} done
                        {job.summary?.successCount ? ` (${job.summary.buyCount}↑ / ${job.summary.sellCount}↓)` : ''}
                      </span>

                      <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {isRunning ? (
                          <button
                            type="button"
                            onClick={() => handleStopJob(job._id)}
                            disabled={stopJobMutation.isPending}
                            className="rounded-md bg-rose-500/15 px-2 py-1 text-[10px] font-bold text-rose-400 hover:bg-rose-500/25 transition-colors"
                            title="Stop schedule"
                          >
                            Stop
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleDeleteJob(job._id)}
                            disabled={deleteJobMutation.isPending}
                            className="rounded-md p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400 transition-colors"
                            title="Delete report"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-1.5 text-[10px] text-slate-500">
                      {formatDateTime(job.startTime)} → {formatTimeOnly(job.endTime)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT: COMPLETE ANALYSIS REPORT (only shown when a schedule is active or selected) */}
        {(effectiveJobId || detailLoading) && (
          <div className="lg:col-span-8 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl backdrop-blur-md space-y-5">
            {detailLoading ? (
              <div className="flex min-h-[300px] items-center justify-center text-slate-400">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
              </div>
            ) : !activeJob ? null : (
              <>
              {/* Report Header */}
              <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-lg font-bold text-white">
                      {activeJob.currencyPair} — Analysis Report
                    </h2>
                    <Badge variant={getJobStatusVariant(activeJob.status)}>{activeJob.status}</Badge>
                  </div>
                  <p className="text-xs text-slate-400 mt-1 font-mono">
                    Timeframe: {activeJob.timeframe} · Interval: {formatDurationLabel(activeJob.intervalSeconds)} · Lead: -{activeJob.leadSeconds}s ·{' '}
                    {formatDateTime(activeJob.startTime)} → {formatDateTime(activeJob.endTime)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {(activeJob.status === 'RUNNING' || activeJob.status === 'SCHEDULED') && (
                    <button
                      type="button"
                      onClick={() => handleStopJob(activeJob._id)}
                      disabled={stopJobMutation.isPending}
                      className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-500 transition-colors"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                      Stop
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleExportCsv(activeJob)}
                    disabled={isExporting}
                    className="flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-400 hover:bg-emerald-500/20 transition-colors disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {isExporting ? 'Exporting...' : 'Download CSV'}
                  </button>

                  {selectedJobId &&
                    activeJob.status !== 'RUNNING' &&
                    activeJob.status !== 'SCHEDULED' && (
                      <button
                        type="button"
                        onClick={() => setSelectedJobId(null)}
                        className="rounded-xl border border-slate-800 bg-slate-950 p-2 text-slate-400 hover:text-white transition-colors"
                        title="Close report"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                </div>
              </div>

              {/* Live Countdown Banner */}
              {(activeJob.status === 'RUNNING' || activeJob.status === 'SCHEDULED') && nextSlot && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-3">
                  <div className="flex items-center gap-2.5 text-xs text-indigo-200">
                    <span className="h-2.5 w-2.5 rounded-full bg-indigo-400 animate-ping" />
                    <span>
                      Next request (#{nextSlot.slotIndex}) fires at{' '}
                      <strong className="font-mono text-amber-300">
                        {formatTimeOnly(nextSlot.scheduledRequestTime)}
                      </strong>{' '}
                      for{' '}
                      <strong className="font-mono text-white">
                        {formatTimeOnly(nextSlot.targetCandleTime)}
                      </strong>{' '}
                      candle
                    </span>
                  </div>
                  <div className="font-mono text-base font-extrabold text-indigo-300">
                    in {formatCountdown(countdownMs)}
                  </div>
                </div>
              )}

              {/* Summary Metrics */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <StatCard
                  title="Completed"
                  value={`${activeJob.summary.successCount} / ${activeJob.summary.totalSlots}`}
                  change={`${activeJob.summary.failedCount} failed · ${activeJob.summary.pendingCount} pending`}
                  isPositive={activeJob.summary.failedCount === 0}
                  icon={Activity}
                />
                <StatCard
                  title="BUY / UP Signals"
                  value={`${activeJob.summary.buyCount} (${activeJob.summary.buyPercentage}%)`}
                  change="Bullish direction"
                  isPositive={true}
                  icon={ArrowUpRight}
                />
                <StatCard
                  title="SELL / DOWN Signals"
                  value={`${activeJob.summary.sellCount} (${activeJob.summary.sellPercentage}%)`}
                  change="Bearish direction"
                  isPositive={false}
                  icon={ArrowDownRight}
                />
                <StatCard
                  title="Avg Strength"
                  value={
                    activeJob.summary.averageStrength !== null
                      ? activeJob.summary.averageStrength
                      : '—'
                  }
                  change="Mean signal strength"
                  isPositive={true}
                  icon={CheckCircle2}
                />
              </div>

              {/* Analyzer Breakdown */}
              {Object.keys(activeJob.summary.analyzerBreakdown || {}).length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-950/60 px-4 py-2.5 text-xs">
                  <span className="font-semibold uppercase tracking-wider text-slate-400 mr-1">
                    Analyzer Breakdown:
                  </span>
                  {Object.entries(activeJob.summary.analyzerBreakdown).map(([key, count]) => (
                    <span
                      key={key}
                      className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 font-medium text-slate-200 capitalize"
                    >
                      {key}: <strong className="text-indigo-400">{count}</strong>
                    </span>
                  ))}
                </div>
              )}

              {/* Slot Filter Tabs */}
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'ALL', label: `All (${activeJob.slots.length})` },
                  {
                    id: 'EXECUTED',
                    label: `Executed (${activeJob.summary.successCount + activeJob.summary.failedCount})`,
                  },
                  { id: 'BUY', label: `BUY / UP (${activeJob.summary.buyCount})` },
                  { id: 'SELL', label: `SELL / DOWN (${activeJob.summary.sellCount})` },
                  { id: 'FAILED', label: `Failed (${activeJob.summary.failedCount})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSlotFilter(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      slotFilter === tab.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Complete Chronological Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/50 max-h-[460px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-950 text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2.5">#</th>
                      <th className="px-3 py-2.5">Target Candle</th>
                      <th className="px-3 py-2.5">Request Time</th>
                      <th className="px-3 py-2.5">Executed At</th>
                      <th className="px-3 py-2.5">Signal</th>
                      <th className="px-3 py-2.5">Strength</th>
                      <th className="px-3 py-2.5">Analyzer</th>
                      <th className="px-3 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {filteredReportSlots.map((slot) => {
                      const sigUpper = (slot.signal || '').toUpperCase();
                      const isSell = sigUpper === 'SELL' || sigUpper === 'DOWN';
                      const isBuy = sigUpper === 'BUY' || sigUpper === 'UP';

                      return (
                        <tr key={slot.slotIndex} className="hover:bg-slate-900/50">
                          <td className="px-3 py-2.5 font-mono text-slate-400">{slot.slotIndex}</td>
                          <td className="px-3 py-2.5 font-mono text-slate-200 whitespace-nowrap">
                            {formatTimeOnly(slot.targetCandleTime)}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-amber-400 whitespace-nowrap">
                            {formatTimeOnly(slot.scheduledRequestTime)}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-slate-400 whitespace-nowrap">
                            {formatTimeOnly(slot.executedAt)}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {slot.signal ? (
                              <span
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-bold ${
                                  isSell
                                    ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                                    : isBuy
                                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                      : 'bg-slate-800 text-slate-200'
                                }`}
                              >
                                {isSell ? (
                                  <ArrowDownRight className="h-3.5 w-3.5" />
                                ) : (
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                )}
                                {slot.signal}
                              </span>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-mono font-semibold text-indigo-300">
                            {slot.signalStrength || '—'}
                          </td>
                          <td className="px-3 py-2.5 capitalize text-slate-300">
                            {slot.currencyAnalyzer || '—'}
                          </td>
                          <td className="px-3 py-2.5">
                            {slot.status === 'SUCCESS' && (
                              <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Success
                              </span>
                            )}
                            {slot.status === 'FAILED' && (
                              <span
                                className="inline-flex items-center gap-1 text-rose-400 font-semibold"
                                title={slot.errorMessage}
                              >
                                <XCircle className="h-3.5 w-3.5" /> Failed
                              </span>
                            )}
                            {slot.status === 'RUNNING' && (
                              <span className="inline-flex items-center gap-1 text-indigo-400 font-semibold">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Running
                              </span>
                            )}
                            {slot.status === 'PENDING' && (
                              <span className="text-slate-400">Pending</span>
                            )}
                            {slot.status === 'SKIPPED' && (
                              <span className="text-slate-500" title={slot.errorMessage}>
                                Skipped
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
          </div>
        )}
      </div>
    </div>
  );
};

export default AutoSignalsPage;
