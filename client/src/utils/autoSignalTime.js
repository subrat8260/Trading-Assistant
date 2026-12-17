export const parseTimeframeToMs = (tf) => {
  const parts = String(tf || '01:00')
    .split(':')
    .map((n) => Number(n) || 0);
  if (parts.length === 3) {
    return Math.max(5, parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000;
  }
  return Math.max(5, (parts[0] || 0) * 60 + (parts[1] || 0)) * 1000;
};

export const computeNextAutoSlot = (startTimeStr, timeframe, leadSeconds, nowMs = Date.now()) => {
  const [sh, sm] = String(startTimeStr || '00:00').split(':').map(Number);
  const start = new Date(nowMs);
  start.setHours(Number.isNaN(sh) ? 0 : sh, Number.isNaN(sm) ? 0 : sm, 0, 0);

  if (start.getTime() < nowMs - 5 * 60 * 1000) {
    start.setDate(start.getDate() + 1);
  }

  const intervalMs = parseTimeframeToMs(timeframe);
  const leadMs = Math.max(0, leadSeconds) * 1000;
  let targetMs = start.getTime();

  while (targetMs - leadMs <= nowMs - 1000) {
    targetMs += intervalMs;
  }

  return {
    intervalMs,
    leadSeconds,
    nextTargetMs: targetMs,
    nextFireMs: targetMs - leadMs,
  };
};
