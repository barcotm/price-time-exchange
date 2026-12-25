package com.engine;

import com.engine.buffer.RingBuffer;
import java.util.Set;

/** One newline-delimited CSV response per valid-size request. */
public final class ProtocolHandler {
    private static final Set<String> REASONS = Set.of("INVALID_ORDER", "INVALID_ID", "DUPLICATE_ID",
        "UNKNOWN_ACCOUNT", "INSUFFICIENT_CASH", "INSUFFICIENT_ASSET", "SELF_TRADE",
        "LEDGER_DISABLED", "MALFORMED_REQUEST");
    private final OrderBook book;
    private final RingBuffer ring; // null only in explicitly selected in-memory mode
    public ProtocolHandler(OrderBook book, RingBuffer ring) { this.book = book; this.ring = ring; }

    public String handle(String line) {
        String[] fields = line.split(",", -1);
        String echoedId = fields.length > 1 && fields[1].matches("[1-9][0-9]{0,18}") ? fields[1] : "0";
        try {
            long id = Long.parseLong(echoedId);
            if (id <= 0) throw new IllegalArgumentException("INVALID_ID");
            if (fields[0].equals("CANCEL") && fields.length == 2)
                return book.cancel(id) ? "OK,CANCEL," + id : "REJECT," + id + ",NOT_FOUND";
            if (fields[0].equals("ACCOUNT") && fields.length == 2) {
                AccountLedger.Balance b = book.balance(id);
                return "OK,ACCOUNT," + id + "," + b.cash() + "," + b.cashReserved() + "," +
                    b.position() + "," + b.positionReserved();
            }
            if (!fields[0].equals("LIMIT") || fields.length != 6)
                throw new IllegalArgumentException("MALFORMED_REQUEST");
            Order order = new Order(id, Long.parseLong(fields[2]), Side.valueOf(fields[3]),
                Long.parseLong(fields[4]), Long.parseLong(fields[5]));
            int needed = book.requiredEvents(order);
            if (ring != null && needed > ring.available()) return "REJECT," + id + ",BUFFER_FULL";
            long filled = book.submitValidated(order);
            return filled > 0 ? "OK,FILL," + id + "," + filled : "OK,REST," + id;
        } catch (ArithmeticException error) {
            return "REJECT," + echoedId + ",ARITHMETIC_OVERFLOW";
        } catch (IllegalArgumentException error) {
            String reason = error.getMessage();
            return "REJECT," + echoedId + "," + (reason != null && REASONS.contains(reason) ? reason : "INVALID_REQUEST");
        }
    }
}
