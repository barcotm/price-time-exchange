package com.engine;

import java.util.*;
import java.util.function.Consumer;

/** Single-thread-owned order book; no locks belong on this matching path. */
public final class OrderBook {
    private final TreeMap<Long, PriceLevel> bids = new TreeMap<>(Comparator.reverseOrder());
    private final TreeMap<Long, PriceLevel> asks = new TreeMap<>();
    private final HashMap<Long, OrderNode> orders = new HashMap<>();
    private final Consumer<Trade> tradeSink;
    public OrderBook(Consumer<Trade> tradeSink) { this.tradeSink = tradeSink; }
    private TreeMap<Long, PriceLevel> own(Side side) { return side == Side.BUY ? bids : asks; }
    private TreeMap<Long, PriceLevel> opposite(Side side) { return side == Side.BUY ? asks : bids; }
    private boolean crosses(Order order, long price) {
        return order.side == Side.BUY ? order.price >= price : order.price <= price;
    }
    public boolean contains(long id) { return orders.containsKey(id); }
    /** Reserve enough event capacity before matching; never partially reject on a full ring. */
    public int requiredEvents(Order incoming) {
        long remaining = incoming.remaining; int count = 0;
        for (PriceLevel level : opposite(incoming.side).values()) {
            if (!crosses(incoming, level.price)) break;
            for (OrderNode node = level.first(); node != null; node = level.next(node)) {
                remaining -= Math.min(remaining, node.order.remaining); count++;
                if (remaining == 0) return count;
            }
        }
        return count;
    }
    /** Returns total filled quantity. Any unfilled remainder joins the FIFO tail. */
    public long submit(Order incoming) {
        if (contains(incoming.id)) throw new IllegalArgumentException("DUPLICATE_ID");
        long original = incoming.remaining;
        TreeMap<Long, PriceLevel> opposite = opposite(incoming.side);
        // Validate remainder-level volume before mutating any maker.
        long projectedRemainder = original;
        for (PriceLevel level : opposite.values()) {
            if (!crosses(incoming, level.price)) break;
            projectedRemainder -= Math.min(projectedRemainder, level.volume);
            if (projectedRemainder == 0) break;
        }
        PriceLevel existing = own(incoming.side).get(incoming.price);
        if (existing != null) Math.addExact(existing.volume, projectedRemainder);
        while (incoming.remaining > 0 && !opposite.isEmpty()) {
            PriceLevel level = opposite.firstEntry().getValue();
            if (!crosses(incoming, level.price)) break;
            OrderNode maker = level.first();
            long quantity = Math.min(incoming.remaining, maker.order.remaining);
            long buyer = incoming.side == Side.BUY ? incoming.userId : maker.order.userId;
            long seller = incoming.side == Side.SELL ? incoming.userId : maker.order.userId;
            tradeSink.accept(new Trade(maker.order.id, incoming.id, buyer, seller, level.price, quantity));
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
        node.level.remove(node);
        if (node.level.isEmpty()) own(node.order.side).remove(node.level.price);
        return true;
    }
}
