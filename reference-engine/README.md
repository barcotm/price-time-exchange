# Java matching engine and account ledger

Educational reference implementation reconstructed from Barcot's supplied architecture.

## 1. Prerequisites

- A full **JDK 17+** (check `java -version` and `javac -version`).
- **Maven 3.9+** (check `mvn -version`).
- **Python 3.10+** (check `python --version` or `py --version`).
- Optional: **Docker Desktop** with Docker Compose, or a local PostgreSQL 17 server, to use the durable ledger. No database is needed for memory-only mode.

From the repository root, build and test:

```sh
cd reference-engine
mvn clean package
python -m unittest -v test_benchmark.py
```

The packaged executable JAR includes its runtime dependencies.

## 2. Run without PostgreSQL

```sh
java -jar target/matching-engine-1.0-SNAPSHOT.jar 9999 --memory
```

The service listens only on 127.0.0.1. It has eight demo accounts with 1,000,000,000,000 cash ticks and 100,000,000 asset units each, and starts with an empty order book. Orders and balances are held in memory.

## 3. Run with the full PostgreSQL ledger

Start Docker Desktop. From this directory, set a local development password and start the database. In Windows PowerShell:

```powershell
$env:EXCHANGE_DB_PASSWORD = "choose-your-local-dev-password"
docker compose up -d --wait
$env:EXCHANGE_DB_URL = "jdbc:postgresql://127.0.0.1:5432/exchange"
$env:EXCHANGE_DB_USER = "exchange"
java -jar target/matching-engine-1.0-SNAPSHOT.jar 9999 --postgres
```

On macOS/Linux use:

```sh
export EXCHANGE_DB_PASSWORD="choose-your-local-dev-password"
docker compose up -d --wait
export EXCHANGE_DB_URL="jdbc:postgresql://127.0.0.1:5432/exchange"
export EXCHANGE_DB_USER="exchange"
java -jar target/matching-engine-1.0-SNAPSHOT.jar 9999 --postgres
```

The container initializes the schema and demo accounts on the **first** start of a new volume. No password is committed. If using an existing PostgreSQL server, create a fresh empty database and apply `schema.sql` then `seed.sql` with psql; use its JDBC URL, user, and password. The previous prototype schema is not an in-place migration. Do not use a database holding important data.

Use Ctrl+C to stop the service gracefully. It attempts to drain queued trades, then closes the connection pool. Use `docker compose down` to stop the database while keeping its data. Only if you deliberately want to **delete the demo database** and reset all accounts, stop the engine and run `docker compose down -v`. Never use that reset command on a database containing data you need.

## 4. Send orders

Open a second terminal in this directory and enter the Python interactive shell (`python` or `py`). Paste the lines below:

```python
import socket
s = socket.create_connection(("127.0.0.1", 9999))
f = s.makefile("r")
def send(request):
    s.sendall((request + "\n").encode("ascii"))
    print(f.readline().strip())

send("LIMIT,1001,1,BUY,10000,20")
send("LIMIT,1002,2,SELL,9900,5")
send("ACCOUNT,1")
send("CANCEL,1001")
send("ACCOUNT,1")
f.close()
s.close()
```

Enter a blank line after defining the function in an interactive Python shell. The first order rests; the second trades 5 units at the **maker price** 10,000 ticks, not 9,900. The remaining 15 units of the first order are cancelled and their reservation is released. The same example works in either mode.

### Protocol

One newline-terminated CSV request, exactly one newline-terminated response:

| Request | Response |
| --- | --- |
| `LIMIT,1001,1,BUY,10000,20` | `OK,REST,1001` |
| `LIMIT,1002,2,SELL,9900,5` | `OK,FILL,1002,5` |
| `CANCEL,1001` | `OK,CANCEL,1001` |
| `CANCEL,999` | `REJECT,999,NOT_FOUND` |
| `ACCOUNT,1` | `OK,ACCOUNT,1,cash,cash_reserved,asset,asset_reserved` |

`FILL` reports executed quantity; unfilled quantity may remain on the book. IDs must be unique among active orders. Account IDs, price, quantity and order ID must be positive integers. Examples of rejection reasons: `DUPLICATE_ID`, `INSUFFICIENT_CASH`, `INSUFFICIENT_ASSET`, `SELF_TRADE`, `ARITHMETIC_OVERFLOW`, `BUFFER_FULL`. Every account is synthetic; cancel-by-ID is unauthenticated.

## 5. How the ledger works

