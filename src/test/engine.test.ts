import { describe, expect, it } from "vitest";
import {
  submitOrder,
  cancelOrder,
  levels,
  accountBalance,
  journalLegs,
  type Account,
  type Order,
} from "../lib/engine";
const maker: Order = { id: 1, user: 1, side: "SELL", price: 100, quantity: 5 };
describe("price-time matching rules", () => {
  it("fills at maker price and FIFO at equal prices", () => {
    const result = submitOrder([maker, { ...maker, id: 2 }], {
      id: 3,
      user: 2,
      side: "BUY",
      price: 110,
      quantity: 7,
    });
    expect(result.fills).toEqual([
      { maker: 1, taker: 3, buyer: 2, seller: 1, price: 100, quantity: 5 },
      { maker: 2, taker: 3, buyer: 2, seller: 1, price: 100, quantity: 2 },
    ]);
  });
  it("matches best price first while crossing", () => {
    const result = submitOrder(
      [
        { ...maker, price: 105 },
        { ...maker, id: 2, price: 100 },
      ],
      { id: 3, user: 2, side: "BUY", price: 102, quantity: 7 },
    );
    expect(result.fills.map((f) => f.maker)).toEqual([2]);
    expect(result.orders.find((o) => o.id === 3)?.quantity).toBe(2);
  });
  it("rests non-crossing orders", () => {
    expect(
      submitOrder([maker], { id: 3, user: 2, side: "BUY", price: 99, quantity: 7 }).response,
    ).toBe("OK,REST,3");
  });
  it("cancels remaining volume and removes an empty price", () => {
    const result = cancelOrder([maker], 1);
    expect(levels(result.orders, "SELL")).toEqual([]);
    expect(result.response).toBe("OK,CANCEL,1");
  });
  it("rejects duplicates without changing the book", () => {
    expect(submitOrder([maker], maker).response).toBe("REJECT,1,DUPLICATE_ID");
  });
  it("rejects fractional and unsafe integer values", () => {
    for (const price of [1.5, Number.MAX_SAFE_INTEGER + 1, 0])
      expect(submitOrder([], { ...maker, price }).orders).toEqual([]);
  });
  it("rejects unknown cancellations", () => {
    expect(cancelOrder([maker], 99).response).toBe("REJECT,99,NOT_FOUND");
  });
});

describe("simulated account ledger", () => {
  const accounts: Account[] = [
    { id: 1, cash: 1000, position: 0 },
    { id: 2, cash: 0, position: 10 },
  ];
  it("settles both assets and reserves the unfilled remainder at the limit price", () => {
    const result = submitOrder(
      [{ id: 1, user: 2, side: "SELL", price: 10, quantity: 4 }],
      { id: 2, user: 1, side: "BUY", price: 12, quantity: 6 },
      accounts,
    );
    expect(result.accounts).toEqual([
      { id: 1, cash: 960, position: 4 },
      { id: 2, cash: 40, position: 6 },
    ]);
    expect(accountBalance(result.accounts![0]!, result.orders).cashReserved).toBe(24);
    expect(
      accountBalance(result.accounts![0]!, cancelOrder(result.orders, 2).orders).cashReserved,
    ).toBe(0);
    const legs = journalLegs(result.fills[0]!);
    expect(legs).toHaveLength(4);
    for (const asset of ["CASH", "ASSET"])
      expect(legs.filter((l) => l.asset === asset).reduce((a, l) => a + l.amount, 0)).toBe(0);
    expect(accounts[0]!.cash).toBe(1000); // original state is immutable
  });
  it("rejects self-trades and insufficient funds without mutating state", () => {
    const order: Order = { id: 1, user: 1, side: "BUY", price: 10, quantity: 101 };
    expect(submitOrder([], order, accounts).response).toBe("REJECT,1,INSUFFICIENT_CASH");
    expect(submitOrder([], { ...order, side: "SELL" }, accounts).response).toBe(
      "REJECT,1,INSUFFICIENT_ASSET",
    );
    expect(
      submitOrder(
        [{ id: 2, user: 1, side: "SELL", price: 10, quantity: 1 }],
        { ...order, quantity: 1 },
        accounts,
      ).response,
    ).toBe("REJECT,1,SELF_TRADE");
  });
});
