import { CircleFrequency, Prisma } from '@prisma/client';
import { env } from '../config/env';
import {
  addCadence,
  computeCharterHash,
  generateInviteCode,
  generateMemoCode,
} from '../lib/charter';
import { AppError } from '../lib/errors';
import { prisma } from '../lib/prisma';

const PUBLIC_USER_SELECT = {
  id: true,
  username: true,
  walletAddress: true,
  reliabilityScore: true,
  trustTier: true,
  roundsPaidOnTime: true,
  roundsPaidLate: true,
  roundsDefaulted: true,
  defaultsSettled: true,
  circlesCompleted: true,
} satisfies Prisma.UserSelect;

// Used on unauthenticated invite previews — omits walletAddress for privacy / data minimization
const INVITE_PREVIEW_USER_SELECT = {
  id: true,
  username: true,
  reliabilityScore: true,
  trustTier: true,
  roundsPaidOnTime: true,
  roundsPaidLate: true,
  roundsDefaulted: true,
  defaultsSettled: true,
  circlesCompleted: true,
} satisfies Prisma.UserSelect;

export interface CreateCircleInput {
  name: string;
  description?: string;
  contributionAmount: string;
  frequency: CircleFrequency;
  maxMembers: number;
  gracePeriodHours: number;
  minReliabilityScore: number;
  organizerPayoutPosition: number;
}

export interface JoinCircleInput {
  payoutPosition: number;
  charterHash: string;
}

export async function createCircle(userId: string, input: CreateCircleInput) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }
  if (!user.walletAddress) {
    throw new AppError(
      400,
      'WALLET_REQUIRED',
      'A verified Pi wallet address is required to create a circle'
    );
  }

  if (input.organizerPayoutPosition < 1 || input.organizerPayoutPosition > input.maxMembers) {
    throw new AppError(
      400,
      'INVALID_PAYOUT_POSITION',
      `Payout position must be between 1 and ${input.maxMembers}`
    );
  }

  if (user.trustTier === 'FLAGGED') {
    const halfPoint = Math.floor(input.maxMembers / 2);
    if (input.organizerPayoutPosition <= halfPoint) {
      throw new AppError(
        403,
        'EARLY_SLOT_RESTRICTED',
        'Flagged accounts may only select payout positions in the second half of the circle'
      );
    }
  }

  const normalizedAmount = new Prisma.Decimal(input.contributionAmount).toFixed(7);
  const charterHash = computeCharterHash({
    name: input.name,
    contributionAmount: normalizedAmount,
    frequency: input.frequency,
    maxMembers: input.maxMembers,
    gracePeriodHours: input.gracePeriodHours,
    minReliabilityScore: input.minReliabilityScore,
    charterVersion: 1,
  });

  const inviteCode = generateInviteCode();
  const now = new Date();

  const circle = await prisma.$transaction(async (tx) => {
    const created = await tx.circle.create({
      data: {
        name: input.name.trim(),
        description: input.description?.trim() || null,
        inviteCode,
        creatorId: userId,
        contributionAmount: new Prisma.Decimal(normalizedAmount),
        frequency: input.frequency,
        maxMembers: input.maxMembers,
        gracePeriodHours: input.gracePeriodHours,
        minReliabilityScore: input.minReliabilityScore,
        charterVersion: 1,
        charterHash,
        status: 'PENDING_FEE',
      },
    });

    await tx.circleMembership.create({
      data: {
        circleId: created.id,
        userId,
        role: 'ORGANIZER',
        payoutPosition: input.organizerPayoutPosition,
        charterAcceptedAt: now,
        charterHashAccepted: charterHash,
        status: 'ACTIVE',
      },
    });

    return created;
  });

  return {
    circle,
    setupFeePi: env.CIRCLE_SETUP_FEE_PI,
  };
}

