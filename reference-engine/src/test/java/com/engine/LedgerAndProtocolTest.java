package com.engine;

import com.engine.buffer.*;
import org.junit.jupiter.api.Test;
import java.util.*;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;

class LedgerAndProtocolTest {
    @Test void reserveSettlePriceImprovementAndCancel() {
        AccountLedger ledger = new AccountLedger();
        ledger.addAccount(1, 1000, 0);
        ledger.addAccount(2, 0, 10);
        List<Trade> trades = new ArrayList<>();
        OrderBook book = new OrderBook(trades::add, ledger);
        ProtocolHandler protocol = new ProtocolHandler(book, null);
        assertEquals("OK,REST,1", protocol.handle("LIMIT,1,2,SELL,10,4"));
        assertEquals(new AccountLedger.Balance(0,0,10,4), ledger.balance(2));
        assertEquals("OK,FILL,2,4", protocol.handle("LIMIT,2,1,BUY,12,6"));
        // Paid 4 * 10; reserved 2 * 12 for the remainder. Price improvement is available.
        assertEquals(new AccountLedger.Balance(960,24,4,0), ledger.balance(1));
        assertEquals(new AccountLedger.Balance(40,0,6,0), ledger.balance(2));
        assertEquals("OK,ACCOUNT,1,960,24,4,0", protocol.handle("ACCOUNT,1"));
        assertEquals("OK,CANCEL,2", protocol.handle("CANCEL,2"));
        assertEquals(new AccountLedger.Balance(960,0,4,0), ledger.balance(1));
        assertEquals(40, trades.get(0).notional());
    }

    @Test void rejectsInsufficientResourcesAndSelfTradeBeforeAnyMutation() {
        AccountLedger ledger = new AccountLedger();
        ledger.addAccount(1, 100, 5);
        ledger.addAccount(2, 100, 5);
        ledger.addAccount(3, 100, 5);
        List<Trade> trades = new ArrayList<>();
        ProtocolHandler p = new ProtocolHandler(new OrderBook(trades::add, ledger), null);
        assertEquals("REJECT,1,INSUFFICIENT_CASH", p.handle("LIMIT,1,1,BUY,11,10"));
        assertEquals("REJECT,2,INSUFFICIENT_ASSET", p.handle("LIMIT,2,1,SELL,10,6"));
        assertEquals("REJECT,3,UNKNOWN_ACCOUNT", p.handle("LIMIT,3,9,BUY,10,1"));
        assertEquals("OK,REST,4", p.handle("LIMIT,4,2,SELL,9,1"));
        assertEquals("OK,REST,5", p.handle("LIMIT,5,1,SELL,10,1"));
        assertEquals("REJECT,6,SELF_TRADE", p.handle("LIMIT,6,1,BUY,10,2"));
        assertTrue(trades.isEmpty(), "even the better-priced maker must remain untouched");
        assertEquals(new AccountLedger.Balance(100,0,5,1), ledger.balance(1));
        assertEquals("OK,FILL,7,1", p.handle("LIMIT,7,3,BUY,9,1"));
        assertEquals("REJECT,5,DUPLICATE_ID", p.handle("LIMIT,5,2,SELL,11,1"));
        assertEquals("REJECT,8,ARITHMETIC_OVERFLOW", p.handle("LIMIT,8,1,BUY,9223372036854775807,2"));
        assertEquals("REJECT,0,INVALID_ID", p.handle("LIMIT,nope,1,BUY,10,1"));
        assertEquals("REJECT,10,MALFORMED_REQUEST", p.handle("LIMIT,10,1"));
    }

    @Test void bestPriceThenFifoOnSellAgainstMultipleBuyLevels() {
        List<Trade> fills = new ArrayList<>();
        OrderBook book = new OrderBook(fills::add);
        book.submit(new Order(1,1,Side.BUY,100,3));
        book.submit(new Order(2,1,Side.BUY,105,2));
        book.submit(new Order(3,2,Side.BUY,105,4));
        assertEquals(7, book.submit(new Order(4,3,Side.SELL,99,7)));
        assertEquals(List.of(2L,3L,1L), fills.stream().map(Trade::makerOrderId).toList());
        assertEquals(List.of(105L,105L,100L), fills.stream().map(Trade::price).toList());
        assertEquals(List.of(2L,4L,1L), fills.stream().map(Trade::quantity).toList());
        assertEquals(3, fills.stream().map(Trade::eventId).distinct().count());
        assertTrue(book.cancel(1)); assertFalse(book.contains(2));
    }

    @Test void fullRingRejectsWholeOrderWithoutReservingOrMatching() {
        AccountLedger ledger = AccountLedger.demoAccounts();
        RingBuffer ring = new RingBuffer(2);
        OrderBook book = new OrderBook(t -> { ring.nextPublishSlot().set(t); ring.publish(); }, ledger);
        ProtocolHandler p = new ProtocolHandler(book, ring);
        for (int i=1; i<=3; i++) assertEquals("OK,REST,"+i, p.handle("LIMIT,"+i+",2,SELL,10,1"));
        AccountLedger.Balance initial = book.balance(1);
        assertEquals("REJECT,4,BUFFER_FULL", p.handle("LIMIT,4,1,BUY,10,3"));
        assertEquals(initial, book.balance(1)); assertEquals(2, ring.available());
        assertTrue(book.contains(1)); assertTrue(book.contains(2)); assertTrue(book.contains(3));
        assertEquals("OK,FILL,5,2", p.handle("LIMIT,5,1,BUY,10,2"));
        assertEquals("REJECT,6,BUFFER_FULL", p.handle("LIMIT,6,1,BUY,10,1"));
        assertNull(ring.poll(2));
        ring.markConsumed(2);
        assertEquals("OK,FILL,6,1", p.handle("LIMIT,6,1,BUY,10,1"));
    }

    @Test void ringTransfersPublishedEventsInOrderAcrossManyWraparounds() throws Exception {
        RingBuffer ring = new RingBuffer(64);
        int count = 100_000;
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<?> producer = pool.submit(() -> {
                for (int i=1; i<=count; i++) {
                    TradeEvent slot;
                    while ((slot = ring.nextPublishSlot()) == null) {
                        if (Thread.currentThread().isInterrupted()) return;
                        Thread.onSpinWait();
                    }
                    slot.price = i; slot.quantity = 2L*i; ring.publish();
                }
            });
            Future<?> consumer = pool.submit(() -> {
                for (int i=1; i<=count; i++) {
                    TradeEvent slot;
                    while ((slot = ring.poll()) == null) {
                        if (Thread.currentThread().isInterrupted()) return;
                        Thread.onSpinWait();
                    }
                    assertEquals(i, slot.price); assertEquals(2L*i, slot.quantity);
                    ring.markConsumed();
                }
            });
            producer.get(10, TimeUnit.SECONDS); consumer.get(10, TimeUnit.SECONDS);
            assertEquals(64, ring.available());
        } finally { pool.shutdownNow(); }
    }
}
