import { Prisma } from '@prisma/client';
import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { ZodError } from 'zod';
import { env } from './config/env';
import { AppError } from './lib/errors';
import { authRouter } from './routes/auth.routes';
import { circleRouter } from './routes/circle.routes';
import { paymentRouter } from './routes/payment.routes';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'rota-server',
      network: env.PI_NETWORK,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', authRouter);
  app.use('/api', paymentRouter);
  app.use('/api', circleRouter);

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: err.message,
        code: err.code,
      });
      return;
    }

    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({
        error: 'Malformed JSON request body',
        code: 'INVALID_JSON',
      });
      return;
    }

    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      res.status(409).json({
        error: 'A record with the provided unique value already exists',
        code: 'CONFLICT',
      });
      return;
    }

    if (err instanceof ZodError) {
      res.status(400).json({
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: err.flatten().fieldErrors,
      });
      return;
    }

    console.error('[server error]', err);
    res.status(500).json({ error: 'Internal Server Error', code: 'INTERNAL_ERROR' });
  });

  return app;
}
