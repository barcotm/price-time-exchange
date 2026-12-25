package com.engine;

import com.engine.buffer.*;
import com.engine.persistence.PostgresPersistenceWorker;
import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.sql.*;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Educational, loopback-only TCP server. One client at a time preserves a single
 * matching-thread owner. In PostgreSQL mode, a worker persists executions asynchronously.
 */
public final class Main {
    public static void main(String[] args) throws Exception {
        int port = args.length > 0 ? Integer.parseInt(args[0]) : 9999;
        String mode = args.length > 1 ? args[1] : "--memory";
        if (port < 1 || port > 65535 || args.length > 2 ||
                (!mode.equals("--memory") && !mode.equals("--postgres")))
            throw new IllegalArgumentException("Usage: java -jar matching-engine.jar [port] [--memory|--postgres]");

        if (mode.equals("--memory")) {
            // No abandoned buffer in memory mode; ledger still enforces cash and inventory.
            serve(port, new OrderBook(trade -> {}, AccountLedger.demoAccounts()), null, null);
        } else {
            try (HikariDataSource pool = database();
                 Connection lock = pool.getConnection()) {
                // One engine instance owns this database/account snapshot at a time.
                try (Statement s = lock.createStatement();
                     ResultSet r = s.executeQuery("SELECT pg_try_advisory_lock(67190463)")) {
                    if (!r.next() || !r.getBoolean(1)) throw new SQLException("Another engine owns this database");
                }
                AccountLedger ledger = loadAccounts(lock);
                RingBuffer ring = new RingBuffer(65536);
                PostgresPersistenceWorker worker = new PostgresPersistenceWorker(ring, pool);
                OrderBook book = new OrderBook(trade -> {
                    TradeEvent slot = ring.nextPublishSlot();
                    if (slot == null) throw new IllegalStateException("Preflight capacity invariant failed");
                    slot.set(trade); ring.publish();
                }, ledger);
                serve(port, book, ring, worker);
            }
        }
    }

    private static HikariDataSource database() {
        HikariConfig config = new HikariConfig();
        // Credentials stay on the server and out of the browser/repository.
        config.setJdbcUrl(requiredEnv("EXCHANGE_DB_URL"));
        config.setUsername(requiredEnv("EXCHANGE_DB_USER"));
        config.setPassword(System.getenv().getOrDefault("EXCHANGE_DB_PASSWORD", ""));
        config.setDriverClassName("org.postgresql.Driver");
        config.setMaximumPoolSize(3);
        config.setMinimumIdle(0);
        config.setConnectionTimeout(3000);
        config.addDataSourceProperty("socketTimeout", "5");
        return new HikariDataSource(config);
    }
    private static String requiredEnv(String key) {
        String value = System.getenv(key);
        if (value == null || value.isBlank()) throw new IllegalArgumentException("Set " + key);
        return value;
    }
    private static AccountLedger loadAccounts(Connection connection) throws SQLException {
        AccountLedger ledger = new AccountLedger();
        // Refuse to trade from an inconsistent account database.
        try (Statement s = connection.createStatement();
             ResultSet r = s.executeQuery("SELECT id,balance,position,reconciled FROM account_reconciliation")) {
            int count = 0;
            while (r.next()) {
                if (!r.getBoolean(4)) throw new SQLException("Account ledger does not reconcile: " + r.getLong(1));
                ledger.addAccount(r.getLong(1), r.getLong(2), r.getLong(3)); count++;
            }
            if (count == 0) throw new SQLException("No accounts; apply schema.sql and seed.sql first");
        }
        return ledger;
    }

    private static void serve(int port, OrderBook book, RingBuffer ring, PostgresPersistenceWorker worker)
            throws Exception {
        ProtocolHandler protocol = new ProtocolHandler(book, ring);
        AtomicBoolean stopping = new AtomicBoolean();
        AtomicReference<Socket> active = new AtomicReference<>();
        CountDownLatch finished = new CountDownLatch(1);
        try (ServerSocket server = new ServerSocket()) {
            server.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), port));
            Thread consumer = worker == null ? null : new Thread(worker, "trade-ledger-writer");
            if (consumer != null) consumer.setDaemon(true);
            Thread shutdown = new Thread(() -> {
                stopping.set(true);
                close(server); close(active.get());
                try {
                    if (!finished.await(20, TimeUnit.SECONDS))
                        System.err.println("Shutdown timed out: database may contain only committed trades.");
                } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            }, "exchange-shutdown");
            Runtime.getRuntime().addShutdownHook(shutdown);
            if (consumer != null) consumer.start();
            System.out.println("Engine listening on 127.0.0.1:" + port +
                (worker == null ? " (memory only)" : " (PostgreSQL ledger)"));
            try {
                while (!stopping.get()) {
                    try (Socket client = server.accept()) {
                        active.set(client);
                        if (stopping.get()) break;
                        client.setTcpNoDelay(true);
                        client.setSoTimeout(30000); // an idle client cannot monopolize the sole owner forever
                        BufferedReader reader = new BufferedReader(new InputStreamReader(client.getInputStream(), StandardCharsets.UTF_8));
                        BufferedWriter writer = new BufferedWriter(new OutputStreamWriter(client.getOutputStream(), StandardCharsets.UTF_8));
                        String request;
                        while (!stopping.get() && (request = readRequest(reader)) != null) {
                            String response = request.length() > 1024 ? "REJECT,0,REQUEST_TOO_LONG" : protocol.handle(request);
                            writer.write(response); writer.newLine(); writer.flush();
                            if (request.length() > 1024) break; // reject and close, rather than allocate unbounded memory
                        }
                    } catch (IOException error) {
                        if (!stopping.get()) System.err.println("Client/server I/O: " + error.getMessage());
                        if (server.isClosed()) break;
                    } finally { active.set(null); }
                }
            } finally {
                try {
                    if (worker != null) {
                        worker.requestStop();
                        consumer.join(15000);
                        if (consumer.isAlive() || ring.pending() != 0)
                            throw new IOException("Ledger drain failed; " + ring.pending() + " uncommitted events may be lost");
                        System.out.println("All queued trades committed.");
                    }
                } finally {
                    finished.countDown();
                    try { Runtime.getRuntime().removeShutdownHook(shutdown); }
                    catch (IllegalStateException ignored) { /* JVM already shutting down */ }
                }
            }
        }
    }

    private static String readRequest(BufferedReader reader) throws IOException {
        StringBuilder line = new StringBuilder(128);
        int c;
        while ((c = reader.read()) != -1) {
            if (c == '\n') return line.toString().replaceFirst("\\r$", "");
            line.append((char)c);
            if (line.length() > 1024) return line.toString();
        }
        return null; // incomplete requests are not processed
    }
    private static void close(Closeable socket) {
        if (socket != null) try { socket.close(); } catch (IOException ignored) { }
    }
}
