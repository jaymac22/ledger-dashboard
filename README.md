# ledger-dashboard

[![CI](https://github.com/jaymac22/ledger-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/jaymac22/ledger-dashboard/actions/workflows/ci.yml)
![Angular 19](https://img.shields.io/badge/Angular-19-dd0031)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)

**[▶ Live demo](https://jaymac22.github.io/ledger-dashboard/)**: no backend needed.

An operations dashboard for [**ledger-service**](https://github.com/jaymac22/ledger-service), a double-entry
payments ledger. It shows customer balances, transfer activity, account statements and a live ledger-integrity
check. It also demonstrates **idempotent payments** from the client side: send the same transfer twice and the
second request is replayed instead of moving money again.

![Overview](docs/overview.png)

| Account statement | Idempotent replay |
|---|---|
| ![Statement](docs/account.png) | ![Replay](docs/transfer-replay.png) |

## Features

- **Overview**: KPI tiles, a daily-volume chart (hand-built SVG, no chart library), top balances,
  recent transfers, and the ledger's reconciliation result (`Σ balances = 0` per currency).
- **Statements**: paginated double-entry postings with running balance, counterparty and memo, plus deposits.
- **Transfers**: reactive form with currency-aware validation. Every submission carries an `Idempotency-Key`.
  The key stays the same if you resubmit unchanged and changes as soon as the request changes, which is the behaviour a
  real payments client needs for safe retries on network timeouts.
- **Rejections are outcomes, not errors**: a `422` with a `REJECTED` transfer (insufficient funds) is rendered as a
  business result, while `409` key-reuse conflicts surface as errors.

## Engineering notes

- Angular 19 standalone components, **signals** (`signal`, `computed`, `input`, `toSignal`), the new control flow
  (`@if`, `@for`, `@let`), functional HTTP interceptors, lazy-loaded routes and route-param input binding.
- **Demo mode without a server.** A functional interceptor routes `/api/*` to `MockLedger`, an in-browser
  implementation of the same API contract (double-entry, idempotency keys, no overdrafts) with a seeded,
  deterministic dataset. The same production bundle talks to the real service. Demo mode is the `demo` build
  configuration, or append `?mock` to any URL.
- `MockLedger` has its own spec covering conservation of money across 200 random transfers, replay semantics,
  key conflicts and rejections, so the demo can't quietly drift from the real service's rules.
- CI runs the unit tests in headless Chrome, builds production, and deploys the demo build to **GitHub Pages**.

## Run it

```bash
npm install
npm run start:demo                  # http://localhost:4200, in-browser demo ledger

# or against the real backend:
(cd ../ledger-service && docker compose up -d)
npm start                           # expects ledger-service on http://localhost:8080
```

```bash
npm run test:ci                     # Karma + Jasmine, headless Chrome
npm run build
```

## Project layout

```
src/app/
  core/       models, LedgerApi (HTTP), MoneyPipe, MockLedger + mock interceptor
  pages/      overview, accounts, account-detail, new-transfer (lazy-loaded)
  shared/     volume-chart (SVG), labels/idempotency helpers
```
