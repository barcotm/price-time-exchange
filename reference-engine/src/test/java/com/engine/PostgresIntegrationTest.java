package com.engine;

import com.engine.buffer.RingBuffer;
import com.engine.persistence.PostgresPersistenceWorker;
import com.zaxxer.hikari.*;
import org.junit.jupiter.api.Test;
import java.nio.file.*;
import java.sql.*;
import java.util.*;
import java.util.concurrent.TimeUnit;
import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

/** Opt-in database integration test. Creates and drops ONLY a uniquely named test schema. */
class PostgresIntegrationTest {
    @Test void atomicLedgerRetryReconciliationAndDatabaseGuards() throws Exception {
        String url = System.getenv("EXCHANGE_TEST_DB_URL");
        assumeTrue(url != null && !url.isBlank(), "Set EXCHANGE_TEST_DB_URL for PostgreSQL integration");
        HikariConfig config = new HikariConfig();
        config.setJdbcUrl(url);
        config.setUsername(System.getenv().getOrDefault("EXCHANGE_TEST_DB_USER","postgres"));
        config.setPassword(System.getenv().getOrDefault("EXCHANGE_TEST_DB_PASSWORD",""));
        config.setMaximumPoolSize(2);
        String schema = "test_" + UUID.randomUUID().toString().replace("-", "");
        try (HikariDataSource admin = new HikariDataSource(config);
             Connection connection = admin.getConnection(); Statement sql = connection.createStatement()) {
            sql.execute("CREATE SCHEMA " + schema);
            try {
                HikariConfig scoped = new HikariConfig();
                config.copyStateTo(scoped); scoped.setSchema(schema);
                try (HikariDataSource pool = new HikariDataSource(scoped)) {
                    try (Connection c = pool.getConnection(); Statement s = c.createStatement()) {
                        s.execute(Files.readString(Path.of("schema.sql")));
                        s.execute(Files.readString(Path.of("seed.sql")));
                    }
                    Trade first = new Trade("session:1",1,2,1,2,100,5);
                    Trade second = new Trade("session:2",3,4,2,1,110,2);
                    // Exercise the asynchronous path, including shutdown drain.
                    RingBuffer ring = new RingBuffer(8);
                    ring.nextPublishSlot().set(first); ring.publish();
                    ring.nextPublishSlot().set(second); ring.publish();
                    PostgresPersistenceWorker worker = new PostgresPersistenceWorker(ring,pool);
                    Thread thread = new Thread(worker); thread.setDaemon(true); thread.start();
                    worker.requestStop(); thread.join(TimeUnit.SECONDS.toMillis(10));
                    assertFalse(thread.isAlive()); assertEquals(8, ring.available());
                    // Simulate a lost commit response: replay must not duplicate trades or balances.
                    PostgresPersistenceWorker.persistBatch(pool,List.of(first,second));
                    try (Connection c = pool.getConnection(); Statement s = c.createStatement()) {
                        assertEquals(2, scalar(s,"SELECT count(*) FROM trades"));
                        assertEquals(8, scalar(s,"SELECT count(*) FROM journal_entries"));
                        assertEquals(0, scalar(s,"SELECT count(*) FROM trade_journal_audit WHERE NOT balanced"));
                        assertEquals(0, scalar(s,"SELECT count(*) FROM account_reconciliation WHERE NOT reconciled"));
                        assertEquals(999999999720L, scalar(s,"SELECT balance FROM accounts WHERE id=1"));
                        assertEquals(100000003L, scalar(s,"SELECT position FROM accounts WHERE id=1"));
                    }
                    // The second trade fails; even the valid first trade in that batch must roll back.
                    Trade valid = new Trade("session:3",5,6,1,2,99,1);
                    Trade invalid = new Trade("session:4",7,8,1,999,99,1);
                    assertThrows(SQLException.class, () -> PostgresPersistenceWorker.persistBatch(pool,List.of(valid,invalid)));
                    try (Connection c = pool.getConnection(); Statement s = c.createStatement()) {
                        assertEquals(2, scalar(s,"SELECT count(*) FROM trades"));
                        assertEquals(8, scalar(s,"SELECT count(*) FROM journal_entries"));
                        assertEquals(0, scalar(s,"SELECT count(*) FROM account_reconciliation WHERE NOT reconciled"));
                        // Database refuses a trade without its four matching journal legs.
                        assertThrows(SQLException.class, () -> s.executeUpdate(
                            "INSERT INTO trades(event_id,maker_order_id,taker_order_id,buyer_id,seller_id,price,quantity) " +
                            "VALUES ('incomplete',9,10,1,2,20,1)"));
                        assertThrows(SQLException.class, () -> s.executeUpdate("DELETE FROM journal_entries"));
                    }
                }
            } finally { sql.execute("DROP SCHEMA " + schema + " CASCADE"); }
        }
    }

    private static long scalar(Statement s, String query) throws SQLException {
        try (ResultSet r=s.executeQuery(query)) { assertTrue(r.next()); return r.getLong(1); }
    }
}
