package com.engine;
/** Intrusive links make removal constant-time once the ID map finds this node. */
public final class OrderNode {
    public final Order order; // null only for the two sentinels
    public OrderNode previous, next;
    public PriceLevel level;
    public OrderNode(Order order) { this.order = order; }
}
