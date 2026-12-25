package com.engine;
import com.engine.buffer.RingBuffer;
/** Strict newline-delimited CSV. Every request gets one line echoing its ID. */
public final class ProtocolHandler {
    private final OrderBook book;
    private final RingBuffer ring;
    public ProtocolHandler(OrderBook book, RingBuffer ring) { this.book = book; this.ring = ring; }
    public String handle(String line) {
        String[] fields = line.split(",", -1);
        String echoedId = fields.length > 1 ? fields[1] : "0";
        try {
            long id = Long.parseLong(echoedId);
            if (id <= 0) throw new IllegalArgumentException("INVALID_ID");
            if (fields[0].equals("CANCEL") && fields.length == 2)
                return book.cancel(id) ? "OK,CANCEL," + id : "REJECT," + id + ",NOT_FOUND";
            if (!fields[0].equals("LIMIT") || fields.length != 6)
                throw new IllegalArgumentException("MALFORMED_REQUEST");
            Order order = new Order(id, Long.parseLong(fields[2]), Side.valueOf(fields[3]),
                Long.parseLong(fields[4]), Long.parseLong(fields[5]));
            if (book.contains(id)) throw new IllegalArgumentException("DUPLICATE_ID");
            if (book.requiredEvents(order) > ring.available())
                return "REJECT," + id + ",BUFFER_FULL";
            long filled = book.submit(order);
            return filled > 0 ? "OK,FILL," + id + "," + filled : "OK,REST," + id;
        } catch (ArithmeticException error) { return "REJECT," + echoedId + ",VOLUME_OVERFLOW"; }
        catch (IllegalArgumentException error) { return "REJECT," + echoedId + ",INVALID_REQUEST"; }
    }
}
