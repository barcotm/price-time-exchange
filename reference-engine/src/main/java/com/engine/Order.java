package com.engine;
/** Prices and quantities are integer ticks, never binary floating-point money. */
public final class Order {
    public final long id, userId, price;
    public final Side side;
    public long remaining;
    public Order(long id, long userId, Side side, long price, long quantity) {
        if (id <= 0 || userId <= 0 || price <= 0 || quantity <= 0 || side == null)
            throw new IllegalArgumentException("INVALID_ORDER");
        this.id = id; this.userId = userId; this.side = side;
        this.price = price; this.remaining = quantity;
    }
}
