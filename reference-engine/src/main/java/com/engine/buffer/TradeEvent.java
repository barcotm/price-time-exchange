package com.engine.buffer;
import com.engine.Trade;
/** Reusable slot. The consumer must copy it before advancing the read cursor. */
public final class TradeEvent {
    public long makerOrderId, takerOrderId, buyerId, sellerId, price, quantity;
    public void set(Trade trade) {
        makerOrderId = trade.makerOrderId(); takerOrderId = trade.takerOrderId();
        buyerId = trade.buyerId(); sellerId = trade.sellerId();
        price = trade.price(); quantity = trade.quantity();
    }
    public Trade snapshot() {
        return new Trade(makerOrderId, takerOrderId, buyerId, sellerId, price, quantity);
    }
}
