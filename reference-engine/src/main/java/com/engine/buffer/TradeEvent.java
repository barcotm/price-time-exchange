package com.engine.buffer;

import com.engine.Trade;

/** Reusable slot; event ID and all execution fields survive until the commit succeeds. */
public final class TradeEvent {
    public String eventId;
    public long makerOrderId, takerOrderId, buyerId, sellerId, price, quantity;

    public void set(Trade trade) {
        eventId = trade.eventId();
        makerOrderId = trade.makerOrderId(); takerOrderId = trade.takerOrderId();
        buyerId = trade.buyerId(); sellerId = trade.sellerId();
        price = trade.price(); quantity = trade.quantity();
    }

    public Trade snapshot() {
        return new Trade(eventId, makerOrderId, takerOrderId, buyerId, sellerId, price, quantity);
    }
}
