package com.engine.persistence;

import com.engine.Trade;
import com.engine.buffer.*;
import javax.sql.DataSource;
import java.sql.*;
import java.util.*;
import java.util.concurrent.locks.LockSupport;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * One background consumer. Each database transaction writes execution rows,
 * four balanced journal legs and both account updates. Nothing is released
 * from the ring before the transaction commits.
 */
public final class PostgresPersistenceWorker implements Runnable {
    private static final Logger LOG = LoggerFactory.getLogger(PostgresPersistenceWorker.class);
    private static final int BATCH_SIZE = 500;
    private final RingBuffer ring;
    private final DataSource dataSource;
    private volatile boolean stopping;

    public PostgresPersistenceWorker(RingBuffer ring, DataSource dataSource) {
        this.ring = ring; this.dataSource = dataSource;
    }
    /** Stop the producer first; this then drains every queued event. */
    public void requestStop() { stopping = true; }

    @Override public void run() {
        List<Trade> batch = new ArrayList<>(BATCH_SIZE);
        long batchStarted = 0;
        long retryDelay = 10_000_000L; // exponential backoff, capped at 1 second
        while (!stopping || ring.poll() != null || !batch.isEmpty()) {
            TradeEvent event = batch.size() < BATCH_SIZE ? ring.poll(batch.size()) : null;
            if (event != null) {
                if (batch.isEmpty()) batchStarted = System.nanoTime();
                batch.add(event.snapshot()); // keep identity stable if the transaction retries
            }
            boolean due = !batch.isEmpty() && (batch.size() == BATCH_SIZE || stopping
                || System.nanoTime() - batchStarted >= 10_000_000L);
            if (due) {
                try {
                    persistBatch(dataSource, batch);
                    ring.markConsumed(batch.size()); // commit returned successfully
                    batch.clear();
                    retryDelay = 10_000_000L;
                } catch (SQLException error) {
                    LOG.error("Database write failed; {} trades retained for retry", batch.size(), error);
                    LockSupport.parkNanos(retryDelay);
                    retryDelay = Math.min(retryDelay * 2, 1_000_000_000L);
                }
            } else if (event == null) LockSupport.parkNanos(1_000_000L);
        }
    }

    /**
     * Transactional unit, also exercised by the PostgreSQL integration test.
     * Unique event_id makes a repeat of an already committed execution a no-op.
     */
    public static void persistBatch(DataSource dataSource, List<Trade> batch) throws SQLException {
        try (Connection connection = dataSource.getConnection()) {
            connection.setAutoCommit(false);
            try (PreparedStatement insert = connection.prepareStatement(
                    "INSERT INTO trades (event_id,maker_order_id,taker_order_id,buyer_id,seller_id,price,quantity) " +
                    "VALUES (?,?,?,?,?,?,?) ON CONFLICT (event_id) DO NOTHING RETURNING id");
                 PreparedStatement existing = connection.prepareStatement(
                    "SELECT maker_order_id,taker_order_id,buyer_id,seller_id,price,quantity FROM trades WHERE event_id=?");
                 PreparedStatement journal = connection.prepareStatement(
                    "INSERT INTO journal_entries (trade_id,account_id,asset,amount) VALUES (?,?,?,?)");
                 PreparedStatement update = connection.prepareStatement(
                    "UPDATE accounts SET balance=balance+?, position=position+? WHERE id=?")) {
                for (Trade trade : batch) {
                    insert.setString(1, trade.eventId());
                    insert.setLong(2, trade.makerOrderId()); insert.setLong(3, trade.takerOrderId());
                    insert.setLong(4, trade.buyerId()); insert.setLong(5, trade.sellerId());
                    insert.setLong(6, trade.price()); insert.setLong(7, trade.quantity());
                    long id;
                    try (ResultSet rows = insert.executeQuery()) {
                        if (rows.next()) id = rows.getLong(1);
                        else {
                            // A lost commit response can cause retry; verify the payload before skipping.
                            verifyDuplicate(existing, trade);
                            continue;
                        }
                    }
                    long cash = trade.notional(), quantity = trade.quantity();
                    addLeg(journal, id, trade.buyerId(), "CASH", -cash);
                    addLeg(journal, id, trade.sellerId(), "CASH", cash);
                    addLeg(journal, id, trade.buyerId(), "ASSET", quantity);
                    addLeg(journal, id, trade.sellerId(), "ASSET", -quantity);
                    applyBalance(update, trade.buyerId(), -cash, quantity);
                    applyBalance(update, trade.sellerId(), cash, -quantity);
                }
                journal.executeBatch();
                connection.commit(); // deferred database checks verify the four entries
            } catch (SQLException | RuntimeException error) {
                try { connection.rollback(); } catch (SQLException rollback) { error.addSuppressed(rollback); }
                throw error;
            }
        }
    }

    private static void addLeg(PreparedStatement statement, long trade, long account, String asset, long amount)
            throws SQLException {
        statement.setLong(1, trade); statement.setLong(2, account);
        statement.setString(3, asset); statement.setLong(4, amount); statement.addBatch();
    }
    private static void applyBalance(PreparedStatement statement, long account, long cash, long quantity)
            throws SQLException {
        statement.setLong(1, cash); statement.setLong(2, quantity); statement.setLong(3, account);
        if (statement.executeUpdate() != 1) throw new SQLException("Missing account: " + account);
    }
    private static void verifyDuplicate(PreparedStatement statement, Trade trade) throws SQLException {
        statement.setString(1, trade.eventId());
        try (ResultSet r = statement.executeQuery()) {
            if (!r.next() || r.getLong(1) != trade.makerOrderId() || r.getLong(2) != trade.takerOrderId()
                || r.getLong(3) != trade.buyerId() || r.getLong(4) != trade.sellerId()
                || r.getLong(5) != trade.price() || r.getLong(6) != trade.quantity())
                throw new SQLException("Conflicting payload for trade event " + trade.eventId());
        }
    }
}
