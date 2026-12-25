# Price-Time Exchange

An educational, price-time-priority limit order matching engine in Java, with an asynchronous PostgreSQL account ledger, a reproducible Python load tester, and an interactive portfolio showcase.

**The goal:** demonstrate how a small exchange matches orders deterministically, reserves account resources, records balanced trades, and measures its own performance.

[**Live interactive demo**](https://price-time-exchange.lovable.app) · [Engine setup and technical documentation](reference-engine/README.md)

[![Exchange checks](https://github.com/barcotm/price-time-exchange-1aba169c/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/barcotm/price-time-exchange-1aba169c/actions/workflows/ci.yml)

## Measured results

Six runs on a shared Linux environment, three per mode, 10,000 measured requests per run after 2,000 warm-up requests. Same synthetic traffic (seed 42), sequential TCP on localhost. Medians of individual runs:

| Metric | Memory only | PostgreSQL enabled |
| --- | ---: | ---: |
| Completed requests/sec | 28,654 | 24,121 |
| p50 round-trip latency (µs) | 27.32 | 34.21 |
| p95 (µs) | 61.03 | 65.87 |
| p99 (µs) | 121.92 | 122.34 |
| p99.9 (µs) | 344.48 | 350.18 |

Each run completed all 10,000 responses, with 8,775 accepted and 1,225 expected missing-order cancellation rejections. Each PostgreSQL run persisted 7,826 trades (including warm-up), 31,304 journal entries, and zero unbalanced trades or unreconciled accounts. Median database-mode shutdown, including draining queued writes, was 6.948 seconds. **Response throughput is not durable-commit throughput.** These are local experiments, not production claims.

See [all six run summaries and methodology](reference-engine/benchmark-results.json) and the [benchmark script](reference-engine/benchmark.py).

## Explore the project

| Part | What it demonstrates |
| --- | --- |
| Java reference engine | TreeMap price levels, FIFO queues, HashMap order lookup, integer arithmetic, bounded single-producer/single-consumer buffer |
| PostgreSQL ledger | Atomic trade and account updates; four signed journal entries per fill; append-only history, reconciliation and idempotent retries |
| Python benchmark | Seeded synthetic traffic, validated TCP responses, throughput and latency percentiles, JSON and per-request CSV exports |
| Web showcase | Independent interactive browser simulation with order book, trades, open orders, account balances, journal, source explorer and measured results |

The browser demo runs in TypeScript, not Java. It never connects to the local TCP service or PostgreSQL. The runnable reference engine was originally reconstructed from Barcot's supplied architecture; it is deliberately separate from the showcase.

## Architecture

```mermaid
flowchart TD
    A[Python benchmark / TCP client] --> B[Java matching engine]
    B --> C[Price-time order book and account reservations]
    B --> D[Bounded trade-event ring buffer]
    D --> E[Asynchronous persistence worker]
    E --> F[(PostgreSQL trades, journal and balances)]
    G[Independent TypeScript browser simulator] --> H[Interactive portfolio showcase]
```

The matching thread acknowledges requests independently of database commits. The browser simulation is not connected to the Java service.

## Run the showcase

Install Git and Node.js 22.12+ (Node 24 LTS is recommended), then:

```sh
git clone https://github.com/barcotm/price-time-exchange-1aba169c.git
cd price-time-exchange-1aba169c
npm install --package-lock=false
npm run dev
```

Open the local URL printed by Vite. No database, Java, or credentials are required for the showcase. This repository also includes a Bun lockfile; alternatively use `bun install --frozen-lockfile` and `bun run dev`.

```sh
npm test
npx tsc --noEmit
npm run build
```

## Run the actual matching engine

Install a **full JDK 17 or newer**, Maven 3.9+, and Python 3.10+. Install Docker Desktop (or PostgreSQL 17 locally) only if you want the database-backed mode.

```sh
cd reference-engine
mvn clean package
java -jar target/matching-engine-1.0-SNAPSHOT.jar 9999 --memory
```

In another terminal, run `python benchmark.py --mode memory --warm-up 2000 --orders 10000 --seed 42` from `reference-engine/`. On Windows, use `py` if `python` is not on your PATH.

For the **full ledger**, [follow the PostgreSQL setup and detailed walkthrough](reference-engine/README.md). It covers the TCP protocol, Docker, inspecting the ledger, automated tests, and replicating measurements.

## Scope and limitations

One asset, eight funded demo accounts, one matching thread, one active TCP client, no authentication or real-money activity. The book and open-order reservations are volatile. PostgreSQL durably records committed executions and balances; a crash can lose queued fills, and restarting does not restore open orders. Graceful shutdown attempts to drain all queued events. This is a portfolio-scale system, not a production exchange.

## AI-assisted development

This portfolio project was developed with Lovable and ChatGPT, starting from the author's exchange architecture and requirements. AI-assisted implementation was refined around matching edge cases, account settlement, persistence and reproducible benchmarks. Automated Java, PostgreSQL, Python and TypeScript tests and GitHub Actions provide implementation checks; measured results and limitations are documented above. [AGENTS.md](AGENTS.md) records architectural constraints for coding agents.

The optional AI code guide explains the fixed project source corpus using Lovable's server-side AI gateway and validated source references. It may be unavailable when gateway credits are exhausted; the exchange simulator and local Java engine do not depend on it. Local showcase setup does not require AI credentials for the simulator.

## Development

The project is connected to Lovable. Keep the web app and reference engine separate and avoid rewriting published history.
