# Rota — Decisions Log

All product, compliance, and technical decisions agreed upon during development are recorded here. No decision is assumed without founder review.

---

## Product & Compliance Decisions

### ADR-001: Product Focus — Global Rotating Savings Circles
- **Date:** 2026-11-29
- **Status:** Accepted
- **Decision:** Build a rotating savings circle app (ajo / esusu / susu / chama / paluwagan / hụi / arisan / tanda) designed for global Pioneers, starting with a neutral English core that can be localized later.
- **Rationale:** Open whitespace in the Pi ecosystem (no established Pi-native savings-circle app), strong weekly/monthly retention (aligned with Pi Next Hackathon's Community Engagement Awards), and unique leverage of Pi's 1-human-1-account KYC model.

### ADR-002: Brand Name — "Rota"
- **Date:** 2026-12-01
- **Status:** Accepted
- **Decision:** Name the application **Rota**.
- **Rationale:** Short, English, globally intuitive ("rotation/turn"), and compliant with Pi Mainnet listing rules (does not start with "Pi" and avoids Pi trademarked branding/colors).

### ADR-003: Non-Custodial "Digital Alajo" Settlement Model
- **Date:** 2026-12-01
- **Status:** Accepted
- **Decision:** Rota coordinates circles and **never holds member funds**. Each round, members send Pi directly from their Pi Wallet to that round's recipient. Rota's backend verifies each transfer on-chain via the Pi Horizon API (`api.mainnet.minepi.com` / `api.testnet.minepi.com`).
- **Rationale:**
  - Eliminates collector theft by design.
  - Avoids custody / asset-pooling regulatory risk under Nigeria's SEC (ISA 2025) and CBN frameworks.
  - Works on Pi Mainnet immediately (A2U payments are restricted and subscription smart contracts are Testnet-only).
  - Architecture will remain modular so subscription/escrow smart contracts can plug in once live on Mainnet.

### ADR-004: Fixed Payout Order (No Random Draws)
- **Date:** 2026-12-01
- **Status:** Accepted
- **Decision:** Payout order is fixed and agreed upfront in the circle charter before the circle begins. Random draws are prohibited.
- **Rationale:** Complies with Pi Network's strict ban on gambling, betting, and lotteries.

### ADR-005: Default Protection & Handling
- **Date:** 2026-12-01
- **Status:** Accepted
- **Decision:**
  - **Invite-only circles** in v1.
  - **Immutable Circle Charter:** All rules (amount, cadence, payout order, grace period, default policy) are signed by each member via Pi Auth before start.
  - **Reliability Score:** Permanent track record tied to each KYC-verified Pioneer (circles completed, on-time rate, defaults).
  - **Vouching:** Existing members can vouch for newcomers, staking their own score.
  - **Order Rules:** Low-score / new members cannot take early payout positions.
  - **Missed Payments:** Due date → reminders → grace period (`Late`) → `Defaulted` (permanently recorded on member + voucher). Defaulting *before* collecting cancels the member's payout slot automatically; defaulting *after* collecting results in a reduced pot for that round's recipient (disclosed in the charter) and an unpaid debt badge until settled later.

### ADR-006: Pi-Only Transactions, Pi Auth Only & Minimal Data Collection
- **Date:** 2026-12-01
- **Status:** Accepted
- **Decision:**
  - Authentication strictly via `Pi.authenticate(['username', 'payments', 'wallet_address'])`, verified server-side via `GET /v2/me`.
  - All transactions in Pi only (no fiat display/valuation claims, no non-Pi tokens).
  - Small circle setup fee collected via Pi U2A Payments (`Pi.createPayment()`) to monetize and satisfy hackathon Pi Payments integration.
  - No email/phone collection; reminders stay in-app, and invite links use PiNet to avoid external redirects.
  - In-app Privacy Policy page included.

---

## Technical & Workflow Decisions

### ADR-007: Tech Stack
- **Date:** 2026-12-01
- **Status:** Accepted
- **Decision:**
  - **Backend (`/server`):** Node.js, Express.js, TypeScript, PostgreSQL, Prisma ORM.
  - **Frontend (`/client`):** React, Vite, TypeScript, Tailwind CSS.
  - **Blockchain Read Layer:** Pi Horizon API (Stellar-compatible REST / SDK).
  - **License:** PiOS License.

### ADR-008: Repository Layout & Branching Strategy
- **Date:** 2026-12-01
- **Status:** Accepted
- **Decision:**
  - Single shared Git repository with `/server`, `/client`, and `/docs`.
  - Long-lived branches: `main` (stable/deployable), `server` (backend integration), and `client` (frontend integration), with scoped feature sub-branches (`feat/server-<feature>`, `feat/client-<feature>` — using a `feat/` prefix because Git disallows refs named both `server` and `server/*`).
  - `server` and `client` merge into `main` at the end of each stage and sync back from `main` before starting the next stage to prevent drift.

### ADR-009: Managed PostgreSQL via Neon
- **Date:** 2026-12-01
- **Status:** Accepted
- **Decision:** Use **Neon** (serverless PostgreSQL) for development and production databases.
- **Rationale:** Zero local Postgres/Docker overhead, fast solo iteration, database branching for dev/prod parity, and simple `DATABASE_URL` deployment.

### ADR-010: Domain Schema & Backend Session JWTs
- **Date:** 2026-12-01
- **Status:** Accepted
- **Decision:**
  - 8-table Prisma/PostgreSQL schema: `User`, `Circle`, `SetupFeePayment`, `CircleMembership`, `Vouch`, `Round`, `Contribution`, `Notification`.
  - Monetary Pi amounts stored as `Decimal(18, 7)` (Stellar stroop precision).
  - Global unique constraint on `Contribution.txHash` to prevent blockchain transaction replay across rounds.
  - `User.trustTier` (`NEW` | `BUILDING` | `TRUSTED` | `FLAGGED`) paired with `reliabilityScore` (0–100) so newcomers are distinguished from proven members.
  - Backend verifies Pi `accessToken` via `GET https://api.minepi.com/v2/me` and issues a signed app JWT for subsequent API calls.

### ADR-011: Desktop-First Responsive UI & Brand Palette
- **Date:** 2026-12-01
- **Status:** Accepted
- **Decision:**
  - Design **desktop screens first**, then adapt responsively to mobile (Pi Browser). Generate structured UI design prompts before Stage 4 UI implementation.
  - Brand palette (distinct from Pi's purple/gold): Deep Teal (`#0F766E`), Pine Teal (`#115E59`), Signal Emerald (`#10B981`), Midnight Slate desktop sidebar (`#0F172A`), Cool Alabaster canvas (`#F8FAFC`), Pure White cards (`#FFFFFF`), Mist Slate borders (`#E2E8F0`), and semantic ledger status colors (Emerald `#059669`, Sky Blue `#0284C7`, Amber `#D97706`, Crimson `#DC2626`).

### ADR-012: Configurable Setup Fee & Early-Slot Protection Rules
- **Date:** 2026-12-02
- **Status:** Accepted
- **Decision:**
  - Circle setup fee defaults to **1 Pi**, configured via `CIRCLE_SETUP_FEE_PI` environment variable so it can be updated easily as Pi's market value changes.
  - **Early-slot protection:** `FLAGGED` members (unsettled default) are always restricted to the second half of the payout order (`payoutPosition > Math.floor(maxMembers / 2)`). `NEW` members may take any open slot in open friend/family circles (`minReliabilityScore === 0`) so Day-1 circles launch cleanly, and are restricted to the second half when joining a trust-gated circle (`minReliabilityScore > 0`) via a vouch.
