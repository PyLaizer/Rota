import { NextFunction, Response, Router } from 'express';
import { z } from 'zod';
import { AppError } from '../lib/errors';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.middleware';
import {
  approveSetupFeePayment,
  completeSetupFeePayment,
  handleIncompletePayment,
} from '../services/payment.service';

const approveBodySchema = z.object({
  paymentId: z.string().min(1, 'paymentId is required'),
});

const completeBodySchema = z.object({
  paymentId: z.string().min(1, 'paymentId is required'),
  txid: z.string().regex(/^[0-9a-f]{64}$/i, 'Valid 64-character hex blockchain txid is required'),
});

const incompleteBodySchema = z.object({
  paymentId: z.string().min(1, 'paymentId is required'),
});

export const paymentRouter = Router();

paymentRouter.use(requireAuth);

paymentRouter.post(
  '/payments/setup-fee/approve',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Missing authentication context');
      const { paymentId } = approveBodySchema.parse(req.body);
      const result = await approveSetupFeePayment(req.auth.userId, req.auth.piUid, paymentId);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.post(
  '/payments/setup-fee/complete',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Missing authentication context');
      const { paymentId, txid } = completeBodySchema.parse(req.body);
      const result = await completeSetupFeePayment(
        req.auth.userId,
        req.auth.piUid,
        paymentId,
        txid
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.post(
  '/payments/incomplete',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Missing authentication context');
      const { paymentId } = incompleteBodySchema.parse(req.body);
      const result = await handleIncompletePayment(req.auth.userId, req.auth.piUid, paymentId);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);
