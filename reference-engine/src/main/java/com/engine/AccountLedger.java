package com.engine;

import java.util.HashMap;
import java.util.Map;

/**
 * Single-thread-owned account state for one simulated asset.
 * Available balances exclude reservations for open orders. Only completed
 * trades change total cash/positions; cancellation releases reservations.
 */
public final class AccountLedger {
    public record Balance(long cash, long cashReserved, long position, long positionReserved) {
        public long availableCash() { return cash - cashReserved; }
        public long availablePosition() { return position - positionReserved; }
    }
    private static final class Account {
        long cash, cashReserved, position, positionReserved;
        Account(long cash, long position) { this.cash = cash; this.position = position; }
    }
    private final Map<Long, Account> accounts = new HashMap<>();
    private long totalCash, totalPosition;

    /** Register starting balances before accepting any orders. No minting during trading. */
    public void addAccount(long id, long cash, long position) {
        if (id <= 0 || cash < 0 || position < 0 || accounts.containsKey(id))
            throw new IllegalArgumentException("INVALID_ACCOUNT");
        // Total supply fits in a long, so individual balances cannot overflow on transfer.
        long newCash = Math.addExact(totalCash, cash);
        long newPosition = Math.addExact(totalPosition, position);
        accounts.put(id, new Account(cash, position));
        totalCash = newCash; totalPosition = newPosition;
    }

    public static AccountLedger demoAccounts() {
        AccountLedger ledger = new AccountLedger();
        for (long id = 1; id <= 8; id++) ledger.addAccount(id, 1_000_000_000_000L, 100_000_000L);
        return ledger;
    }

    private Account account(long id) {
        Account account = accounts.get(id);
        if (account == null) throw new IllegalArgumentException("UNKNOWN_ACCOUNT");
        return account;
    }

    public Balance balance(long id) {
        Account a = account(id);
        return new Balance(a.cash, a.cashReserved, a.position, a.positionReserved);
    }

    /** Validate the entire incoming limit order, not just the part that crosses. */
    public void checkReservation(Order order) {
        Account a = account(order.userId);
        // A positive execution notional must fit in signed BIGINT.
        long notional = Math.multiplyExact(order.price, order.remaining);
        if (order.side == Side.BUY && notional > a.cash - a.cashReserved)
            throw new IllegalArgumentException("INSUFFICIENT_CASH");
        if (order.side == Side.SELL && order.remaining > a.position - a.positionReserved)
            throw new IllegalArgumentException("INSUFFICIENT_ASSET");
    }

    public void reserve(Order order) {
        checkReservation(order);
        Account a = account(order.userId);
        if (order.side == Side.BUY) a.cashReserved += Math.multiplyExact(order.price, order.remaining);
        else a.positionReserved += order.remaining;
    }

    /** Release only the unfilled quantity (or a matched portion) of an order. */
    public void release(Order order, long quantity) {
        Account a = account(order.userId);
        if (order.side == Side.BUY) a.cashReserved -= Math.multiplyExact(order.price, quantity);
        else a.positionReserved -= quantity;
    }

    /**
     * Both orders have already reserved resources. A buy releases its limit-price
     * reservation, then pays the maker price; any price improvement becomes available.
     */
    public void settle(Order buy, Order sell, long executionPrice, long quantity) {
        long cash = Math.multiplyExact(executionPrice, quantity);
        release(buy, quantity);
        release(sell, quantity);
        Account buyer = account(buy.userId), seller = account(sell.userId);
        buyer.cash -= cash; seller.cash += cash;
        buyer.position += quantity; seller.position -= quantity;
    }
}
