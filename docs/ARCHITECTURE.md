# Rota — System Architecture

> **Status:** Stage 1 design finalized (2026-12-01).

## 1. High-Level Overview

```
┌──────────────────────────────────────────────────────────┐
│           Pi Browser / PiNet / Desktop Web               │
│   ┌──────────────────────────────────────────────────┐   │
│   │  Rota Client (/client)                           │   │
│   │  React + Vite + TypeScript + Tailwind CSS        │   │
│   │  - window.Pi SDK (Auth + U2A Setup Fee Payment)  │   │
│   └───────────────────────┬──────────────────────────┘   │
└───────────────────────────┼──────────────────────────────┘
                            │ HTTPS / JSON (Bearer JWT)
                            ▼
┌──────────────────────────────────────────────────────────┐
│  Rota API Server (/server)                               │
│  Node.js + Express + TypeScript + Prisma                 │
│  ├── Auth Module        ──▶ Pi Platform API (/v2/me)     │
│  ├── Payments Module    ──▶ Pi Platform API (/v2/payments)│
│  ├── Circles & Charter  ──▶ Neon PostgreSQL              │
│  ├── Verifier Worker    ──▶ Pi Horizon API (read-only)   │
│  └── Reputation Engine  ──▶ Neon PostgreSQL              │
└──────────────────────────────────────────────────────────┘
```

## 2. Database Schema (PostgreSQL / Prisma)

### Core Tables
1. **`User`** — Verified Pioneer (`piUid`, `username`, `walletAddress`) + reliability counters (`roundsPaidOnTime`, `roundsPaidLate`, `roundsDefaulted`, `defaultsSettled`, `circlesCompleted`, `reliabilityScore`, `trustTier`).
2. **`Circle`** — Savings circle configuration & immutable charter (`contributionAmount` `Decimal(18,7)`, `frequency`, `maxMembers`, `gracePeriodHours`, `minReliabilityScore`, `charterHash`, `inviteCode`, `status`).
3. **`SetupFeePayment`** — Pi U2A payment record (`piPaymentId`, `txHash`, `amount`, `status`) tied 1:1 to a `Circle`.
4. **`CircleMembership`** — Member slot in a circle (`role`, `payoutPosition`, `charterAcceptedAt`, `charterHashAccepted`, `status`). Unique `(circleId, userId)` and `(circleId, payoutPosition)`.
5. **`Vouch`** — Member vouching for a newcomer (`voucherId`, `voucheeId`, `status`). Unique `(circleId, voucheeId)`.
6. **`Round`** — Scheduled payout cycle (`roundNumber`, `recipientId`, `recipientWallet`, `expectedAmount`, `opensAt`, `dueAt`, `graceEndsAt`, `status`). Unique `(circleId, roundNumber)`.
7. **`Contribution`** — Individual member payment for a round (`payerId`, `payerWallet`, `expectedAmount`, `paidAmount`, `memoCode`, `txHash` **globally unique**, `verifiedAt`, `status`). Unique `(roundId, payerId)`.
8. **`Notification`** — In-app alerts (`type`, `title`, `body`, `readAt`). Zero email/phone collection.

## 3. Stage 1 API Contracts

### `POST /api/auth/pi`
Authenticates a Pioneer using the `accessToken` returned by `window.Pi.authenticate(['username', 'payments', 'wallet_address'])`.
- **Request Body:** `{ "accessToken": "<pi_access_token>" }`
- **Server Flow:**
  1. Calls `GET https://api.minepi.com/v2/me` with `Authorization: Bearer <accessToken>`.
  2. Upserts `User` by `piUid`, updating `username` and `walletAddress` (if provided).
  3. Signs and returns an app JWT + sanitized `user` profile.
- **Response (`200 OK`):** `{ "token": "<jwt>", "user": { ... } }`

### `GET /api/me`
Protected endpoint (`Authorization: Bearer <jwt>`).
- **Response (`200 OK`):** `{ "user": { id, piUid, username, walletAddress, reliabilityScore, trustTier, roundsPaidOnTime, roundsPaidLate, roundsDefaulted, defaultsSettled, circlesCompleted, createdAt } }`

### `POST /api/auth/dev` *(Development Only)*
Enabled **only** when `NODE_ENV !== 'production'` and `ALLOW_DEV_AUTH=true`. Allows local testing outside Pi Browser by upserting a mock Pioneer.

## 4. Brand & UI System (Desktop-First → Responsive Mobile)
- **Primary:** Deep Teal `#0F766E` (hover `#115E59`, tint `#F0FDFA`)
- **Accent:** Signal Emerald `#10B981`
- **Desktop Sidebar:** Midnight Slate `#0F172A`
- **Workspace / Cards / Borders:** `#F8FAFC` / `#FFFFFF` / `#E2E8F0`
- **Semantic Ledger Statuses:** Verified `#059669`, Pending `#0284C7`, Late `#D97706`, Defaulted `#DC2626`

## 5. External Integrations
1. **Pi Platform API (`https://api.minepi.com/v2`)** — `/v2/me`, `/v2/payments/{id}/approve`, `/v2/payments/{id}/complete`.
2. **Pi Horizon API** — Mainnet `https://api.mainnet.minepi.com` / Testnet `https://api.testnet.minepi.com` (public read-only, ~101 req/s).
