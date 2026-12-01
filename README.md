# Rota

**Rota** is a non-custodial rotating savings circle (ajo / esusu / susu / chama / paluwagan / arisan / tanda) coordinator built for the Pi Network ecosystem.

Rota eliminates dishonest collectors by design: members contribute Pi directly wallet-to-wallet to each round's recipient, while Rota handles the schedule, immutable circle charters, on-chain payment verification via the Pi Horizon API, vouching, and portable KYC-backed reliability scores.

## Repository Structure

```
.
├── server/          # Node.js + Express + TypeScript + PostgreSQL (Prisma) API
├── client/          # React + Vite + TypeScript + Tailwind CSS web app (Pi Browser / PiNet)
├── docs/            # Decisions log, stage progress, and system architecture
├── LICENSE          # PiOS License
└── README.md
```

## Branching Strategy

- `main` — stable, deployable integration branch
- `server` — backend integration branch (`feat/server-<feature>` sub-branches merge here, then into `main` at stage completion)
- `client` — frontend integration branch (`feat/client-<feature>` sub-branches merge here, then into `main` at stage completion)

## Documentation

- [Decisions Log](docs/DECISIONS.md)
- [Project Progress](docs/PROGRESS.md)
- [System Architecture](docs/ARCHITECTURE.md)

## License

Licensed under the [PiOS License](LICENSE).
