import { z } from 'zod';
import { env } from '../config/env';
import { AppError } from '../lib/errors';

const STELLAR_PUBKEY_REGEX = /^G[A-Z2-7]{55}$/;

const piMeResponseSchema = z.object({
  uid: z.string().min(1),
  username: z.string().min(1),
  wallet_address: z.preprocess(
    (v) => (v === '' ? null : v),
    z
      .string()
      .regex(STELLAR_PUBKEY_REGEX, 'Invalid Pi wallet address format')
      .nullable()
      .optional()
  ),
});

const piPaymentSchema = z.object({
  identifier: z.string().min(1),
  user_uid: z.string().min(1),
  amount: z.number().positive(),
  memo: z.string(),
  metadata: z.record(z.unknown()).optional().default({}),
  status: z.object({
    developer_approved: z.boolean(),
    transaction_verified: z.boolean(),
    developer_completed: z.boolean(),
    cancelled: z.boolean(),
    user_cancelled: z.boolean(),
  }),
  transaction: z
    .object({
      txid: z.string().min(1),
      verified: z.boolean(),
    })
    .nullable()
    .optional(),
});

export interface VerifiedPiUser {
  piUid: string;
  username: string;
  walletAddress: string | null;
}

export type PiPaymentDTO = z.infer<typeof piPaymentSchema>;

function requirePiApiKey(): string {
  if (!env.PI_API_KEY) {
    throw new AppError(
      503,
      'PI_API_KEY_MISSING',
      'Pi Server API key is not configured on the backend'
    );
  }
  return env.PI_API_KEY;
}

async function piServerFetch(path: string, init: RequestInit): Promise<unknown> {
  const apiKey = requirePiApiKey();
  const url = `${env.PI_PLATFORM_API_URL.replace(/\/$/, '')}${path}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Key ${apiKey}`,
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    console.error(`[piPlatform] Network error calling ${path}:`, err);
    throw new AppError(502, 'PI_API_UNREACHABLE', 'Unable to reach Pi Platform API');
  }

  if (response.status === 401 || response.status === 403) {
    throw new AppError(502, 'PI_SERVER_AUTH_FAILED', 'Pi Platform rejected server API key');
  }

  if (response.status === 404) {
    throw new AppError(404, 'PI_PAYMENT_NOT_FOUND', 'Pi payment not found on Pi Platform');
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    console.error(`[piPlatform] ${path} returned ${response.status}:`, errText);
    throw new AppError(502, 'PI_API_ERROR', `Pi Platform API returned ${response.status}`);
  }

  try {
    return await response.json();
  } catch {
    throw new AppError(502, 'PI_API_INVALID_JSON', 'Pi Platform API returned invalid JSON');
  }
}

/**
 * Verifies a Pioneer's accessToken directly with Pi's Platform API (/v2/me).
 * Never trust client-supplied uid/username without this server-side check.
 */
export async function verifyPiAccessToken(accessToken: string): Promise<VerifiedPiUser> {
  const url = `${env.PI_PLATFORM_API_URL.replace(/\/$/, '')}/me`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });
  } catch (err) {
    console.error('[piPlatform] Failed to reach Pi Platform API:', err);
    throw new AppError(502, 'PI_API_UNREACHABLE', 'Unable to reach Pi Platform API');
  }

  if (response.status === 401 || response.status === 403) {
    throw new AppError(401, 'PI_AUTH_FAILED', 'Pi access token is invalid or missing scopes');
  }

  if (!response.ok) {
    throw new AppError(502, 'PI_API_ERROR', `Pi Platform API returned ${response.status}`);
  }

  let rawBody: unknown;
  try {
    rawBody = await response.json();
  } catch {
    throw new AppError(502, 'PI_API_INVALID_JSON', 'Pi Platform API returned invalid JSON');
  }

  const parsed = piMeResponseSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new AppError(
      502,
      'PI_API_INVALID_PAYLOAD',
      'Unexpected user payload returned from Pi Platform API'
    );
  }

  return {
    piUid: parsed.data.uid,
    username: parsed.data.username,
    walletAddress: parsed.data.wallet_address ?? null,
  };
}

export async function getPiPayment(paymentId: string): Promise<PiPaymentDTO> {
  const raw = await piServerFetch(`/payments/${encodeURIComponent(paymentId)}`, {
    method: 'GET',
  });
  const parsed = piPaymentSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      502,
      'PI_PAYMENT_INVALID_PAYLOAD',
      'Unexpected payment payload returned from Pi Platform API'
    );
  }
  return parsed.data;
}

export async function approvePiPayment(paymentId: string): Promise<PiPaymentDTO> {
  const raw = await piServerFetch(`/payments/${encodeURIComponent(paymentId)}/approve`, {
    method: 'POST',
  });
  const parsed = piPaymentSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      502,
      'PI_PAYMENT_INVALID_PAYLOAD',
      'Unexpected approve response from Pi Platform API'
    );
  }
  return parsed.data;
}

export async function completePiPayment(paymentId: string, txid: string): Promise<PiPaymentDTO> {
  const raw = await piServerFetch(`/payments/${encodeURIComponent(paymentId)}/complete`, {
    method: 'POST',
    body: JSON.stringify({ txid }),
  });
  const parsed = piPaymentSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      502,
      'PI_PAYMENT_INVALID_PAYLOAD',
      'Unexpected complete response from Pi Platform API'
    );
  }
  return parsed.data;
}
