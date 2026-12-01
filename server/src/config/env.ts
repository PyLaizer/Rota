import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1).optional(),
  PI_API_KEY: z.string().min(1).optional(),
  PI_NETWORK: z.enum(['testnet', 'mainnet']).default('testnet'),
  PI_PLATFORM_API_URL: z.string().url().default('https://api.minepi.com/v2'),
  PI_HORIZON_URL: z.string().url().default('https://api.testnet.minepi.com'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
