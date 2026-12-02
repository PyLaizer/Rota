import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { AppError } from '../lib/errors';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.middleware';
import {
  activateCircle,
  createCircle,
  createVouch,
  getCircleByInviteCode,
  getCircleDetail,
  joinCircle,
  listUserCircles,
} from '../services/circle.service';

const uuidParamSchema = z.string().uuid('Invalid circle ID');

const createCircleSchema = z.object({
  name: z.string().trim().min(3).max(80),
  description: z.string().trim().max(300).optional(),
  contributionAmount: z
    .string()
    .regex(/^\d{1,9}(\.\d{1,7})?$/, 'Contribution amount must be a valid Pi decimal (max 1,000,000,000)')
    .refine(
      (v) => Number(v) > 0 && Number(v) <= 1_000_000_000,
      'Contribution amount must be between 0 and 1,000,000,000 Pi'
    ),
  frequency: z.enum(['WEEKLY', 'BIWEEKLY', 'MONTHLY']),
  maxMembers: z.number().int().min(3).max(20),
  gracePeriodHours: z.number().int().min(6).max(168).default(48),
  minReliabilityScore: z.number().int().min(0).max(100).default(0),
  organizerPayoutPosition: z.number().int().min(1).max(20).default(1),
});

const joinCircleSchema = z.object({
  payoutPosition: z.number().int().min(1).max(20),
  charterHash: z.string().regex(/^[0-9a-f]{64}$/i, 'Valid SHA-256 charterHash is required'),
});

const vouchSchema = z.object({
  voucheeUsername: z.string().trim().min(1).max(64),
});

const activateSchema = z.object({
  startDate: z
    .string()
    .datetime()
    .transform((v) => new Date(v))
    .optional(),
});

export const circleRouter = Router();

// Public invite preview so Pioneers opening a PiNet invite link can inspect charter before signing
circleRouter.get(
  '/circles/invite/:inviteCode',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const inviteCode = z.string().min(4).max(20).parse(req.params.inviteCode);
      const preview = await getCircleByInviteCode(inviteCode);
      res.status(200).json({ circle: preview });
    } catch (err) {
      next(err);
    }
  }
);

circleRouter.get(
  '/circles',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Missing authentication context');
      const circles = await listUserCircles(req.auth.userId);
      res.status(200).json({ circles });
    } catch (err) {
      next(err);
    }
  }
);

circleRouter.post(
  '/circles',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Missing authentication context');
      const input = createCircleSchema.parse(req.body);
      const result = await createCircle(req.auth.userId, input);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

circleRouter.get(
  '/circles/:id',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Missing authentication context');
      const circleId = uuidParamSchema.parse(req.params.id);
      const result = await getCircleDetail(req.auth.userId, circleId);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

circleRouter.post(
  '/circles/:id/join',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Missing authentication context');
      const circleId = uuidParamSchema.parse(req.params.id);
      const input = joinCircleSchema.parse(req.body);
      const membership = await joinCircle(req.auth.userId, circleId, input);
      res.status(201).json({ membership });
    } catch (err) {
      next(err);
    }
  }
);

circleRouter.post(
  '/circles/:id/vouch',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Missing authentication context');
      const circleId = uuidParamSchema.parse(req.params.id);
      const { voucheeUsername } = vouchSchema.parse(req.body);
      const vouch = await createVouch(req.auth.userId, circleId, voucheeUsername);
      res.status(201).json({ vouch });
    } catch (err) {
      next(err);
    }
  }
);

circleRouter.post(
  '/circles/:id/activate',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'Missing authentication context');
      const circleId = uuidParamSchema.parse(req.params.id);
      const { startDate } = activateSchema.parse(req.body ?? {});
      const result = await activateCircle(req.auth.userId, circleId, startDate);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);
