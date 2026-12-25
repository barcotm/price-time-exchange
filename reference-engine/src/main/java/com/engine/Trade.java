package com.engine;
/** Immutable execution: the resting maker supplies the execution price. */
public record Trade(long makerOrderId, long takerOrderId, long buyerId,
                    long sellerId, long price, long quantity) {}
