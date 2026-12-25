# Low-Latency Order Matching Engine

Educational reference reconstructed from Barcot's supplied architecture; not an imported original repository.

## What it does
A single-threaded Java 17 price-time-priority limit order book uses TreeMap price levels,
sentinel doubly linked FIFO queues, and a HashMap for order-ID lookup. Trades execute at
maker prices. Prices, amounts and quantities are integer long ticks.

## Build and run
Prerequisites: Java 17+, Maven, Python 3, and PostgreSQL for future persistence integration.

    mvn test package
    java -jar target/matching-engine-1.0-SNAPSHOT.jar 9999
    python3 -m unittest test_benchmark.py
    python3 benchmark.py --host localhost --port 9999 --warm-up 1000 --orders 10000

## Protocol
Send one newline-terminated CSV request and read exactly one newline-terminated response.

    LIMIT,1001,1,BUY,10000,20
    OK,REST,1001
    LIMIT,1002,2,SELL,10000,5
    OK,FILL,1002,5
    CANCEL,1001
    OK,CANCEL,1001
    CANCEL,999
    REJECT,999,NOT_FOUND

FILL reports total executed quantity; a remainder may still rest. IDs must be unique
among active orders. TCP_NODELAY is enabled. Main serializes client connections to
preserve one matching-thread owner; it is not a production concurrent TCP reactor.

## Persistence: unfinished
The SPSC ring has preallocated TradeEvent slots and volatile sequence cursors.
PostgresPersistenceWorker batches 500 trades or 10 ms, commits one JDBC transaction,
rolls back on SQL errors, releases slots only after commit, and drains on stop.
BUT Main does not start the worker. The bounded ring eventually fills and crossing
orders reject with BUFFER_FULL. The worker writes only trades, not journal entries
or account balances. The SQL is a ledger foundation, not a balanced ledger guarantee.
Account rows must exist before inserting trades. Commit-acknowledgement loss still
needs durable event IDs and idempotent retry. Persistent SQL failure prevents shutdown
from completing rather than discarding events.

## Benchmarks: not run
No throughput or latency results exist yet. The web demo is a browser simulation,
not a JVM benchmark or PostgreSQL connection. Record hardware, JVM flags, dataset,
run duration, completed operations and p50/p95/p99/p99.9 when real measurements exist.

## Next work
Wire HikariCP and worker lifecycle in Main; implement balanced journal entries and
transactional balance changes; add idempotent persistence and bounded TCP input;
then run correctness, crash-recovery and performance checks on real infrastructure.
