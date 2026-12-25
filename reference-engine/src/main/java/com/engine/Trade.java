package com.engine;

/** Immutable execution. Event ID is stable across retries; the maker supplies price. */
public record Trade(String eventId, long makerOrderId, long takerOrderId, long buyerId,
                    long sellerId, long price, long quantity) {
    public long notional() { return Math.multiplyExact(price, quantity); }
}
