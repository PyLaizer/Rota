# Rota — System Architecture

> **Status:** High-level skeleton (Stage 0). Detailed database schema, state machines, and API contracts will be finalized and reviewed at the start of Stage 1.

## High-Level Overview

```
┌──────────────────────────────────────────────────────────┐
│                 Pi Browser / PiNet                       │
│   ┌──────────────────────────────────────────────────┐   │
│   │  Rota Client (/client)                           │   │
│   │  React + Vite + TypeScript + Tailwind CSS        │   │
│   │  - window.Pi SDK (Auth + U2A Setup Fee Payment)  │   │
│   └───────────────────────┬──────────────────────────┘   │
└───────────────────────────┼──────────────────────────────┘
                            │ HTTPS / JSON (Bearer Token)
                            ▼
┌──────────────────────────────────────────────────────────┐
│  Rota API Server (/server)                               │
│  Node.js + Express + TypeScript + Prisma                 │
│  ├── Auth Module        ──▶ Pi Platform API (/v2/me)     │
│  ├── Payments Module    ──▶ Pi Platform API (/v2/payments)│
│  ├── Circles & Charter  ──▶ PostgreSQL                   │
│  ├── Verifier Worker    ──▶ Pi Horizon API (read-only)   │
│  └── Reputation Engine  ──▶ PostgreSQL                   │
└──────────────────────────────────────────────────────────┘
```

## External Integrations

1. **Pi Platform API (`https://api.minepi.com/v2`)**
   - `GET /v2/me` — Verify user `accessToken`, fetch `uid`, `username`, and `wallet_address`.
   - `POST /v2/payments/{id}/approve` & `/complete` — Server-side handshake for U2A circle setup fees.
2. **Pi Horizon API**
   - Mainnet: `https://api.mainnet.minepi.com` (passphrase: `"Pi Network"`)
   - Testnet: `https://api.testnet.minepi.com` (passphrase: `"Pi Testnet"`)
   - Public read-only queries on `/accounts/{recipient_wallet}/payments` and `/transactions/{tx_hash}` to verify direct member-to-member contributions.

## Future Upgrade Path (Post-v1)
- Swap manual wallet-to-wallet contribution verification for Pi's Soroban-based **Subscription** and **Escrow** smart contracts once released on Mainnet, without changing the core circle ledger or reputation model.
