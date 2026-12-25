package com.engine.persistence;

import com.engine.Trade;
import com.engine.buffer.*;
import javax.sql.DataSource;
import java.sql.*;
import java.util.*;
import java.util.concurrent.locks.LockSupport;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Trade-only persistence. Balanced journal entries are NOT implemented. */
public final class PostgresPersistenceWorker implements Runnable {
    private static final Logger LOG = LoggerFactory.getLogger(PostgresPersistenceWorker.class);
    private final RingBuffer ring;
    private final DataSource dataSource;
    private volatile boolean stopping;
    public PostgresPersistenceWorker(RingBuffer ring, DataSource dataSource) {
        this.ring = ring; this.dataSource = dataSource;
    }
    /** Stop the producer first, request stop, then join this worker to drain. */
    public void requestStop() { stopping = true; }
    @Override public void run() {
        List<Trade> batch = new ArrayList<>(500);
        long batchStarted = 0;
        while (!stopping || ring.poll() != null || !batch.isEmpty()) {
            TradeEvent event = ring.poll(batch.size());
            if (event != null && batch.size() < 500) {
                if (batch.isEmpty()) batchStarted = System.nanoTime();
                batch.add(event.snapshot()); // copy; do not release the ring slot yet
            }
            boolean due = !batch.isEmpty() && (batch.size() == 500 || stopping
                || System.nanoTime() - batchStarted >= 10_000_000L);
            if (due && flush(batch)) {
                ring.markConsumed(batch.size()); // after COMMIT, never before
                batch.clear();
            } else if (event == null || due) LockSupport.parkNanos(1_000_000L);
        }
        // Persistent SQL failure intentionally prevents a clean drain: no silent data loss.
    }
    private boolean flush(List<Trade> batch) {
        try (Connection connection = dataSource.getConnection()) {
            connection.setAutoCommit(false);
            try (PreparedStatement statement = connection.prepareStatement(
                "INSERT INTO trades (maker_order_id,taker_order_id,buyer_id,seller_id,price,quantity) VALUES (?,?,?,?,?,?)")) {
                for (Trade trade : batch) {
                    statement.setLong(1, trade.makerOrderId()); statement.setLong(2, trade.takerOrderId());
                    statement.setLong(3, trade.buyerId()); statement.setLong(4, trade.sellerId());
                    statement.setLong(5, trade.price()); statement.setLong(6, trade.quantity());
                    statement.addBatch();
                }
                statement.executeBatch(); connection.commit(); return true;
            } catch (SQLException error) {
                try { connection.rollback(); } catch (SQLException rollback) { error.addSuppressed(rollback); }
                LOG.error("Batch retained after SQL failure", error); return false;
            }
        } catch (SQLException error) { LOG.error("Connection failed; batch retained", error); return false; }
        // A lost commit acknowledgement can cause duplicate retries. Exactly-once needs
        // a durable event ID + unique constraint; this reference does not claim it.
    }
}