1. A buy reserves its full limit price × quantity from available cash; a sell reserves its quantity from available inventory.
2. Price-time priority chooses the best price and then the oldest order at that price. The trade executes at the resting order's price. Partial fills reduce reservations; price improvement releases excess reservation. Cancelling releases remaining resources.
3. The matching thread settles both accounts immediately and publishes a uniquely identified trade event. A full ring rejects an entire order before it can mutate balances or the book.
4. The database worker batches at 500 events or about 10 ms. Each fill writes one trade, four journal entries (buyer cash debit, seller cash credit, buyer asset credit, seller asset debit), and current account balance changes in one transaction.
5. A failed transaction rolls back and retries. The event ID prevents duplicate settlement after a lost database acknowledgement. Database constraints enforce nonnegative balances, append-only history, and the exact balanced four-leg journal per trade. Reconciliation compares current balances with opening balances plus journal movements.

After the example, connect to the database (in a fresh terminal with the password variable set):

```sh
docker compose exec db psql -U exchange -d exchange
```

Inside psql, run:

```sql
SELECT * FROM trades ORDER BY id;
SELECT * FROM journal_entries ORDER BY id;
SELECT * FROM trade_journal_audit WHERE NOT balanced;
SELECT * FROM account_reconciliation WHERE NOT reconciled;
```

The last two queries should return **zero rows**. Inspect all accounts with `SELECT * FROM account_reconciliation ORDER BY id;`. Quit with `\q`. Persistence is asynchronous: wait for a flush or stop the engine gracefully before auditing.

## 6. Reproduce the benchmark

Start a fresh engine for each trial. For database trials, use a fresh **disposable** database with the demo seed; otherwise starting balances differ.

```sh
python benchmark.py --mode memory --warm-up 2000 --orders 10000 --seed 42 --output memory-1.json --samples memory-1.csv
```

Repeat three times, changing output names, then repeat against PostgreSQL with `--mode postgres`. The flag labels your server mode; it does not configure the server. The script generates Gaussian synthetic prices (mean 10,000, SD 20) and quantities (mean 30, SD 10) and attempts cancellation on approximately 15% of requests. It validates echoed IDs and response classes. `--output` writes JSON; `--samples` writes a CSV row for every measured response.

Recorded experiments used a shared Linux host, Java 21 runtime with Java 17 source/target, PostgreSQL 17.11, Python 3.12.16, `-Xms128m -Xmx512m`, and closed-loop localhost TCP. See [benchmark-results.json](benchmark-results.json) for all six measured runs, per-mode medians, throughput ranges, counts and the ledger audit. Percentiles measure client round trips (including serialization, kernel/TCP, matching and response); not internal match latency. Expected `NOT_FOUND` cancellations count as completed responses but not accepted operations. PostgreSQL mode acknowledges matches before durable commit. Shutdown time includes persistence backlog drain and process exit; no durable throughput claim is made.

## 7. Tests and design

`mvn test` runs matching, FIFO, reservation, price improvement, cancels, invalid-resource/self-trade rejection, bounded-buffer and 100,000-event SPSC wraparound tests. The PostgreSQL integration test is opt-in. Set `EXCHANGE_TEST_DB_URL`, `EXCHANGE_TEST_DB_USER`, and `EXCHANGE_TEST_DB_PASSWORD` to a disposable PostgreSQL database where the test user can create schemas; then run `mvn test`. The integration test creates and drops its own randomly named schema with real SQL, verifying atomic persistence, idempotent replay, ledger reconciliation, and database constraints. Python tests validate generated workload, response validation and metrics.

`OrderBook` uses TreeMaps (best-price discovery, price-level insertion/removal), doubly linked FIFO queues and a HashMap (constant-time order-ID lookup). Cancel unlinks in constant time; removing an empty level costs O(log P). Incoming crossing orders perform a read-only preflight, then matching and settlement. SPSC slots are preallocated and safely handed over via volatile cursors.

## 8. Deliberate limitations

Single asset and matching thread, one connected client at a time. Localhost only, no authentication, real money, deposits/withdrawals, multi-asset routing, or web-to-Java bridge. PostgreSQL persists **completed trades and settled balances**, not the open order book or reservations. On restart, balances load from the reconciled database, but the book is empty; unmatched orders must be resubmitted. An abrupt process loss can discard uncommitted events. If the database is unavailable, the worker retries, the buffer fills, and additional crossing orders are rejected; failure to drain on shutdown is reported. No external writers may change account balances while the engine runs. These are explicit educational tradeoffs rather than production guarantees.
