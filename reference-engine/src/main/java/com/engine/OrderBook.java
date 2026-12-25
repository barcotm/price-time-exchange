package com.engine;

import java.util.*;
import java.util.function.Consumer;

/** Single-thread-owned order book: no locks on the matching path. */
public final class OrderBook {
    private final TreeMap<Long, PriceLevel> bids = new TreeMap<>(Comparator.reverseOrder());
    private final TreeMap<Long, PriceLevel> asks = new TreeMap<>();
    private final HashMap<Long, OrderNode> orders = new HashMap<>();
    private final Consumer<Trade> tradeSink;
    private final AccountLedger ledger;
    // A new session ID prevents collisions after restart; the sequence preserves fill identity.
    private final String sessionId = UUID.randomUUID().toString();
    private long tradeSequence;

    public OrderBook(Consumer<Trade> tradeSink) { this(tradeSink, null); }
    public OrderBook(Consumer<Trade> tradeSink, AccountLedger ledger) {
        this.tradeSink = Objects.requireNonNull(tradeSink); this.ledger = ledger;
    }
    private TreeMap<Long, PriceLevel> own(Side side) { return side == Side.BUY ? bids : asks; }
    private TreeMap<Long, PriceLevel> opposite(Side side) { return side == Side.BUY ? asks : bids; }
    private boolean crosses(Order order, long price) {
        return order.side == Side.BUY ? order.price >= price : order.price <= price;
    }
    public boolean contains(long id) { return orders.containsKey(id); }
    public AccountLedger.Balance balance(long id) {
        if (ledger == null) throw new IllegalArgumentException("LEDGER_DISABLED");
        return ledger.balance(id);
    }

    /** Read-only preflight: check duplicates, balances, self-trades, volume and ring demand. */
    public int requiredEvents(Order incoming) {
        if (contains(incoming.id)) throw new IllegalArgumentException("DUPLICATE_ID");
        if (ledger != null) ledger.checkReservation(incoming);
        long remaining = incoming.remaining; int count = 0;
        outer: for (PriceLevel level : opposite(incoming.side).values()) {
            if (!crosses(incoming, level.price)) break;
            for (OrderNode node = level.first(); node != null; node = level.next(node)) {
                if (node.order.userId == incoming.userId)
                    throw new IllegalArgumentException("SELF_TRADE");
                remaining -= Math.min(remaining, node.order.remaining);
                count = Math.incrementExact(count);
                if (remaining == 0) break outer;
            }
        }
        PriceLevel existing = own(incoming.side).get(incoming.price);
        if (existing != null) Math.addExact(existing.volume, remaining);
        return count;
    }

    /** Public standalone entry point also validates before modifying the book. */
    public long submit(Order incoming) {
        requiredEvents(incoming);
        return submitValidated(incoming);
    }

    /** Called only by the single-owner protocol after checking event capacity. */
    long submitValidated(Order incoming) {
        if (ledger != null) ledger.reserve(incoming);
        long original = incoming.remaining;
        TreeMap<Long, PriceLevel> opposite = opposite(incoming.side);
        // Best opposite price first; the head at that price is the oldest order.
        while (incoming.remaining > 0 && !opposite.isEmpty()) {
            PriceLevel level = opposite.firstEntry().getValue();
            if (!crosses(incoming, level.price)) break;
            OrderNode maker = level.first();
            long quantity = Math.min(incoming.remaining, maker.order.remaining);
            Order buy = incoming.side == Side.BUY ? incoming : maker.order;
            Order sell = incoming.side == Side.SELL ? incoming : maker.order;
            if (ledger != null) ledger.settle(buy, sell, level.price, quantity);
            Trade trade = new Trade(sessionId + ":" + (++tradeSequence), maker.order.id, incoming.id,
                buy.userId, sell.userId, level.price, quantity);
            // The producer reserved enough ring capacity before mutating anything.
            tradeSink.accept(trade);
            incoming.remaining -= quantity; maker.order.remaining -= quantity; level.volume -= quantity;
            if (maker.order.remaining == 0) { level.remove(maker); orders.remove(maker.order.id); }
            if (level.isEmpty()) opposite.remove(level.price);
        }
        if (incoming.remaining > 0) {
            PriceLevel level = own(incoming.side).computeIfAbsent(incoming.price, PriceLevel::new);
            orders.put(incoming.id, level.append(incoming));
        }
        return original - incoming.remaining;
    }

    /** ID lookup and unlink are O(1); deleting an empty price is O(log P). */
    public boolean cancel(long id) {
        OrderNode node = orders.remove(id);
        if (node == null) return false;
        if (ledger != null) ledger.release(node.order, node.order.remaining);
        node.level.remove(node);
        if (node.level.isEmpty()) own(node.order.side).remove(node.level.price);
        return true;
    }
}
