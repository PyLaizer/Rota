import { User } from '@prisma/client';
import { AppError } from '../lib/errors';
import { signSessionToken } from '../lib/jwt';
import { prisma } from '../lib/prisma';
import { verifyPiAccessToken } from './piPlatform.service';

export interface PublicUserProfile {
  id: string;
  piUid: string;
  username: string;
  walletAddress: string | null;
  roundsPaidOnTime: number;
  roundsPaidLate: number;
  roundsDefaulted: number;
  defaultsSettled: number;
  circlesCompleted: number;
  reliabilityScore: number;
  trustTier: User['trustTier'];
  createdAt: Date;
}

function toPublicProfile(user: User): PublicUserProfile {
  return {
    id: user.id,
    piUid: user.piUid,
    username: user.username,
    walletAddress: user.walletAddress,
    roundsPaidOnTime: user.roundsPaidOnTime,
    roundsPaidLate: user.roundsPaidLate,
    roundsDefaulted: user.roundsDefaulted,
    defaultsSettled: user.defaultsSettled,
    circlesCompleted: user.circlesCompleted,
    reliabilityScore: user.reliabilityScore,
    trustTier: user.trustTier,
    createdAt: user.createdAt,
  };
}

export async function authenticateWithPi(accessToken: string): Promise<{
  token: string;
  user: PublicUserProfile;
}> {
  const verified = await verifyPiAccessToken(accessToken);

  const user = await prisma.user.upsert({
    where: { piUid: verified.piUid },
    create: {
      piUid: verified.piUid,
      username: verified.username,
      walletAddress: verified.walletAddress,
    },
    update: {
      username: verified.username,
      ...(verified.walletAddress ? { walletAddress: verified.walletAddress } : {}),
    },
  });

  const token = signSessionToken({
    sub: user.id,
    piUid: user.piUid,
    username: user.username,
  });

  return { token, user: toPublicProfile(user) };
}

export async function authenticateDevUser(
  username: string,
  walletAddress?: string
): Promise<{
  token: string;
  user: PublicUserProfile;
}> {
  const normalized = username.trim().toLowerCase();
  const devPiUid = `dev_${normalized}`;

  const user = await prisma.user.upsert({
    where: { piUid: devPiUid },
    create: {
      piUid: devPiUid,
      username: normalized,
      walletAddress: walletAddress ?? null,
    },
    update: {
      username: normalized,
      ...(walletAddress ? { walletAddress } : {}),
    },
  });

  const token = signSessionToken({
    sub: user.id,
    piUid: user.piUid,
    username: user.username,
  });

  return { token, user: toPublicProfile(user) };
}

export async function getUserProfile(userId: string): Promise<PublicUserProfile> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User profile not found');
  }
  return toPublicProfile(user);
}
