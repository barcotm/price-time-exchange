-- Fresh PostgreSQL database for an educational exchange with ONE simulated asset.
-- Cash is in integer ticks; positions are whole asset units.
CREATE TABLE accounts (
    id BIGINT PRIMARY KEY CHECK (id > 0),
    opening_cash BIGINT NOT NULL CHECK (opening_cash >= 0),
    opening_position BIGINT NOT NULL CHECK (opening_position >= 0),
    balance BIGINT NOT NULL CHECK (balance >= 0),
    position BIGINT NOT NULL CHECK (position >= 0)
);

CREATE TABLE trades (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    event_id TEXT NOT NULL UNIQUE, -- session + fill sequence: safe retry after uncertain commit
    maker_order_id BIGINT NOT NULL CHECK (maker_order_id > 0),
    taker_order_id BIGINT NOT NULL CHECK (taker_order_id > 0),
    buyer_id BIGINT NOT NULL REFERENCES accounts(id),
    seller_id BIGINT NOT NULL REFERENCES accounts(id),
    price BIGINT NOT NULL CHECK (price > 0),
    quantity BIGINT NOT NULL CHECK (quantity > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (buyer_id <> seller_id),
    CHECK (price::NUMERIC * quantity <= 9223372036854775807)
);

-- Four entries per trade: buyer cash debit, seller cash credit,
-- buyer asset credit, seller asset debit. Each asset balances independently.
CREATE TABLE journal_entries (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trade_id BIGINT NOT NULL REFERENCES trades(id),
    account_id BIGINT NOT NULL REFERENCES accounts(id),
    asset TEXT NOT NULL CHECK (asset IN ('CASH', 'ASSET')),
    amount BIGINT NOT NULL CHECK (amount <> 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (trade_id, account_id, asset)
);
CREATE INDEX trades_buyer_idx ON trades(buyer_id);
CREATE INDEX trades_seller_idx ON trades(seller_id);
CREATE INDEX journal_account_idx ON journal_entries(account_id);

-- Audit each trade against the exact expected legs (not merely a zero sum).
CREATE VIEW trade_journal_audit AS
SELECT t.id AS trade_id, t.event_id,
       COUNT(j.id) AS entries,
       COALESCE(SUM(j.amount) FILTER (WHERE j.asset = 'CASH'), 0) AS cash_net,
       COALESCE(SUM(j.amount) FILTER (WHERE j.asset = 'ASSET'), 0) AS asset_net,
       COUNT(j.id) = 4 AND COUNT(j.id) FILTER (WHERE
         (j.account_id = t.buyer_id AND j.asset = 'CASH' AND j.amount = -t.price::NUMERIC * t.quantity) OR
         (j.account_id = t.seller_id AND j.asset = 'CASH' AND j.amount = t.price::NUMERIC * t.quantity) OR
         (j.account_id = t.buyer_id AND j.asset = 'ASSET' AND j.amount = t.quantity) OR
         (j.account_id = t.seller_id AND j.asset = 'ASSET' AND j.amount = -t.quantity)
       ) = 4 AS balanced
FROM trades t LEFT JOIN journal_entries j ON j.trade_id = t.id
GROUP BY t.id;

-- Deferred until COMMIT so a transaction can insert the trade and all four legs.
CREATE FUNCTION verify_trade_journal() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM trade_journal_audit WHERE trade_id = NEW.id AND balanced) THEN
        RAISE EXCEPTION 'Trade % must have four correct ledger legs', NEW.id;
    END IF;
    RETURN NEW;
END;
$$;
CREATE CONSTRAINT TRIGGER balanced_trade_at_commit
    AFTER INSERT ON trades DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION verify_trade_journal();

-- Completed executions and their journal are append-only in this model.
CREATE FUNCTION reject_history_change() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Trade and journal history is append-only';
    RETURN NULL;
END;
$$;
CREATE TRIGGER immutable_trades BEFORE UPDATE OR DELETE ON trades
    FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER immutable_journal BEFORE UPDATE OR DELETE ON journal_entries
    FOR EACH ROW EXECUTE FUNCTION reject_history_change();

-- Opening balances + journal movements must equal the current account balances.
CREATE VIEW account_reconciliation AS
SELECT a.id, a.balance, a.position,
       a.opening_cash + COALESCE(SUM(j.amount) FILTER (WHERE j.asset = 'CASH'), 0) AS expected_cash,
       a.opening_position + COALESCE(SUM(j.amount) FILTER (WHERE j.asset = 'ASSET'), 0) AS expected_position,
       a.balance = a.opening_cash + COALESCE(SUM(j.amount) FILTER (WHERE j.asset = 'CASH'), 0)
       AND a.position = a.opening_position + COALESCE(SUM(j.amount) FILTER (WHERE j.asset = 'ASSET'), 0)
       AS reconciled
FROM accounts a LEFT JOIN journal_entries j ON j.account_id = a.id
GROUP BY a.id;

CREATE FUNCTION verify_journal_insert() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM trade_journal_audit WHERE trade_id = NEW.trade_id AND balanced) THEN
        RAISE EXCEPTION 'Trade % journal is not balanced', NEW.trade_id;
    END IF;
    RETURN NEW;
END;
$$;
CREATE CONSTRAINT TRIGGER balanced_journal_at_commit
    AFTER INSERT ON journal_entries DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION verify_journal_insert();
