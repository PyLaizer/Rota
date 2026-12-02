# Rota — Project Progress

**Target Deadline:** January 5, 2027 23:59 PT (Pi Next Hackathon 2026)  
**Cadence:** ~12 hrs/week · Staged delivery (scope reviewed before each stage)

---

## Stage 0 — Foundation & Architecture *(Completed — 2026-12-01)*
- [x] Confirm app name (**Rota**), tech stack, repo layout, PiOS License, and branching strategy
- [x] Initialize local Git repo on `main` with `.gitignore`, `LICENSE`, `README.md`
- [x] Create `/docs` tracking files (`DECISIONS.md`, `PROGRESS.md`, `ARCHITECTURE.md`)
- [x] Create `server` and `client` integration branches
- [x] Scaffold `/server` (Express + TypeScript + Prisma + `GET /health` + `.env.example`) on `server` branch
- [x] Scaffold `/client` (React + Vite + TypeScript + Tailwind CSS + Pi SDK placeholder + `.env.example`) on `client` branch
- [x] Run live Pi Horizon Testnet API verification (`https://api.testnet.minepi.com/payments` → `HTTP 200 OK`, ~101 req/s rate limit, `transaction_successful` + `transaction_hash` verified)
- [x] Merge Stage 0 into `main` and sync `server` and `client` branches

## Stage 1 — Core Domain & Database *(Completed — 2026-12-01)*
- [x] Finalize `docs/ARCHITECTURE.md` (8-table DB schema, Neon PostgreSQL, Stage 1 API contracts, desktop-first palette)
- [x] Implement full 8-model `server/prisma/schema.prisma` (ready for `prisma migrate dev` once Neon `DATABASE_URL` is added to `server/.env`)
- [x] Implement Pi Authentication end-to-end (`Pi.authenticate` → `POST /api/auth/pi` → `/v2/me` verification → HS256 JWT → `GET /api/me`)
- [x] Subagent code review (`SKILL.md` checklist), fix all 5 critical + hardening findings, and merge into `main`

## Stage 2 — Circle Lifecycle & Charter *(Completed — 2026-12-02)*
- [x] Create circle + setup fee via Pi Payments (U2A `/approve`, `/complete`, `/incomplete`, configurable via `CIRCLE_SETUP_FEE_PI`)
- [x] PiNet invite links, member join flow & early-slot protection (ADR-012)
- [x] Immutable circle charter signing, vouching (with vouch-chain guard) & atomic circle activation into rounds + contributions
- [x] Client service layer for circles & Pi U2A payments (WebView-safe `AbortController` timeouts + StrictMode hydration fix)
- [x] Subagent code review (`SKILL.md` checklist), fix all 8 critical + hardening findings, and merge to `main`

## Stage 3 — On-Chain Verification & Rounds Engine *(Pending Scope Review)*
- [ ] Horizon API payment verifier (`from`, `to`, `amount`, time window, replay protection via `tx_hash`)
- [ ] Round scheduler & state transitions (`Open` → `Late` → `Defaulted` / `Verified`)
- [ ] Reliability score engine & debt settlement flow

## Stage 4 — Frontend UI (Pi Browser & PiNet) *(Pending Scope Review)*
- [ ] Mobile-first UI for Pi Browser
- [ ] Circle dashboard, charter signing, "Pay Round" & on-chain verification UX
- [ ] In-app notifications & Privacy Policy page

## Stage 5 — Testing, Mainnet Readiness & Submission *(Pending Scope Review)*
- [ ] End-to-end testing & code review checklist
- [ ] Mainnet deployment & Pi Developer Console / PiNet integration
- [ ] App logo, English description, UI preview images, and ≤ 3-minute demo video