export async function listUserCircles(userId: string) {
  const memberships = await prisma.circleMembership.findMany({
    where: {
      userId,
      status: { not: 'REMOVED' },
    },
    include: {
      circle: {
        include: {
          _count: {
            select: {
              memberships: { where: { status: 'ACTIVE' } },
            },
          },
          rounds: {
            where: { status: { in: ['OPEN', 'GRACE_PERIOD'] } },
            orderBy: { roundNumber: 'asc' },
            take: 1,
            include: {
              recipient: { select: { id: true, username: true } },
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return memberships.map((m) => ({
    id: m.circle.id,
    name: m.circle.name,
    description: m.circle.description,
    inviteCode: m.circle.inviteCode,
    contributionAmount: m.circle.contributionAmount.toString(),
    frequency: m.circle.frequency,
    maxMembers: m.circle.maxMembers,
    activeMemberCount: m.circle._count.memberships,
    status: m.circle.status,
    myRole: m.role,
    myPayoutPosition: m.payoutPosition,
    currentRound: m.circle.rounds[0] ?? null,
    createdAt: m.circle.createdAt,
  }));
}

export async function getCircleDetail(userId: string, circleId: string) {
  const membership = await prisma.circleMembership.findUnique({
    where: { circleId_userId: { circleId, userId } },
  });

  if (!membership || membership.status === 'REMOVED') {
    throw new AppError(403, 'NOT_A_MEMBER', 'You do not have access to this circle');
  }

  const circle = await prisma.circle.findUnique({
    where: { id: circleId },
    include: {
      creator: { select: PUBLIC_USER_SELECT },
      memberships: {
        where: { status: { not: 'REMOVED' } },
        orderBy: { payoutPosition: 'asc' },
        include: { user: { select: PUBLIC_USER_SELECT } },
      },
      vouches: {
        include: {
          voucher: { select: { id: true, username: true, trustTier: true } },
          vouchee: { select: { id: true, username: true, trustTier: true } },
        },
      },
      rounds: {
        orderBy: { roundNumber: 'asc' },
        include: {
          recipient: { select: PUBLIC_USER_SELECT },
          contributions: {
            include: {
              payer: { select: { id: true, username: true, trustTier: true } },
            },
          },
        },
      },
    },
  });

  if (!circle) {
    throw new AppError(404, 'CIRCLE_NOT_FOUND', 'Circle not found');
  }

  return {
    circle,
    setupFeePi: env.CIRCLE_SETUP_FEE_PI,
  };
}

export async function getCircleByInviteCode(inviteCode: string) {
  const circle = await prisma.circle.findUnique({
    where: { inviteCode: inviteCode.trim().toUpperCase() },
    include: {
      creator: { select: INVITE_PREVIEW_USER_SELECT },
      memberships: {
        where: { status: 'ACTIVE' },
        orderBy: { payoutPosition: 'asc' },
        include: { user: { select: INVITE_PREVIEW_USER_SELECT } },
      },
    },
  });

  if (!circle) {
    throw new AppError(404, 'INVITE_NOT_FOUND', 'Invite link is invalid or expired');
  }

  const takenPositions = new Set(
    circle.memberships.map((m) => m.payoutPosition).filter((p): p is number => p !== null)
  );
  const openPositions: number[] = [];
  for (let pos = 1; pos <= circle.maxMembers; pos++) {
    if (!takenPositions.has(pos)) {
      openPositions.push(pos);
    }
  }

  return {
    id: circle.id,
    name: circle.name,
    description: circle.description,
    inviteCode: circle.inviteCode,
    status: circle.status,
    contributionAmount: circle.contributionAmount.toString(),
    frequency: circle.frequency,
    maxMembers: circle.maxMembers,
    gracePeriodHours: circle.gracePeriodHours,
    minReliabilityScore: circle.minReliabilityScore,
    charterVersion: circle.charterVersion,
    charterHash: circle.charterHash,
    creator: circle.creator,
    members: circle.memberships.map((m) => ({
      role: m.role,
      payoutPosition: m.payoutPosition,
      charterAcceptedAt: m.charterAcceptedAt,
      user: m.user,
    })),
    openPositions,
  };
}

export async function joinCircle(userId: string, circleId: string, input: JoinCircleInput) {
  return prisma.$transaction(async (tx) => {
    // Lock the circle row to serialize concurrent joins and activation
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM circles WHERE id = ${circleId}::uuid FOR UPDATE
    `;
    if (locked.length === 0) {
      throw new AppError(404, 'CIRCLE_NOT_FOUND', 'Circle not found');
    }

    const [user, circle] = await Promise.all([
      tx.user.findUnique({ where: { id: userId } }),
      tx.circle.findUnique({
        where: { id: circleId },
        include: {
          memberships: { where: { status: 'ACTIVE' } },
        },
      }),
    ]);

    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    if (!user.walletAddress) {
      throw new AppError(
        400,
        'WALLET_REQUIRED',
        'A verified Pi wallet address is required to join a circle'
      );
    }
    if (!circle) {
      throw new AppError(404, 'CIRCLE_NOT_FOUND', 'Circle not found');
    }
    if (circle.status !== 'RECRUITING') {
      throw new AppError(
        409,
        'CIRCLE_NOT_RECRUITING',
        'This circle is not currently accepting members'
      );
    }
    if (!circle.charterHash || input.charterHash !== circle.charterHash) {
      throw new AppError(
        409,
        'CHARTER_MISMATCH',
        'Charter hash mismatch — please review the latest circle charter before accepting'
      );
    }
    if (circle.memberships.some((m) => m.userId === userId)) {
      throw new AppError(409, 'ALREADY_MEMBER', 'You are already a member of this circle');
    }
    if (circle.memberships.length >= circle.maxMembers) {
      throw new AppError(409, 'CIRCLE_FULL', 'This circle has reached its maximum member count');
    }
    if (input.payoutPosition < 1 || input.payoutPosition > circle.maxMembers) {
      throw new AppError(
        400,
        'INVALID_PAYOUT_POSITION',
        `Payout position must be between 1 and ${circle.maxMembers}`
      );
    }
    if (circle.memberships.some((m) => m.payoutPosition === input.payoutPosition)) {
      throw new AppError(
        409,
        'SLOT_TAKEN',
        `Payout position #${input.payoutPosition} is already taken`
      );
    }

    // ADR-012 Trust & Early-Slot Protection
    const halfPoint = Math.floor(circle.maxMembers / 2);
    const existingVouch = await tx.vouch.findUnique({
      where: { circleId_voucheeId: { circleId, voucheeId: userId } },
    });
    const hasActiveVouch = existingVouch?.status === 'ACTIVE';

    if (user.trustTier === 'FLAGGED' && input.payoutPosition <= halfPoint) {
      throw new AppError(
        403,
        'EARLY_SLOT_RESTRICTED',
        `Flagged accounts can only select payout positions after #${halfPoint}`
      );
    }

    if (circle.minReliabilityScore > 0) {
      const meetsScore =
        user.trustTier !== 'NEW' &&
        user.trustTier !== 'FLAGGED' &&
        user.reliabilityScore >= circle.minReliabilityScore;

      if (!meetsScore && !hasActiveVouch) {
        throw new AppError(
          403,
          'VOUCH_REQUIRED',
          `This circle requires a Reliability Score of at least ${circle.minReliabilityScore} (or a vouch from an existing member)`
        );
      }

      if (!meetsScore && hasActiveVouch && input.payoutPosition <= halfPoint) {
        throw new AppError(
          403,
          'EARLY_SLOT_RESTRICTED',
          `Vouched newcomers in trust-gated circles must select payout positions after #${halfPoint}`
        );
      }
    }

    try {
      return await tx.circleMembership.create({
        data: {
          circleId,
          userId,
          role: 'MEMBER',
          payoutPosition: input.payoutPosition,
          charterAcceptedAt: new Date(),
          charterHashAccepted: circle.charterHash,
          status: 'ACTIVE',
        },
        include: {
          user: { select: PUBLIC_USER_SELECT },
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new AppError(
          409,
          'SLOT_TAKEN',
          `Payout position #${input.payoutPosition} is already taken`
        );
      }
      throw err;
    }
  });
}

export async function createVouch(voucherId: string, circleId: string, voucheeUsername: string) {
  const cleanUsername = voucheeUsername.trim().replace(/^@/, '');

  const [circle, voucherMembership, vouchee] = await Promise.all([
    prisma.circle.findUnique({ where: { id: circleId } }),
    prisma.circleMembership.findUnique({
      where: { circleId_userId: { circleId, userId: voucherId } },
      include: { user: true },
    }),
    prisma.user.findUnique({ where: { username: cleanUsername } }),
  ]);

  if (!circle) {
    throw new AppError(404, 'CIRCLE_NOT_FOUND', 'Circle not found');
  }
  if (circle.status !== 'RECRUITING') {
    throw new AppError(409, 'CIRCLE_NOT_RECRUITING', 'Vouches can only be issued while recruiting');
  }
  if (!voucherMembership || voucherMembership.status !== 'ACTIVE') {
    throw new AppError(403, 'NOT_A_MEMBER', 'Only active circle members can vouch for newcomers');
  }
  if (voucherMembership.user.trustTier === 'FLAGGED') {
    throw new AppError(403, 'VOUCHER_FLAGGED', 'Flagged accounts cannot vouch for other members');
  }

  // Prevent vouch-chain bypass in trust-gated circles
  if (circle.minReliabilityScore > 0 && voucherMembership.role !== 'ORGANIZER') {
    const voucherQualifies =
      voucherMembership.user.trustTier !== 'NEW' &&
      voucherMembership.user.reliabilityScore >= circle.minReliabilityScore;
    if (!voucherQualifies) {
      throw new AppError(
        403,
        'VOUCHER_UNQUALIFIED',
        'Only the organizer or members who independently meet the circle reliability score can vouch'
      );
    }
  }

  if (!vouchee) {
    throw new AppError(
      404,
      'VOUCHEE_NOT_FOUND',
      `User @${cleanUsername} has not signed into Rota yet`
    );
  }
  if (vouchee.id === voucherId) {
    throw new AppError(400, 'SELF_VOUCH_FORBIDDEN', 'You cannot vouch for yourself');
  }

  const voucheeMembership = await prisma.circleMembership.findUnique({
    where: { circleId_userId: { circleId, userId: vouchee.id } },
  });
  if (voucheeMembership && voucheeMembership.status === 'ACTIVE') {
    throw new AppError(409, 'ALREADY_MEMBER', `@${cleanUsername} is already an active member`);
  }

  const vouch = await prisma.$transaction(async (tx) => {
    const created = await tx.vouch.create({
      data: {
        circleId,
        voucherId,
        voucheeId: vouchee.id,
        status: 'ACTIVE',
      },
      include: {
        voucher: { select: { id: true, username: true, trustTier: true } },
        vouchee: { select: { id: true, username: true, trustTier: true } },
      },
    });

    await tx.notification.create({
      data: {
        userId: vouchee.id,
        circleId,
        type: 'VOUCH_REQUEST',
        title: `Vouched for ${circle.name}`,
        body: `@${voucherMembership.user.username} vouched for you to join "${circle.name}". Their Reliability Score is tied to your on-time participation.`,
      },
    });

    return created;
  });

  return vouch;
}

export async function activateCircle(organizerId: string, circleId: string, startDate?: Date) {
  const now = new Date();
  const start = startDate ?? now;
  if (start.getTime() < now.getTime() - 5 * 60 * 1000) {
    throw new AppError(400, 'INVALID_START_DATE', 'Start date cannot be in the past');
  }

  return prisma.$transaction(async (tx) => {
    // Lock the circle row so concurrent joins or double activations serialize cleanly
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM circles WHERE id = ${circleId}::uuid FOR UPDATE
    `;
    if (locked.length === 0) {
      throw new AppError(404, 'CIRCLE_NOT_FOUND', 'Circle not found');
    }

    const circle = await tx.circle.findUnique({
      where: { id: circleId },
      include: {
        memberships: {
          where: { status: 'ACTIVE' },
          orderBy: { payoutPosition: 'asc' },
          include: { user: true },
        },
      },
    });

    if (!circle) {
      throw new AppError(404, 'CIRCLE_NOT_FOUND', 'Circle not found');
    }

    const organizer = circle.memberships.find(
      (m) => m.userId === organizerId && m.role === 'ORGANIZER'
    );
    if (!organizer) {
      throw new AppError(403, 'FORBIDDEN', 'Only the circle organizer can activate the circle');
    }

    if (circle.status !== 'RECRUITING') {
      throw new AppError(
        409,
        'INVALID_CIRCLE_STATE',
        `Circle cannot be activated from ${circle.status}`
      );
    }

    if (circle.memberships.length !== circle.maxMembers) {
      throw new AppError(
        409,
        'CIRCLE_INCOMPLETE',
        `All ${circle.maxMembers} slots must be filled before activation (currently ${circle.memberships.length})`
      );
    }

    for (let i = 0; i < circle.memberships.length; i++) {
      const member = circle.memberships[i];
      if (member.payoutPosition !== i + 1) {
        throw new AppError(
          409,
          'INVALID_SLOTS',
          'All payout positions 1..N must be assigned contiguously'
        );
      }
      if (!member.charterAcceptedAt || member.charterHashAccepted !== circle.charterHash) {
        throw new AppError(
          409,
          'CHARTER_UNSIGNED',
          `Member @${member.user.username} has not signed the current charter`
        );
      }
      if (!member.user.walletAddress) {
        throw new AppError(
          409,
          'MISSING_WALLET',
          `Member @${member.user.username} does not have a verified Pi wallet address`
        );
      }
    }

    const expectedPot = circle.contributionAmount.mul(circle.maxMembers - 1);

    const transitioned = await tx.circle.updateMany({
      where: { id: circleId, status: 'RECRUITING' },
      data: {
        status: 'ACTIVE',
        startDate: start,
      },
    });
    if (transitioned.count !== 1) {
      throw new AppError(409, 'INVALID_CIRCLE_STATE', 'Circle was already activated');
    }

    const updatedCircle = await tx.circle.findUniqueOrThrow({ where: { id: circleId } });

    const createdRounds = [];
    for (let idx = 0; idx < circle.memberships.length; idx++) {
      const roundNumber = idx + 1;
      const recipientMember = circle.memberships[idx];
      const opensAt = idx === 0 ? start : addCadence(start, circle.frequency, idx);
      const dueAt = addCadence(start, circle.frequency, roundNumber);
      const graceEndsAt = new Date(dueAt.getTime() + circle.gracePeriodHours * 60 * 60 * 1000);

      const round = await tx.round.create({
        data: {
          circleId,
          roundNumber,
          recipientId: recipientMember.userId,
          recipientWallet: recipientMember.user.walletAddress!,
          expectedAmount: expectedPot,
          opensAt,
          dueAt,
          graceEndsAt,
          status: roundNumber === 1 ? 'OPEN' : 'UPCOMING',
        },
      });

      const payers = circle.memberships.filter((m) => m.userId !== recipientMember.userId);
      await tx.contribution.createMany({
        data: payers.map((payer) => ({
          roundId: round.id,
          payerId: payer.userId,
          payerWallet: payer.user.walletAddress!,
          expectedAmount: circle.contributionAmount,
          memoCode: generateMemoCode(),
          status: 'PENDING',
        })),
      });

      createdRounds.push(round);
    }

    const firstRecipientMember = circle.memberships[0];
    const round1Due = createdRounds[0].dueAt.toISOString().slice(0, 10);
    await tx.notification.createMany({
      data: circle.memberships.map((m) => ({
        userId: m.userId,
        circleId,
        type: 'CIRCLE_STARTED',
        title: `${circle.name} is now active!`,
        body:
          m.userId === firstRecipientMember.userId
            ? `Round 1 is open and it is your turn to receive ${expectedPot.toString()} Pi from the other ${circle.maxMembers - 1} members before ${round1Due}.`
            : `Round 1 is open. Send ${circle.contributionAmount.toString()} Pi to @${firstRecipientMember.user.username} before ${round1Due}.`,
      })),
    });

    return { circle: updatedCircle, roundCount: createdRounds.length };
  });
}
