-- Integer money and quantities avoid floating-point rounding.
-- Run on your own PostgreSQL instance; the showcase does not execute this SQL.
CREATE TABLE accounts (
    id BIGINT PRIMARY KEY,
    balance BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0)
);
CREATE TABLE trades (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    maker_order_id BIGINT NOT NULL CHECK (maker_order_id > 0),
    taker_order_id BIGINT NOT NULL CHECK (taker_order_id > 0),
    buyer_id BIGINT NOT NULL REFERENCES accounts(id),
    seller_id BIGINT NOT NULL REFERENCES accounts(id),
    price BIGINT NOT NULL CHECK (price > 0),
    quantity BIGINT NOT NULL CHECK (quantity > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- Foundation for a double-entry ledger, NOT a completed ledger implementation.
-- Balanced pairs require transactional application logic or a deferred trigger.
CREATE TABLE journal_entries (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trade_id BIGINT NOT NULL REFERENCES trades(id),
    account_id BIGINT NOT NULL REFERENCES accounts(id),
    amount BIGINT NOT NULL CHECK (amount <> 0), -- signed debit / credit
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX trades_buyer_idx ON trades(buyer_id);
CREATE INDEX trades_seller_idx ON trades(seller_id);
CREATE INDEX journal_trade_idx ON journal_entries(trade_id);
CREATE INDEX journal_account_idx ON journal_entries(account_id);
