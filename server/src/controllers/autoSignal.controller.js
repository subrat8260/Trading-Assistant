import autoSignalService from '../services/autoSignal.service.js';
import catchAsync from '../utils/catchAsync.js';

export const createJob = catchAsync(async (req, res) => {
  const job = await autoSignalService.createJob(req.user._id, req.body);

  res.status(201).json({
    status: 'success',
    message: 'Auto-signal schedule started successfully',
    data: { job },
  });
});

export const listJobs = catchAsync(async (req, res) => {
  const jobs = await autoSignalService.listJobs(req.user._id);

  res.status(200).json({
    status: 'success',
    results: jobs.length,
    data: { jobs },
  });
});

export const getJobById = catchAsync(async (req, res) => {
  const job = await autoSignalService.getJobById(req.user._id, req.params.id);

  res.status(200).json({
    status: 'success',
    data: { job },
  });
});

export const stopJob = catchAsync(async (req, res) => {
  const job = await autoSignalService.stopJob(req.user._id, req.params.id);

  res.status(200).json({
    status: 'success',
    message: 'Auto-signal schedule stopped',
    data: { job },
  });
});

export const deleteJob = catchAsync(async (req, res) => {
  const result = await autoSignalService.deleteJob(req.user._id, req.params.id);

  res.status(200).json({
    status: 'success',
    data: result,
  });
});

export const exportJobCsv = catchAsync(async (req, res) => {
  const file = await autoSignalService.exportJobCsv(req.user._id, req.params.id);

  res.setHeader('Content-Type', file.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
  res.send(file.buffer);
});

export const getAssetsAnalysis = catchAsync(async (req, res) => {
  const analysis = await autoSignalService.getAssetsAnalysis(req.user._id, req.query);

  res.status(200).json({
    status: 'success',
    data: analysis,
  });
});

export const updateSlotOutcome = catchAsync(async (req, res) => {
  const result = await autoSignalService.updateSlotOutcome(
    req.user._id,
    req.params.id,
    req.params.slotIndex,
    req.body.outcome
  );

  res.status(200).json({
    status: 'success',
    message: 'Signal market outcome updated',
    data: result,
  });
});

export const toggleAssetLock = catchAsync(async (req, res) => {
  const result = await autoSignalService.toggleAssetLock(req.user._id, req.body);

  res.status(200).json({
    status: 'success',
    message: result.locked ? 'Asset analysis locked' : 'Asset analysis unlocked',
    data: result,
  });
});
