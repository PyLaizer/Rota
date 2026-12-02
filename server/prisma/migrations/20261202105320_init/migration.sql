-- CreateEnum
CREATE TYPE "TrustTier" AS ENUM ('NEW', 'BUILDING', 'TRUSTED', 'FLAGGED');

-- CreateEnum
CREATE TYPE "CircleFrequency" AS ENUM ('WEEKLY', 'BIWEEKLY', 'MONTHLY');

-- CreateEnum
CREATE TYPE "CircleStatus" AS ENUM ('PENDING_FEE', 'RECRUITING', 'ACTIVE', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SetupFeeStatus" AS ENUM ('CREATED', 'APPROVED', 'COMPLETED', 'CANCELLED', 'FAILED');

-- CreateEnum
CREATE TYPE "MembershipRole" AS ENUM ('ORGANIZER', 'MEMBER');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('INVITED', 'ACTIVE', 'DEFAULTED_PRE_PAYOUT', 'DEFAULTED_POST_PAYOUT', 'REMOVED');

-- CreateEnum
CREATE TYPE "VouchStatus" AS ENUM ('ACTIVE', 'FULFILLED', 'PENALIZED');

-- CreateEnum
CREATE TYPE "RoundStatus" AS ENUM ('UPCOMING', 'OPEN', 'GRACE_PERIOD', 'COMPLETED', 'SKIPPED_DEFAULT');

-- CreateEnum
CREATE TYPE "ContributionStatus" AS ENUM ('PENDING', 'PAID_ON_TIME', 'PAID_LATE', 'DEFAULTED', 'SETTLED_AFTER_DEFAULT');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('ROUND_OPENED', 'PAYMENT_REMINDER', 'PAYMENT_VERIFIED', 'LATE_WARNING', 'DEFAULT_RECORDED', 'VOUCH_REQUEST', 'CIRCLE_STARTED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "pi_uid" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "wallet_address" TEXT,
    "rounds_paid_on_time" INTEGER NOT NULL DEFAULT 0,
    "rounds_paid_late" INTEGER NOT NULL DEFAULT 0,
    "rounds_defaulted" INTEGER NOT NULL DEFAULT 0,
    "defaults_settled" INTEGER NOT NULL DEFAULT 0,
    "circles_completed" INTEGER NOT NULL DEFAULT 0,
    "reliability_score" INTEGER NOT NULL DEFAULT 100,
    "trust_tier" "TrustTier" NOT NULL DEFAULT 'NEW',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "circles" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "invite_code" TEXT NOT NULL,
    "creator_id" UUID NOT NULL,
    "contribution_amount" DECIMAL(18,7) NOT NULL,
    "frequency" "CircleFrequency" NOT NULL,
    "max_members" INTEGER NOT NULL,
    "grace_period_hours" INTEGER NOT NULL DEFAULT 48,
    "min_reliability_score" INTEGER NOT NULL DEFAULT 0,
    "start_date" TIMESTAMP(3),
    "charter_version" INTEGER NOT NULL DEFAULT 1,
    "charter_hash" TEXT,
    "status" "CircleStatus" NOT NULL DEFAULT 'PENDING_FEE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "circles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "setup_fee_payments" (
    "id" UUID NOT NULL,
    "circle_id" UUID NOT NULL,
    "payer_id" UUID NOT NULL,
    "pi_payment_id" TEXT NOT NULL,
    "tx_hash" TEXT,
    "amount" DECIMAL(18,7) NOT NULL,
    "status" "SetupFeeStatus" NOT NULL DEFAULT 'CREATED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "setup_fee_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "circle_memberships" (
    "id" UUID NOT NULL,
    "circle_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "MembershipRole" NOT NULL DEFAULT 'MEMBER',
    "payout_position" INTEGER,
    "charter_accepted_at" TIMESTAMP(3),
    "charter_hash_accepted" TEXT,
    "status" "MembershipStatus" NOT NULL DEFAULT 'INVITED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "circle_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vouches" (
    "id" UUID NOT NULL,
    "circle_id" UUID NOT NULL,
    "voucher_id" UUID NOT NULL,
    "vouchee_id" UUID NOT NULL,
    "status" "VouchStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vouches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rounds" (
    "id" UUID NOT NULL,
    "circle_id" UUID NOT NULL,
    "round_number" INTEGER NOT NULL,
    "recipient_id" UUID NOT NULL,
    "recipient_wallet" TEXT NOT NULL,
    "expected_amount" DECIMAL(18,7) NOT NULL,
    "opens_at" TIMESTAMP(3) NOT NULL,
    "due_at" TIMESTAMP(3) NOT NULL,
    "grace_ends_at" TIMESTAMP(3) NOT NULL,
    "status" "RoundStatus" NOT NULL DEFAULT 'UPCOMING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rounds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contributions" (
    "id" UUID NOT NULL,
    "round_id" UUID NOT NULL,
    "payer_id" UUID NOT NULL,
    "payer_wallet" TEXT NOT NULL,
    "expected_amount" DECIMAL(18,7) NOT NULL,
    "paid_amount" DECIMAL(18,7),
    "memo_code" TEXT NOT NULL,
    "tx_hash" TEXT,
    "verified_at" TIMESTAMP(3),
    "status" "ContributionStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contributions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "circle_id" UUID,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_pi_uid_key" ON "users"("pi_uid");

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "users_wallet_address_key" ON "users"("wallet_address");

-- CreateIndex
CREATE UNIQUE INDEX "circles_invite_code_key" ON "circles"("invite_code");

-- CreateIndex
CREATE INDEX "circles_creator_id_idx" ON "circles"("creator_id");

-- CreateIndex
CREATE INDEX "circles_status_idx" ON "circles"("status");

-- CreateIndex
CREATE UNIQUE INDEX "setup_fee_payments_pi_payment_id_key" ON "setup_fee_payments"("pi_payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "setup_fee_payments_tx_hash_key" ON "setup_fee_payments"("tx_hash");

-- CreateIndex
CREATE INDEX "setup_fee_payments_circle_id_idx" ON "setup_fee_payments"("circle_id");

-- CreateIndex
CREATE INDEX "setup_fee_payments_payer_id_idx" ON "setup_fee_payments"("payer_id");

-- CreateIndex
CREATE INDEX "circle_memberships_user_id_idx" ON "circle_memberships"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "circle_memberships_circle_id_user_id_key" ON "circle_memberships"("circle_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "circle_memberships_circle_id_payout_position_key" ON "circle_memberships"("circle_id", "payout_position");

-- CreateIndex
CREATE INDEX "vouches_voucher_id_idx" ON "vouches"("voucher_id");

-- CreateIndex
CREATE UNIQUE INDEX "vouches_circle_id_vouchee_id_key" ON "vouches"("circle_id", "vouchee_id");

-- CreateIndex
CREATE INDEX "rounds_status_due_at_idx" ON "rounds"("status", "due_at");

-- CreateIndex
CREATE INDEX "rounds_recipient_id_idx" ON "rounds"("recipient_id");

-- CreateIndex
CREATE UNIQUE INDEX "rounds_circle_id_round_number_key" ON "rounds"("circle_id", "round_number");

-- CreateIndex
CREATE UNIQUE INDEX "contributions_memo_code_key" ON "contributions"("memo_code");

-- CreateIndex
CREATE UNIQUE INDEX "contributions_tx_hash_key" ON "contributions"("tx_hash");

-- CreateIndex
CREATE INDEX "contributions_payer_id_status_idx" ON "contributions"("payer_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "contributions_round_id_payer_id_key" ON "contributions"("round_id", "payer_id");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_idx" ON "notifications"("user_id", "read_at");

-- AddForeignKey
ALTER TABLE "circles" ADD CONSTRAINT "circles_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "setup_fee_payments" ADD CONSTRAINT "setup_fee_payments_circle_id_fkey" FOREIGN KEY ("circle_id") REFERENCES "circles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "setup_fee_payments" ADD CONSTRAINT "setup_fee_payments_payer_id_fkey" FOREIGN KEY ("payer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_memberships" ADD CONSTRAINT "circle_memberships_circle_id_fkey" FOREIGN KEY ("circle_id") REFERENCES "circles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_memberships" ADD CONSTRAINT "circle_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vouches" ADD CONSTRAINT "vouches_circle_id_fkey" FOREIGN KEY ("circle_id") REFERENCES "circles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vouches" ADD CONSTRAINT "vouches_voucher_id_fkey" FOREIGN KEY ("voucher_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vouches" ADD CONSTRAINT "vouches_vouchee_id_fkey" FOREIGN KEY ("vouchee_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rounds" ADD CONSTRAINT "rounds_circle_id_fkey" FOREIGN KEY ("circle_id") REFERENCES "circles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rounds" ADD CONSTRAINT "rounds_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "rounds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_payer_id_fkey" FOREIGN KEY ("payer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_circle_id_fkey" FOREIGN KEY ("circle_id") REFERENCES "circles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
