# Price-Time Exchange

Make a project for my Low-Latency Order Matching Engine (Java, PostgreSQL, Python, Maven, JDBC): both in one site — a showcase page with the live demo built in, and also display the entire codebase in it for perusing in an organized fashion.

Facts about the project (from my design so far):

Pitch: an in-memory Java limit order book with price-time priority, and asynchronous, auditable PostgreSQL persistence.

Architecture:
- Order book: bids are a TreeMap sorted descending and asks a TreeMap sorted ascending. Each price level is a custom doubly linked FIFO queue with sentinel nodes. A HashMap from order ID to node gives O(1) lookup and cancellation. Cancelling subtracts the order's remaining quantity from the level's volume, and an empty price level is removed from the TreeMap in O(log P). Prices and quantities are integer `long` ticks, never floating point. Incoming limit orders keep matching the best opposite price while prices cross. Fills execute at the resting (maker) order's price, and any remainder rests on the book.
- Single-producer/single-consumer RingBuffer of preallocated TradeEvent slots. Capacity is a power of two with bitmask indexing and volatile sequence cursors. `nextPublishSlot()` returns null when the buffer is full, `publish()` advances the producer, and `poll()` and `markConsumed()` serve the consumer.
- PostgresPersistenceWorker: a background consumer that flushes a batch at 500 trades or every 10 ms. It writes the batch with JDBC batching in one transaction, rolls back on SQL errors, and advances the read cursor only after commit. It drains on shutdown.
- PostgreSQL schema: `accounts`, `trades` and `journal_entries` tables for a double-entry ledger. Amounts are integers. The schema has nonnegative balance and positive trade checks, foreign keys and indexes.
- TCP server (ProtocolHandler + Main) on port 9999 by default. It uses `TCP_NODELAY` and newline-delimited CSV with exactly one response per request. Requests are `LIMIT,{order_id},{user_id},{side},{price},{quantity}` and `CANCEL,{order_id}`. Responses are `OK,REST`, `OK,FILL` (with fill quantity), `OK,CANCEL` or `REJECT` with a reason, and each response echoes the order ID.
- Python `benchmark.py`: a TCP load tester with CLI host/port/warm-up/order counts. It generates Gaussian synthetic limit and cancel traffic, verifies echoed IDs, and detects stream desync. It reports throughput and p50/p95/p99/p99.9 latency, and counts only completed operations on partial runs. `test_benchmark.py` is a unittest suite for parsing, ID mismatches, malformed responses and partial-run metrics.
- Build: Maven with Java 17, a pom.xml (PostgreSQL JDBC, HikariCP, SLF4J, JUnit 5, Shade plugin for an executable JAR), plus a README.
- Files: Side, Order, OrderNode, PriceLevel, OrderBook, Trade, TradeEvent, RingBuffer, PostgresPersistenceWorker, ProtocolHandler, Main (packages such as com.engine and com.engine.buffer), schema.sql, benchmark.py, test_benchmark.py, pom.xml, README.md.

All code must be thoroughly commented so someone could follow along even without knowing what the project is about.

Honesty constraints: no benchmark has been run yet, so show benchmark results as placeholders to fill in, never invented numbers. The persistence worker currently inserts only trade rows, not balanced journal entries, and Main doesn't start the worker yet. Don't present those as finished.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/21dd140f-b87a-4198-86dd-cb462860dd9b).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
