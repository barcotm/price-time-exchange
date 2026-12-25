package com.engine;
import com.engine.buffer.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
/** Small executable examples of the matching invariants. */
class OrderBookTest {
    @Test void makerPriceAndFifo() {
        List<Trade> trades = new ArrayList<>(); OrderBook book = new OrderBook(trades::add);
        book.submit(new Order(1, 1, Side.SELL, 100, 5));
        book.submit(new Order(2, 2, Side.SELL, 100, 5));
        assertEquals(7, book.submit(new Order(3, 3, Side.BUY, 105, 7)));
        assertEquals(1, trades.get(0).makerOrderId());
        assertEquals(100, trades.get(0).price());
        assertEquals(2, trades.get(1).quantity());
        assertTrue(book.cancel(2)); assertFalse(book.cancel(2));
    }
    @Test void remainderRests() {
        OrderBook book = new OrderBook(trade -> {});
        book.submit(new Order(1, 1, Side.SELL, 100, 3));
        assertEquals(3, book.submit(new Order(2, 2, Side.BUY, 100, 5)));
        assertTrue(book.contains(2)); assertTrue(book.cancel(2));
    }
    @Test void ringFullAndCommitRelease() {
        RingBuffer ring = new RingBuffer(2);
        ring.nextPublishSlot().price = 100; ring.publish();
        ring.nextPublishSlot().price = 101; ring.publish();
        assertNull(ring.nextPublishSlot()); assertEquals(100, ring.poll().price);
        assertEquals(101, ring.poll(1).price);
        ring.markConsumed(2); assertNotNull(ring.nextPublishSlot());
    }
}
