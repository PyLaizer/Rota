import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { AppError } from '../lib/errors';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.middleware';
import {
  authenticateDevUser,
  authenticateWithPi,
  getUserProfile,
} from '../services/auth.service';

const piAuthBodySchema = z.object({
  accessToken: z.string().min(10, 'Valid Pi accessToken is required'),
});

const devAuthBodySchema = z.object({
  username: z
    .string()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9_]+$/, 'Username must be alphanumeric or underscore'),
  walletAddress: z
    .string()
    .regex(/^G[A-Z2-7]{55}$/, 'Invalid Stellar/Pi public key')
    .optional(),
});

export const authRouter = Router();

authRouter.post('/auth/pi', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = piAuthBodySchema.parse(req.body);
    const result = await authenticateWithPi(body.accessToken);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/auth/dev', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (env.NODE_ENV === 'production' || !env.ALLOW_DEV_AUTH) {
      throw new AppError(403, 'DEV_AUTH_DISABLED', 'Development auth is disabled');
    }
    const body = devAuthBodySchema.parse(req.body);
    const result = await authenticateDevUser(body.username, body.walletAddress);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.get(
  '/me',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Missing authentication context');
      }
      const user = await getUserProfile(req.auth.userId);
      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  }
);
