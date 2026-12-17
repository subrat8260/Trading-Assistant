import { z } from 'zod';

export const createAutoSignalSchema = z.object({
  currencyPair: z.string().trim().min(1, 'Currency pair is required'),
  timeframe: z.string().trim().min(1, 'Timeframe is required'),
  startTime: z.string().min(1, 'Start time is required'),
  endTime: z.string().min(1, 'End time is required'),
  intervalSeconds: z.coerce
    .number()
    .int('Interval must be an integer')
    .min(5, 'Interval must be at least 5 seconds')
    .max(86400, 'Interval cannot exceed 86400 seconds'),
  leadSeconds: z.coerce
    .number()
    .int('Lead time must be an integer')
    .min(0, 'Lead time cannot be negative')
    .max(300, 'Lead time cannot exceed 300 seconds')
    .optional()
    .default(5),
});

export const updateSlotOutcomeSchema = z.object({
  outcome: z.enum(['UNMARKED', 'CORRECT', 'INCORRECT']),
});

export const toggleAssetLockSchema = z.object({
  locked: z.boolean(),
  slots: z
    .array(
      z.object({
        jobId: z.string().min(1),
        slotIndex: z.coerce.number().int().min(1),
      })
    )
    .min(1, 'At least one signal slot is required'),
});
