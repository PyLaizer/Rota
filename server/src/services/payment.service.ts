import { Prisma } from '@prisma/client';
import { env } from '../config/env';
import { AppError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { approvePiPayment, completePiPayment, getPiPayment } from './piPlatform.service';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function extractCircleIdFromMetadata(metadata: Record<string, unknown>): string {
  const circleId = metadata.circleId;
  if (typeof circleId !== 'string' || !UUID_REGEX.test(circleId)) {
    throw new AppError(
      400,
      'INVALID_PAYMENT_METADATA',
      'Pi payment metadata must include a valid circleId'
    );
  }
  return circleId;
}

export async function approveSetupFeePayment(
  userId: string,
  piUid: string,
  paymentId: string
): Promise<{ paymentId: string; circleId: string; status: string }> {
  const piPayment = await getPiPayment(paymentId);

  if (piPayment.user_uid !== piUid) {
    throw new AppError(403, 'PAYMENT_USER_MISMATCH', 'Payment does not belong to current user');
  }

  if (piPayment.status.cancelled || piPayment.status.user_cancelled) {
    throw new AppError(409, 'PAYMENT_CANCELLED', 'Payment has already been cancelled');
  }

  const circleId = extractCircleIdFromMetadata(piPayment.metadata);
  const expectedFee = new Prisma.Decimal(env.CIRCLE_SETUP_FEE_PI);
  const actualAmount = new Prisma.Decimal(piPayment.amount.toString());

  if (!actualAmount.equals(expectedFee)) {
    throw new AppError(
      400,
      'INVALID_FEE_AMOUNT',
      `Setup fee must be exactly ${expectedFee.toString()} Pi`
    );
  }

  const circle = await prisma.circle.findUnique({
    where: { id: circleId },
    include: {
      setupFeePayments: {
        where: { status: 'COMPLETED' },
        select: { id: true },
      },
    },
  });

  if (!circle) {
    throw new AppError(404, 'CIRCLE_NOT_FOUND', 'Circle not found');
  }

  if (circle.creatorId !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'Only the circle organizer can pay the setup fee');
  }

  if (circle.status !== 'PENDING_FEE' || circle.setupFeePayments.length > 0) {
    throw new AppError(409, 'SETUP_FEE_ALREADY_PAID', 'Circle setup fee has already been paid');
  }

  await prisma.setupFeePayment.upsert({
    where: { piPaymentId: paymentId },
    create: {
      circleId,
      payerId: userId,
      piPaymentId: paymentId,
      amount: actualAmount,
      status: 'CREATED',
    },
    update: {},
  });

  if (!piPayment.status.developer_approved) {
    await approvePiPayment(paymentId);
  }

  await prisma.setupFeePayment.update({
    where: { piPaymentId: paymentId },
    data: { status: 'APPROVED' },
  });

  return { paymentId, circleId, status: 'APPROVED' };
}

export async function completeSetupFeePayment(
  userId: string,
  piUid: string,
  paymentId: string,
  txid: string
): Promise<{ paymentId: string; circleId: string; txHash: string; circleStatus: string }> {
  const existing = await prisma.setupFeePayment.findUnique({
    where: { piPaymentId: paymentId },
    include: { circle: { select: { id: true, status: true, creatorId: true } } },
  });

  if (existing && existing.payerId !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'Payment does not belong to current user');
  }

  // Idempotent return if already completed
  if (existing && existing.status === 'COMPLETED' && existing.txHash) {
    return {
      paymentId,
      circleId: existing.circleId,
      txHash: existing.txHash,
      circleStatus: existing.circle.status,
    };
  }

  const piPayment = await getPiPayment(paymentId);
  if (piPayment.user_uid !== piUid) {
    throw new AppError(403, 'PAYMENT_USER_MISMATCH', 'Payment does not belong to current user');
  }

  const circleId = existing?.circleId ?? extractCircleIdFromMetadata(piPayment.metadata);

  if (!piPayment.status.developer_completed) {
    await completePiPayment(paymentId, txid);
  }

  const result = await prisma.$transaction(async (tx) => {
    const circle = await tx.circle.findUnique({ where: { id: circleId } });
    if (!circle) {
      throw new AppError(404, 'CIRCLE_NOT_FOUND', 'Circle not found');
    }
    if (circle.creatorId !== userId) {
      throw new AppError(403, 'FORBIDDEN', 'Only the circle organizer can complete this setup fee');
    }

    await tx.setupFeePayment.upsert({
      where: { piPaymentId: paymentId },
      create: {
        circleId,
        payerId: userId,
        piPaymentId: paymentId,
        txHash: txid,
        amount: new Prisma.Decimal(piPayment.amount.toString()),
        status: 'COMPLETED',
      },
      update: {
        txHash: txid,
        status: 'COMPLETED',
      },
    });

    let nextStatus = circle.status;
    if (circle.status === 'PENDING_FEE') {
      const updated = await tx.circle.update({
        where: { id: circleId },
        data: { status: 'RECRUITING' },
      });
      nextStatus = updated.status;
    }

    return { circleStatus: nextStatus };
  });

  return {
    paymentId,
    circleId,
    txHash: txid,
    circleStatus: result.circleStatus,
  };
}

export async function handleIncompletePayment(
  userId: string,
  piUid: string,
  paymentId: string
): Promise<{ paymentId: string; resolution: 'COMPLETED' | 'CANCELLED' | 'PENDING' }> {
  const piPayment = await getPiPayment(paymentId);

  if (piPayment.user_uid !== piUid) {
    throw new AppError(403, 'PAYMENT_USER_MISMATCH', 'Payment does not belong to current user');
  }

  if (piPayment.status.cancelled || piPayment.status.user_cancelled) {
    await prisma.setupFeePayment.updateMany({
      where: { piPaymentId: paymentId, payerId: userId, status: { not: 'COMPLETED' } },
      data: { status: 'CANCELLED' },
    });
    return { paymentId, resolution: 'CANCELLED' };
  }

  if (piPayment.transaction?.txid && !piPayment.status.developer_completed) {
    await completeSetupFeePayment(userId, piUid, paymentId, piPayment.transaction.txid);
    return { paymentId, resolution: 'COMPLETED' };
  }

  return {
    paymentId,
    resolution: piPayment.status.developer_completed ? 'COMPLETED' : 'PENDING',
  };
}
