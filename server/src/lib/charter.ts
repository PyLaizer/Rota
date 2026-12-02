import crypto from 'crypto';
import { CircleFrequency } from '@prisma/client';

const SAFE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export interface CharterFields {
  name: string;
  contributionAmount: string;
  frequency: CircleFrequency;
  maxMembers: number;
  gracePeriodHours: number;
  minReliabilityScore: number;
  charterVersion: number;
}

/**
 * Computes a deterministic SHA-256 hash over the immutable circle charter terms.
 * Used to prove cryptographically which exact terms each member accepted.
 */
export function computeCharterHash(fields: CharterFields): string {
  const canonical = JSON.stringify({
    name: fields.name.trim(),
    contributionAmount: fields.contributionAmount,
    frequency: fields.frequency,
    maxMembers: fields.maxMembers,
    gracePeriodHours: fields.gracePeriodHours,
    minReliabilityScore: fields.minReliabilityScore,
    charterVersion: fields.charterVersion,
  });

  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

function randomCode(length: number): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += SAFE_ALPHABET[bytes[i] % SAFE_ALPHABET.length];
  }
  return out;
}

/** Generates a 10-char URL-safe invite code for PiNet links. */
export function generateInviteCode(): string {
  return randomCode(10);
}

/** Generates a short unique memo hint (e.g. ROTA-7K3M9P2X), <= 28 bytes for Stellar text memos. */
export function generateMemoCode(): string {
  return `ROTA-${randomCode(8)}`;
}

/**
 * Advances a UTC timestamp by `steps` intervals of `frequency`.
 * For MONTHLY, preserves day-of-month safely (clamping to month's last day).
 */
export function addCadence(baseDate: Date, frequency: CircleFrequency, steps: number): Date {
  const result = new Date(baseDate.getTime());
  if (frequency === 'WEEKLY') {
    result.setUTCDate(result.getUTCDate() + 7 * steps);
    return result;
  }
  if (frequency === 'BIWEEKLY') {
    result.setUTCDate(result.getUTCDate() + 14 * steps);
    return result;
  }

  // MONTHLY with end-of-month clamping
  const targetMonth = result.getUTCMonth() + steps;
  const origDay = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(targetMonth);
  const lastDayOfTargetMonth = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
  ).getUTCDate();
  result.setUTCDate(Math.min(origDay, lastDayOfTargetMonth));
  return result;
}
