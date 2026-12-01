# Rota — Project Progress

**Target Deadline:** January 5, 2027 23:59 PT (Pi Next Hackathon 2026)  
**Cadence:** ~12 hrs/week · Staged delivery (scope reviewed before each stage)

---

## Stage 0 — Foundation & Architecture *(In Progress)*
- [x] Confirm app name (**Rota**), tech stack, repo layout, PiOS License, and branching strategy
- [x] Initialize local Git repo on `main` with `.gitignore`, `LICENSE`, `README.md`
- [x] Create `/docs` tracking files (`DECISIONS.md`, `PROGRESS.md`, `ARCHITECTURE.md`)
- [ ] Create `server` and `client` integration branches
- [ ] Scaffold `/server` (Express + TypeScript + Prisma + `GET /health` + `.env.example`) on `server` branch
- [ ] Scaffold `/client` (React + Vite + TypeScript + Tailwind CSS + Pi SDK placeholder + `.env.example`) on `client` branch
- [ ] Run live Pi Horizon Testnet API verification script (`https://api.testnet.minepi.com`)
- [ ] Code review & merge Stage 0 into `main`

## Stage 1 — Core Domain & Database *(Pending Scope Review)*
- [ ] Finalize `docs/ARCHITECTURE.md` (DB schema, state machines, API contracts)
- [ ] Prisma schema & PostgreSQL migrations
- [ ] Pi Authentication flow (`Pi.authenticate` → backend `/v2/me` verification → session/JWT)

## Stage 2 — Circle Lifecycle & Charter *(Pending Scope Review)*
- [ ] Create circle + setup fee via Pi Payments (U2A `/approve` & `/complete`)
- [ ] PiNet invite links & member join flow
- [ ] Immutable circle charter signing & vouching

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
