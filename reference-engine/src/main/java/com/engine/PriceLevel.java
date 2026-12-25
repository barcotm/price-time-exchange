package com.engine;
/** A FIFO queue for one price. Sentinels eliminate special-case end removal. */
public final class PriceLevel {
    public final long price;
    public long volume;
    private final OrderNode head = new OrderNode(null);
    private final OrderNode tail = new OrderNode(null);
    public PriceLevel(long price) {
        this.price = price; head.next = tail; tail.previous = head;
    }
    public boolean isEmpty() { return head.next == tail; }
    public OrderNode first() { return isEmpty() ? null : head.next; }
    public OrderNode next(OrderNode node) { return node.next == tail ? null : node.next; }
    public OrderNode append(Order order) {
        // Compute before linking: overflow must not leave a half-inserted order.
        long newVolume = Math.addExact(volume, order.remaining);
        OrderNode node = new OrderNode(order);
        node.level = this; node.previous = tail.previous; node.next = tail;
        tail.previous.next = node; tail.previous = node;
        volume = newVolume; return node;
    }
    public void remove(OrderNode node) {
        // A filled order has remaining=0; cancellation subtracts its remainder.
        volume -= node.order.remaining;
        node.previous.next = node.next; node.next.previous = node.previous;
        node.previous = null; node.next = null;
    }
}
