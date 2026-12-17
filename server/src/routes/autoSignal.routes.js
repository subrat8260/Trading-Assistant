import { Router } from 'express';
import {
  createJob,
  listJobs,
  getJobById,
  stopJob,
  deleteJob,
  exportJobCsv,
  getAssetsAnalysis,
  updateSlotOutcome,
  toggleAssetLock,
} from '../controllers/autoSignal.controller.js';
import protect from '../middlewares/auth.middleware.js';
import validate from '../middlewares/validate.middleware.js';
import {
  createAutoSignalSchema,
  updateSlotOutcomeSchema,
  toggleAssetLockSchema,
} from '../utils/validators/autoSignal.validator.js';

const router = Router();

router.use(protect);

router.get('/assets-analysis', getAssetsAnalysis);
router.patch('/assets-analysis/lock', validate(toggleAssetLockSchema), toggleAssetLock);
router.route('/').get(listJobs).post(validate(createAutoSignalSchema), createJob);
router.route('/:id').get(getJobById).delete(deleteJob);
router.post('/:id/stop', stopJob);
router.get('/:id/export', exportJobCsv);
router.patch('/:id/slots/:slotIndex/outcome', validate(updateSlotOutcomeSchema), updateSlotOutcome);

export default router;
