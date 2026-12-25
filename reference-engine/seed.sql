-- Eight synthetic accounts; no real money. Safe to rerun without resetting balances.
INSERT INTO accounts (id, opening_cash, opening_position, balance, position)
SELECT id, 1000000000000, 100000000, 1000000000000, 100000000
FROM generate_series(1, 8) AS id
ON CONFLICT (id) DO NOTHING;
