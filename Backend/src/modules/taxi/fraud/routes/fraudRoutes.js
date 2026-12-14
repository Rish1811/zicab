import { Router } from 'express';
import { asyncHandler } from '../../../../utils/asyncHandler.js';
import { authenticate } from '../../middlewares/authMiddleware.js';
import { enforceAdminReadOnly } from '../../middlewares/adminReadOnlyMiddleware.js';
import { Admin } from '../../admin/models/Admin.js';
import { listSuspiciousRides, reviewSuspiciousRide } from '../services/rideFraudService.js';

const ok = (res, data, message) => res.status(200).json({ success: true, data, message });

/// Admin > Driver Management > Suspicious Rides.
export const fraudRouter = Router();

const admin = [authenticate(['admin']), enforceAdminReadOnly()];
fraudRouter.get('/admin/suspicious-rides', admin, asyncHandler(async (req, res) =>
  ok(res, await listSuspiciousRides(req.query))));
// Every decision is logged with the admin who made it.
fraudRouter.post('/admin/suspicious-rides/:id/review', admin, asyncHandler(async (req, res) => {
  const reviewer = await Admin.findById(req.auth?.sub).select('name email').lean().catch(() => null);
  ok(res, await reviewSuspiciousRide(req.params.id, req.body || {}, {
    id: req.auth?.sub,
    name: reviewer?.name || reviewer?.email || '',
  }), req.body?.decision === 'cleared' ? 'Ride cleared' : 'Marked as fake');
}));
