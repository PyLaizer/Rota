import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from './errors';

export interface SessionPayload {
  sub: string;
  piUid: string;
  username: string;
}

export function signSessionToken(payload: SessionPayload): string {
  const options: SignOptions = {
    algorithm: 'HS256',
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
    issuer: 'rota-server',
  };
  return jwt.sign(payload, env.JWT_SECRET, options);
}

export function verifySessionToken(token: string): SessionPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'rota-server',
    });

    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      typeof decoded.sub !== 'string' ||
      typeof (decoded as Record<string, unknown>).piUid !== 'string' ||
      typeof (decoded as Record<string, unknown>).username !== 'string'
    ) {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid session token payload');
    }

    return {
      sub: decoded.sub,
      piUid: (decoded as Record<string, unknown>).piUid as string,
      username: (decoded as Record<string, unknown>).username as string,
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(401, 'INVALID_TOKEN', 'Session token is invalid or expired');
  }
}
