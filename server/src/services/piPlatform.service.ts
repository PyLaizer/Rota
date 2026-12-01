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

export interface VerifiedPiUser {
  piUid: string;
  username: string;
  walletAddress: string | null;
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
