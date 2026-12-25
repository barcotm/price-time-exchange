package com.engine;

import com.engine.buffer.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;

/** Minimal single-owner TCP server. Persistence worker is NOT started here. */
public final class Main {
    public static void main(String[] args) throws IOException {
        int port = args.length > 0 ? Integer.parseInt(args[0]) : 9999;
        RingBuffer ring = new RingBuffer(65536);
        OrderBook book = new OrderBook(trade -> {
            TradeEvent slot = ring.nextPublishSlot();
            if (slot == null) throw new IllegalStateException("Preflight capacity invariant failed");
            slot.set(trade); ring.publish();
        });
        ProtocolHandler protocol = new ProtocolHandler(book, ring);
        // TODO: configure HikariDataSource, seed accounts, start persistence worker,
        // and stop producer before requesting worker shutdown and joining it.
        // Until then the ring eventually fills, and new crossing requests reject.
        try (ServerSocket server = new ServerSocket(port)) {
            System.out.println("Reference engine listening on " + port + " (persistence disconnected)");
            while (true) {
                // Serial clients preserve SPSC ownership; this is not a multi-client reactor.
                try (Socket client = server.accept()) {
                    client.setTcpNoDelay(true);
                    BufferedReader reader = new BufferedReader(new InputStreamReader(client.getInputStream(), StandardCharsets.UTF_8));
                    BufferedWriter writer = new BufferedWriter(new OutputStreamWriter(client.getOutputStream(), StandardCharsets.UTF_8));
                    String request;
                    while ((request = reader.readLine()) != null) {
                        writer.write(protocol.handle(request)); writer.newLine(); writer.flush();
                    }
                } catch (IOException disconnected) { System.err.println("Client disconnected: " + disconnected.getMessage()); }
            }
        }
    }
}
