import AutoSignalJob from '../models/autoSignalJob.model.js';
import signalService from './signal.service.js';
import AppError from '../utils/AppError.js';

const MAX_SLOTS_PER_JOB = 2000;
const MAX_TIMEOUT_CHUNK_MS = 60 * 60 * 1000; // 1 hour chunking prevents 32-bit timer overflow
const PAST_GRACE_MS = 2000;

const isBuySignal = (signal = '') => {
  const normalized = signal.trim().toUpperCase();
  return normalized === 'BUY' || normalized === 'UP';
};

const isSellSignal = (signal = '') => {
  const normalized = signal.trim().toUpperCase();
  return normalized === 'SELL' || normalized === 'DOWN';
};

const escapeCsv = (value) => {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

/**
 * Service managing scheduled Signal24x7 auto-requests and analysis reports.
 * Reuses signalService.generateSignal without altering existing trading or signal flows.
 */
class AutoSignalService {
  constructor() {
    this.timers = new Map();
    this.signalQueue = Promise.resolve();
  }

  /**
   * Serialize Signal24x7 calls so concurrent jobs do not race on session auth cookies
   */
  enqueueSignalCall(fn) {
    const run = this.signalQueue.then(fn, fn);
    this.signalQueue = run.catch(() => {});
    return run;
  }

  /**
   * Clear an active scheduled timeout for a job
   */
  clearTimer(jobId) {
    const key = String(jobId);
    const existing = this.timers.get(key);
    if (existing) {
      clearTimeout(existing);
      this.timers.delete(key);
    }
  }

  /**
   * Build target candle slots and pre-candle request timestamps
   */
  buildSlots({ startTime, endTime, intervalSeconds, leadSeconds }) {
    const start = new Date(startTime);
    const end = new Date(endTime);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new AppError('Invalid startTime or endTime format', 400);
    }

    if (end.getTime() < start.getTime()) {
      throw new AppError('End time must be after or equal to start time', 400);
    }

    const stepMs = intervalSeconds * 1000;
    const leadMs = leadSeconds * 1000;
    const nowMs = Date.now();
    const slots = [];

    let cursorMs = start.getTime();
    let index = 1;

    while (cursorMs <= end.getTime()) {
      if (slots.length >= MAX_SLOTS_PER_JOB) {
        throw new AppError(
          `Schedule exceeds maximum limit of ${MAX_SLOTS_PER_JOB} requests per run. Increase the interval or shorten the duration.`,
          400
        );
      }

      const targetCandleTime = new Date(cursorMs);
      const scheduledRequestTime = new Date(cursorMs - leadMs);
      const isPast = scheduledRequestTime.getTime() < nowMs - PAST_GRACE_MS;

      slots.push({
        slotIndex: index,
        targetCandleTime,
        scheduledRequestTime,
        status: isPast ? 'SKIPPED' : 'PENDING',
        errorMessage: isPast ? 'Scheduled request time already passed' : '',
      });

      index += 1;
      cursorMs += stepMs;
    }

    const hasPending = slots.some((slot) => slot.status === 'PENDING');
    if (!hasPending) {
      throw new AppError(
        'All scheduled request times are already in the past. Please choose a later start time or end time.',
        400
      );
    }

    return slots;
  }

  /**
   * Compute aggregated report metrics for a job
   */
  computeSummary(job) {
    const slots = job.slots || [];
    let pendingCount = 0;
    let runningCount = 0;
    let successCount = 0;
    let failedCount = 0;
    let skippedCount = 0;
    let buyCount = 0;
    let sellCount = 0;
    let strengthSum = 0;
    let strengthCount = 0;
    const analyzerBreakdown = {};
    let nextScheduledSlot = null;

    for (const slot of slots) {
      if (slot.status === 'PENDING') {
        pendingCount += 1;
        if (!nextScheduledSlot) {
          nextScheduledSlot = {
            slotIndex: slot.slotIndex,
            targetCandleTime: slot.targetCandleTime,
            scheduledRequestTime: slot.scheduledRequestTime,
          };
        }
      } else if (slot.status === 'RUNNING') {
        runningCount += 1;
      } else if (slot.status === 'SUCCESS') {
        successCount += 1;
        if (isBuySignal(slot.signal)) buyCount += 1;
        else if (isSellSignal(slot.signal)) sellCount += 1;

        const numericStrength = parseFloat(String(slot.signalStrength || '').replace(/[^0-9.-]/g, ''));
        if (!Number.isNaN(numericStrength)) {
          strengthSum += numericStrength;
          strengthCount += 1;
        }

        const analyzerKey = (slot.currencyAnalyzer || 'unknown').trim() || 'unknown';
        analyzerBreakdown[analyzerKey] = (analyzerBreakdown[analyzerKey] || 0) + 1;
      } else if (slot.status === 'FAILED') {
        failedCount += 1;
      } else if (slot.status === 'SKIPPED') {
        skippedCount += 1;
      }
    }

    const totalDirectional = buyCount + sellCount;
    return {
      totalSlots: slots.length,
      pendingCount,
      runningCount,
      successCount,
      failedCount,
      skippedCount,
      buyCount,
      sellCount,
      buyPercentage: totalDirectional > 0 ? Number(((buyCount / totalDirectional) * 100).toFixed(1)) : 0,
      sellPercentage: totalDirectional > 0 ? Number(((sellCount / totalDirectional) * 100).toFixed(1)) : 0,
      averageStrength: strengthCount > 0 ? Number((strengthSum / strengthCount).toFixed(2)) : null,
      analyzerBreakdown,
      nextScheduledSlot,
    };
  }

  /**
   * Format job document with computed summary (optionally without full slots list)
   */
  formatJob(jobDoc, includeSlots = true) {
    const job = jobDoc.toObject ? jobDoc.toObject() : jobDoc;
    const summary = this.computeSummary(job);

    const formatted = {
      _id: job._id,
      userId: job.userId,
      currencyPair: job.currencyPair,
      timeframe: job.timeframe,
      startTime: job.startTime,
      endTime: job.endTime,
      intervalSeconds: job.intervalSeconds,
      leadSeconds: job.leadSeconds,
      status: job.status,
      stoppedAt: job.stoppedAt,
      completedAt: job.completedAt,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      summary,
    };

    if (includeSlots) {
      formatted.slots = job.slots || [];
    }

    return formatted;
  }

  /**
   * Schedule the next PENDING slot for a job
   */
  async scheduleNextSlot(jobOrId) {
    const job =
      typeof jobOrId === 'string' || !jobOrId.slots
        ? await AutoSignalJob.findById(jobOrId)
        : jobOrId;

    if (!job) return;

    const jobId = String(job._id);
    this.clearTimer(jobId);

    if (['STOPPED', 'COMPLETED', 'FAILED'].includes(job.status)) {
      return;
    }

    const nextSlot = job.slots.find((slot) => slot.status === 'PENDING');
    if (!nextSlot) {
      job.status = 'COMPLETED';
      job.completedAt = new Date();
      await job.save();
      return;
    }

    const delayMs = nextSlot.scheduledRequestTime.getTime() - Date.now();

    if (delayMs > MAX_TIMEOUT_CHUNK_MS) {
      const timer = setTimeout(() => {
        this.scheduleNextSlot(jobId).catch((err) => {
          console.error(`[AutoSignalService] Re-check timer error for ${jobId}:`, err.message);
        });
      }, MAX_TIMEOUT_CHUNK_MS);
      this.timers.set(jobId, timer);
      return;
    }

    const safeDelay = Math.max(0, delayMs);
    const timer = setTimeout(() => {
      this.executeSlot(jobId, nextSlot.slotIndex).catch((err) => {
        console.error(`[AutoSignalService] Slot execution error for ${jobId}#${nextSlot.slotIndex}:`, err.message);
      });
    }, safeDelay);

    this.timers.set(jobId, timer);
  }

  /**
   * Execute a single scheduled slot via SignalService
   */
  async executeSlot(jobId, slotIndex) {
    const job = await AutoSignalJob.findById(jobId);
    if (!job || ['STOPPED', 'COMPLETED', 'FAILED'].includes(job.status)) {
      return;
    }

    const slot = job.slots.find((s) => s.slotIndex === slotIndex);
    if (!slot || slot.status !== 'PENDING') {
      await this.scheduleNextSlot(job);
      return;
    }

    slot.status = 'RUNNING';
    if (job.status === 'SCHEDULED') {
      job.status = 'RUNNING';
    }
    await job.save();

    let signalOutput = null;
    let errorMessage = '';

    try {
      signalOutput = await this.enqueueSignalCall(() =>
        signalService.generateSignal({
          currencyPair: job.currencyPair,
          time: job.timeframe,
        })
      );
    } catch (err) {
      errorMessage = err?.message || 'Signal generation failed';
    }

    const latestJob = await AutoSignalJob.findById(jobId);
    if (!latestJob) return;

    const targetSlot = latestJob.slots.find((s) => s.slotIndex === slotIndex);
    if (targetSlot) {
      targetSlot.executedAt = new Date();
      if (signalOutput) {
        targetSlot.status = 'SUCCESS';
        targetSlot.currencyPair = signalOutput.currencyPair || latestJob.currencyPair;
        targetSlot.expirationTime = signalOutput.expirationTime || latestJob.timeframe;
        targetSlot.signal = signalOutput.signal || '';
        targetSlot.signalStrength = signalOutput.signalStrength || '';
        targetSlot.currencyAnalyzer = signalOutput.currencyAnalyzer || '';
        targetSlot.errorMessage = '';
      } else {
        targetSlot.status = 'FAILED';
        targetSlot.errorMessage = errorMessage;
      }
    }

    if (latestJob.status !== 'STOPPED') {
      const hasRemaining = latestJob.slots.some((s) => s.status === 'PENDING');
      if (!hasRemaining) {
        latestJob.status = 'COMPLETED';
        latestJob.completedAt = new Date();
      }
    }

    await latestJob.save();

    if (latestJob.status === 'RUNNING' || latestJob.status === 'SCHEDULED') {
      await this.scheduleNextSlot(latestJob);
    }
  }

  /**
   * Create and schedule a new auto-signal job
   */
  async createJob(userId, payload) {
    const slots = this.buildSlots(payload);
    const firstPending = slots.find((s) => s.status === 'PENDING');
    const startsImmediately = firstPending && firstPending.scheduledRequestTime.getTime() <= Date.now() + 1000;

    const job = await AutoSignalJob.create({
      userId,
      currencyPair: payload.currencyPair,
      timeframe: payload.timeframe,
      startTime: new Date(payload.startTime),
      endTime: new Date(payload.endTime),
      intervalSeconds: payload.intervalSeconds,
      leadSeconds: payload.leadSeconds ?? 5,
      status: startsImmediately ? 'RUNNING' : 'SCHEDULED',
      slots,
    });

    await this.scheduleNextSlot(job);
    return this.formatJob(job, true);
  }

  /**
   * List auto-signal jobs for a user (summary view)
   */
  async listJobs(userId) {
    const jobs = await AutoSignalJob.find({ userId }).sort({ createdAt: -1 }).limit(50);
    return jobs.map((job) => this.formatJob(job, false));
  }

  /**
   * Get a single auto-signal job with complete slots/report
   */
  async getJobById(userId, jobId) {
    const job = await AutoSignalJob.findOne({ _id: jobId, userId });
    if (!job) {
      throw new AppError('Auto-signal job not found', 404);
    }
    return this.formatJob(job, true);
  }

  /**
   * Stop an active auto-signal job
   */
  async stopJob(userId, jobId) {
    const job = await AutoSignalJob.findOne({ _id: jobId, userId });
    if (!job) {
      throw new AppError('Auto-signal job not found', 404);
    }

    this.clearTimer(job._id);

    if (['COMPLETED', 'STOPPED'].includes(job.status)) {
      return this.formatJob(job, true);
    }

    for (const slot of job.slots) {
      if (slot.status === 'PENDING') {
        slot.status = 'SKIPPED';
        slot.errorMessage = 'Stopped by user';
      }
    }

    job.status = 'STOPPED';
    job.stoppedAt = new Date();
    await job.save();

    return this.formatJob(job, true);
  }

  /**
   * Delete an auto-signal job
   */
  async deleteJob(userId, jobId) {
    const job = await AutoSignalJob.findOne({ _id: jobId, userId });
    if (!job) {
      throw new AppError('Auto-signal job not found', 404);
    }

    this.clearTimer(job._id);
    await AutoSignalJob.deleteOne({ _id: job._id, userId });
    return { deleted: true, id: jobId };
  }

  /**
   * Build CSV report buffer for download
   */
  async exportJobCsv(userId, jobId) {
    const job = await AutoSignalJob.findOne({ _id: jobId, userId });
    if (!job) {
      throw new AppError('Auto-signal job not found', 404);
    }

    const headers = [
      'Slot #',
      'Target Candle Time (ISO)',
      'Scheduled Request Time (ISO)',
      'Executed At (ISO)',
      'Status',
      'Currency Pair',
      'Timeframe',
      'Signal',
      'Signal Strength',
      'Currency Analyzer',
      'Expiration Time',
      'Error',
    ];

    const rows = (job.slots || []).map((slot) =>
      [
        slot.slotIndex,
        slot.targetCandleTime ? new Date(slot.targetCandleTime).toISOString() : '',
        slot.scheduledRequestTime ? new Date(slot.scheduledRequestTime).toISOString() : '',
        slot.executedAt ? new Date(slot.executedAt).toISOString() : '',
        slot.status,
        slot.currencyPair || job.currencyPair,
        job.timeframe,
        slot.signal || '',
        slot.signalStrength || '',
        slot.currencyAnalyzer || '',
        slot.expirationTime || '',
        slot.errorMessage || '',
      ]
        .map(escapeCsv)
        .join(',')
    );

    const csvContent = [headers.join(','), ...rows].join('\r\n');
    const safePair = job.currencyPair.replace(/[^a-zA-Z0-9_-]+/g, '_');
    const filename = `auto_signal_report_${safePair}_${job._id}.csv`;

    return {
      filename,
      contentType: 'text/csv; charset=utf-8',
      buffer: Buffer.from(csvContent, 'utf-8'),
    };
  }

  /**
   * Recover active scheduled/running jobs after a server restart
   */
  async recoverJobs() {
    try {
      const activeJobs = await AutoSignalJob.find({
        status: { $in: ['SCHEDULED', 'RUNNING'] },
      });

      const nowMs = Date.now();
      for (const job of activeJobs) {
        let modified = false;
        for (const slot of job.slots) {
          if (slot.status === 'RUNNING') {
            slot.status = 'FAILED';
            slot.errorMessage = 'Interrupted by server restart';
            modified = true;
          } else if (
            slot.status === 'PENDING' &&
            slot.scheduledRequestTime.getTime() < nowMs - PAST_GRACE_MS
          ) {
            slot.status = 'SKIPPED';
            slot.errorMessage = 'Missed while server was offline';
            modified = true;
          }
        }

        const hasRemaining = job.slots.some((s) => s.status === 'PENDING');
        if (!hasRemaining) {
          job.status = 'COMPLETED';
          job.completedAt = new Date();
          modified = true;
        }

        if (modified) {
          await job.save();
        }

        if (['SCHEDULED', 'RUNNING'].includes(job.status)) {
          await this.scheduleNextSlot(job);
        }
      }

      if (activeJobs.length > 0) {
        console.log(`[AutoSignalService] Recovered ${activeJobs.length} scheduled auto-signal job(s).`);
      }
    } catch (err) {
      console.error('[AutoSignalService] Failed to recover active jobs:', err.message);
    }
  }

  /**
   * Build per-asset historical auto-signal analysis and real-market win ratios
   */
  async getAssetsAnalysis(userId, { startDate, endDate, pair, timeframe } = {}) {
    const query = { userId };
    if (pair && pair !== 'ALL') {
      query.currencyPair = pair;
    }
    if (timeframe && timeframe !== 'ALL') {
      query.timeframe = timeframe;
    }

    const startMs = startDate ? new Date(startDate).getTime() : null;
    const endMs = endDate ? new Date(endDate).getTime() : null;

    const allUserJobs = await AutoSignalJob.find({ userId })
      .select('currencyPair timeframe')
      .lean();
    const availablePairs = [...new Set(allUserJobs.map((j) => j.currencyPair).filter(Boolean))].sort();
    const availableTimeframes = [...new Set(allUserJobs.map((j) => j.timeframe).filter(Boolean))].sort();

    const jobs = await AutoSignalJob.find(query).sort({ createdAt: -1 }).lean();

    const assets = [];
    let overallSignals = 0;
    let overallCorrect = 0;
    let overallIncorrect = 0;
    let overallUnmarked = 0;

    for (const job of jobs) {
      const rawSignals = [];

      for (const slot of job.slots || []) {
        if (slot.status !== 'SUCCESS') continue;

        const refTime = new Date(slot.targetCandleTime || slot.executedAt || job.createdAt).getTime();
        if (startMs !== null && !Number.isNaN(startMs) && refTime < startMs) continue;
        if (endMs !== null && !Number.isNaN(endMs) && refTime > endMs) continue;

        rawSignals.push({
          jobId: String(job._id),
          slotIndex: slot.slotIndex,
          currencyPair: slot.currencyPair || job.currencyPair,
          timeframe: job.timeframe,
          targetCandleTime: slot.targetCandleTime,
          scheduledRequestTime: slot.scheduledRequestTime,
          executedAt: slot.executedAt,
          signal: slot.signal || '',
          signalStrength: slot.signalStrength || '',
          currencyAnalyzer: slot.currencyAnalyzer || '',
          expirationTime: slot.expirationTime || job.timeframe,
          marketOutcome: slot.marketOutcome || 'UNMARKED',
          markedAt: slot.markedAt || null,
          analysisLocked: Boolean(slot.analysisLocked),
        });
      }

      if (rawSignals.length === 0) continue;

      const currencyPair = job.currencyPair;
      const signals = rawSignals.sort(
        (a, b) => new Date(a.targetCandleTime).getTime() - new Date(b.targetCandleTime).getTime()
      );

      let correctCount = 0;
      let incorrectCount = 0;
      let unmarkedCount = 0;

      let buyTotal = 0;
      let buyCorrect = 0;
      let buyIncorrect = 0;
      let sellTotal = 0;
      let sellCorrect = 0;
      let sellIncorrect = 0;

      let allStrengthSum = 0;
      let allStrengthCount = 0;
      let correctStrengthSum = 0;
      let correctStrengthCount = 0;
      let incorrectStrengthSum = 0;
      let incorrectStrengthCount = 0;

      let bestWinStreak = 0;
      let runningWinStreak = 0;
      let currentStreakType = null;
      let currentStreakCount = 0;

      const timeframeSet = new Set();
      const analyzerMap = new Map();

      for (const sig of signals) {
        timeframeSet.add(sig.timeframe);
        const outcome = sig.marketOutcome || 'UNMARKED';
        const isBuy = isBuySignal(sig.signal);
        const isSell = isSellSignal(sig.signal);
        const strengthNum = parseFloat(String(sig.signalStrength || '').replace(/[^0-9.-]/g, ''));
        const hasStrength = !Number.isNaN(strengthNum);

        if (hasStrength) {
          allStrengthSum += strengthNum;
          allStrengthCount += 1;
        }

        if (isBuy) buyTotal += 1;
        else if (isSell) sellTotal += 1;

        const analyzerKey = (sig.currencyAnalyzer || 'unknown').trim().toLowerCase() || 'unknown';
        if (!analyzerMap.has(analyzerKey)) {
          analyzerMap.set(analyzerKey, { analyzer: analyzerKey, total: 0, correct: 0, incorrect: 0 });
        }
        const aEntry = analyzerMap.get(analyzerKey);
        aEntry.total += 1;

        if (outcome === 'CORRECT') {
          correctCount += 1;
          if (isBuy) buyCorrect += 1;
          else if (isSell) sellCorrect += 1;
          if (hasStrength) {
            correctStrengthSum += strengthNum;
            correctStrengthCount += 1;
          }
          aEntry.correct += 1;

          runningWinStreak += 1;
          if (runningWinStreak > bestWinStreak) bestWinStreak = runningWinStreak;
          currentStreakCount = currentStreakType === 'CORRECT' ? currentStreakCount + 1 : 1;
          currentStreakType = 'CORRECT';
        } else if (outcome === 'INCORRECT') {
          incorrectCount += 1;
          if (isBuy) buyIncorrect += 1;
          else if (isSell) sellIncorrect += 1;
          if (hasStrength) {
            incorrectStrengthSum += strengthNum;
            incorrectStrengthCount += 1;
          }
          aEntry.incorrect += 1;

          runningWinStreak = 0;
          currentStreakCount = currentStreakType === 'INCORRECT' ? currentStreakCount + 1 : 1;
          currentStreakType = 'INCORRECT';
        } else {
          unmarkedCount += 1;
        }
      }

      const markedCount = correctCount + incorrectCount;
      const buyMarked = buyCorrect + buyIncorrect;
      const sellMarked = sellCorrect + sellIncorrect;

      const analyzerStats = Array.from(analyzerMap.values()).map((item) => {
        const m = item.correct + item.incorrect;
        return {
          ...item,
          winRate: m > 0 ? Number(((item.correct / m) * 100).toFixed(1)) : null,
        };
      });

      overallSignals += signals.length;
      overallCorrect += correctCount;
      overallIncorrect += incorrectCount;
      overallUnmarked += unmarkedCount;

      assets.push({
        jobId: String(job._id),
        currencyPair,
        timeframe: job.timeframe,
        startTime: job.startTime,
        endTime: job.endTime,
        intervalSeconds: job.intervalSeconds,
        leadSeconds: job.leadSeconds,
        jobStatus: job.status,
        createdAt: job.createdAt,
        totalSignals: signals.length,
        correctCount,
        incorrectCount,
        unmarkedCount,
        markedCount,
        winRate: markedCount > 0 ? Number(((correctCount / markedCount) * 100).toFixed(1)) : null,
        isFullyAnalyzed: signals.length > 0 && unmarkedCount === 0,
        isLocked: signals.length > 0 && signals.every((s) => s.analysisLocked),
        buyTotal,
        buyCorrect,
        buyIncorrect,
        buyWinRate: buyMarked > 0 ? Number(((buyCorrect / buyMarked) * 100).toFixed(1)) : null,
        sellTotal,
        sellCorrect,
        sellIncorrect,
        sellWinRate: sellMarked > 0 ? Number(((sellCorrect / sellMarked) * 100).toFixed(1)) : null,
        avgStrengthAll: allStrengthCount > 0 ? Number((allStrengthSum / allStrengthCount).toFixed(2)) : null,
        avgStrengthCorrect:
          correctStrengthCount > 0 ? Number((correctStrengthSum / correctStrengthCount).toFixed(2)) : null,
        avgStrengthIncorrect:
          incorrectStrengthCount > 0 ? Number((incorrectStrengthSum / incorrectStrengthCount).toFixed(2)) : null,
        bestWinStreak,
        currentStreak: currentStreakType ? { type: currentStreakType, count: currentStreakCount } : null,
        timeframes: Array.from(timeframeSet),
        analyzerStats,
        signals,
      });
    }

    const overallMarked = overallCorrect + overallIncorrect;
    const uniquePairsCount = new Set(assets.map((a) => a.currencyPair)).size;

    return {
      availablePairs,
      availableTimeframes,
      overallSummary: {
        totalAssets: uniquePairsCount,
        totalSchedules: assets.length,
        totalSignals: overallSignals,
        correctCount: overallCorrect,
        incorrectCount: overallIncorrect,
        unmarkedCount: overallUnmarked,
        markedCount: overallMarked,
        overallWinRate:
          overallMarked > 0 ? Number(((overallCorrect / overallMarked) * 100).toFixed(1)) : null,
      },
      assets,
    };
  }

  /**
   * Manually mark a generated signal slot as CORRECT, INCORRECT, or UNMARKED
   */
  async updateSlotOutcome(userId, jobId, slotIndex, outcome) {
    const job = await AutoSignalJob.findOne({ _id: jobId, userId });
    if (!job) {
      throw new AppError('Auto-signal job not found', 404);
    }

    const slot = job.slots.find((s) => s.slotIndex === Number(slotIndex));
    if (!slot) {
      throw new AppError('Signal slot not found', 404);
    }

    if (slot.status !== 'SUCCESS') {
      throw new AppError('Only successfully generated signals can be marked', 400);
    }

    if (slot.analysisLocked) {
      throw new AppError('This asset analysis is locked. Unlock it first to make changes.', 400);
    }

    slot.marketOutcome = outcome;
    slot.markedAt = outcome === 'UNMARKED' ? null : new Date();
    await job.save();

    return {
      jobId: String(job._id),
      slotIndex: slot.slotIndex,
      marketOutcome: slot.marketOutcome,
      markedAt: slot.markedAt,
    };
  }

  /**
   * Lock or unlock analysis outcomes for an asset's generated signal slots
   */
  async toggleAssetLock(userId, { locked, slots }) {
    const groupedByJob = new Map();
    for (const item of slots) {
      if (!groupedByJob.has(item.jobId)) {
        groupedByJob.set(item.jobId, new Set());
      }
      groupedByJob.get(item.jobId).add(Number(item.slotIndex));
    }

    const jobsToSave = [];
    let updatedCount = 0;

    for (const [jobId, slotIndices] of groupedByJob.entries()) {
      const job = await AutoSignalJob.findOne({ _id: jobId, userId });
      if (!job) continue;

      for (const slot of job.slots) {
        if (!slotIndices.has(slot.slotIndex) || slot.status !== 'SUCCESS') continue;

        if (locked && (!slot.marketOutcome || slot.marketOutcome === 'UNMARKED')) {
          throw new AppError(
            'Mark all signals as Correct or Incorrect before locking this asset.',
            400
          );
        }

        slot.analysisLocked = Boolean(locked);
        slot.analysisLockedAt = locked ? new Date() : null;
        updatedCount += 1;
      }

      jobsToSave.push(job);
    }

    await Promise.all(jobsToSave.map((job) => job.save()));

    return {
      locked: Boolean(locked),
      updatedCount,
    };
  }
}

export default new AutoSignalService();
