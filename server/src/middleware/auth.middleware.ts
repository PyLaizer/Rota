import { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/errors';
import { verifySessionToken } from '../lib/jwt';

export interface AuthContext {
  userId: string;
  piUid: string;
  username: string;
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthContext;
}

export function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next(new AppError(401, 'MISSING_TOKEN', 'Authorization Bearer token is required'));
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    return next(new AppError(401, 'MISSING_TOKEN', 'Authorization Bearer token is empty'));
  }

  try {
    const payload = verifySessionToken(token);
    req.auth = {
      userId: payload.sub,
      piUid: payload.piUid,
      username: payload.username,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}
