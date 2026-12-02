import 'dotenv/config';
import { z } from 'zod';

const envSchema = z
  .object({
    PORT: z.coerce.number().int().positive().default(4000),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
    DATABASE_URL: z.string().min(1).optional(),
    JWT_SECRET: z.string().min(32).optional(),
    JWT_EXPIRES_IN: z.string().default('7d'),
    ALLOW_DEV_AUTH: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    PI_API_KEY: z.string().min(1).optional(),
    PI_NETWORK: z.enum(['testnet', 'mainnet']).default('testnet'),
    PI_PLATFORM_API_URL: z.string().url().default('https://api.minepi.com/v2'),
    PI_HORIZON_URL: z.string().url().optional(),
    CIRCLE_SETUP_FEE_PI: z
      .string()
      .regex(/^\d+(\.\d{1,7})?$/, 'CIRCLE_SETUP_FEE_PI must be a valid Pi decimal')
      .refine((v) => Number(v) > 0, 'CIRCLE_SETUP_FEE_PI must be greater than 0')
      .default('1'),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (!data.JWT_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message: 'JWT_SECRET (min 32 chars) is required in production',
        });
      }
      if (!data.DATABASE_URL) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['DATABASE_URL'],
          message: 'DATABASE_URL is required in production',
        });
      }
      if (!data.PI_API_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['PI_API_KEY'],
          message: 'PI_API_KEY is required in production',
        });
      }
      if (data.ALLOW_DEV_AUTH) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ALLOW_DEV_AUTH'],
          message: 'ALLOW_DEV_AUTH must be false in production',
        });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const DEV_FALLBACK_JWT_SECRET = 'rota-dev-only-jwt-secret-do-not-use-in-production-32ch';

const defaultHorizonUrl =
  parsed.data.PI_NETWORK === 'mainnet'
    ? 'https://api.mainnet.minepi.com'
    : 'https://api.testnet.minepi.com';

export const env = {
  ...parsed.data,
  JWT_SECRET: parsed.data.JWT_SECRET ?? DEV_FALLBACK_JWT_SECRET,
  PI_HORIZON_URL: parsed.data.PI_HORIZON_URL ?? defaultHorizonUrl,
};
