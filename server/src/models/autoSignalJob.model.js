import mongoose from 'mongoose';

const autoSignalSlotSchema = new mongoose.Schema(
  {
    slotIndex: {
      type: Number,
      required: true,
    },
    targetCandleTime: {
      type: Date,
      required: true,
    },
    scheduledRequestTime: {
      type: Date,
      required: true,
    },
    executedAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['PENDING', 'RUNNING', 'SUCCESS', 'FAILED', 'SKIPPED'],
      default: 'PENDING',
    },
    currencyPair: {
      type: String,
      default: '',
    },
    expirationTime: {
      type: String,
      default: '',
    },
    signal: {
      type: String,
      default: '',
    },
    signalStrength: {
      type: String,
      default: '',
    },
    currencyAnalyzer: {
      type: String,
      default: '',
    },
    errorMessage: {
      type: String,
      default: '',
    },
    marketOutcome: {
      type: String,
      enum: ['UNMARKED', 'CORRECT', 'INCORRECT'],
      default: 'UNMARKED',
    },
    markedAt: {
      type: Date,
      default: null,
    },
    analysisLocked: {
      type: Boolean,
      default: false,
    },
    analysisLockedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const autoSignalJobSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    currencyPair: {
      type: String,
      required: [true, 'Currency pair is required'],
      trim: true,
    },
    timeframe: {
      type: String,
      required: [true, 'Timeframe is required'],
      trim: true,
    },
    startTime: {
      type: Date,
      required: [true, 'Start time is required'],
    },
    endTime: {
      type: Date,
      required: [true, 'End time is required'],
    },
    intervalSeconds: {
      type: Number,
      required: [true, 'Interval in seconds is required'],
      min: [5, 'Interval must be at least 5 seconds'],
      max: [86400, 'Interval cannot exceed 24 hours'],
    },
    leadSeconds: {
      type: Number,
      required: true,
      default: 5,
      min: [0, 'Lead time cannot be negative'],
      max: [300, 'Lead time cannot exceed 300 seconds'],
    },
    status: {
      type: String,
      enum: ['SCHEDULED', 'RUNNING', 'COMPLETED', 'STOPPED', 'FAILED'],
      default: 'SCHEDULED',
      index: true,
    },
    stoppedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    slots: {
      type: [autoSignalSlotSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

autoSignalJobSchema.index({ userId: 1, createdAt: -1 });

const AutoSignalJob = mongoose.model('AutoSignalJob', autoSignalJobSchema);

export default AutoSignalJob;
