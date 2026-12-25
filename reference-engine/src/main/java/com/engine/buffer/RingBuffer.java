package com.engine.buffer;
/** Exactly one producer and one consumer. Volatile writes publish slot contents. */
public final class RingBuffer {
    private final TradeEvent[] slots;
    private final int mask;
    private volatile long written, consumed;
    public RingBuffer(int capacity) {
        if (capacity < 2 || (capacity & (capacity - 1)) != 0)
            throw new IllegalArgumentException("Capacity must be a power of two");
        slots = new TradeEvent[capacity]; mask = capacity - 1;
        for (int i = 0; i < capacity; i++) slots[i] = new TradeEvent();
    }
    public int available() { return slots.length - (int)(written - consumed); }
    /** Producer-side occupancy, or a diagnostic snapshot after producer stops. */
    public int pending() { return slots.length - available(); }
    public TradeEvent nextPublishSlot() {
        return available() == 0 ? null : slots[(int)written & mask];
    }
    /** Call only after filling the slot returned by nextPublishSlot(). */
    public void publish() { written++; }
    public TradeEvent poll() { return poll(0); }
    /** Peek into a transaction batch without releasing its uncommitted slots. */
    public TradeEvent poll(int offset) {
        if (offset < 0) throw new IllegalArgumentException("Negative offset");
        if (offset >= slots.length) return null; // no batch may peek beyond the ring
        long sequence = consumed + offset;
        return sequence < written ? slots[(int)sequence & mask] : null;
    }
    public void markConsumed() { markConsumed(1); }
    /** Commit must succeed before the consumer makes these slots reusable. */
    public void markConsumed(int count) {
        if (count < 0 || count > written - consumed) throw new IllegalArgumentException("Invalid count");
        consumed += count;
    }
}
