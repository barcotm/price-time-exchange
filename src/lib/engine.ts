/** Browser-only educational simulation; not the JVM, JDBC worker, or a latency benchmark. */
export type Side = "BUY" | "SELL";
export type Order = { id: number; user: number; side: Side; price: number; quantity: number };
export type Account = { id: number; cash: number; position: number };
export type Fill = {
  maker: number;
  taker: number;
  buyer: number;
  seller: number;
  price: number;
  quantity: number;
};
export type Result = {
  orders: Order[];
  fills: Fill[];
  response: string;
  accounts?: Account[] | undefined;
};
export type JournalLeg = { account: number; asset: "CASH" | "ASSET"; amount: number };

export function seedAccounts(): Account[] {
  return Array.from({ length: 8 }, (_, i) => ({
    id: i + 1,
    cash: 1_000_000_000_000,
    position: 100_000_000,
  }));
}

/** Synthetic starting book with a deliberately visible bid/ask spread. */
export function seedOrders(): Order[] {
  return [
    { id: 1001, user: 1, side: "BUY", price: 10000, quantity: 120 },
    { id: 1002, user: 2, side: "BUY", price: 9995, quantity: 85 },
    { id: 1003, user: 1, side: "BUY", price: 9990, quantity: 200 },
    { id: 1004, user: 2, side: "BUY", price: 9985, quantity: 65 },
    { id: 1005, user: 1, side: "BUY", price: 9980, quantity: 150 },
    { id: 1006, user: 3, side: "SELL", price: 10005, quantity: 95 },
    { id: 1007, user: 4, side: "SELL", price: 10010, quantity: 160 },
    { id: 1008, user: 3, side: "SELL", price: 10015, quantity: 75 },
    { id: 1009, user: 4, side: "SELL", price: 10020, quantity: 210 },
    { id: 1010, user: 3, side: "SELL", price: 10025, quantity: 110 },
  ];
}

/** The browser derives reserved resources from resting orders. Java maintains them incrementally. */
export function accountBalance(account: Account, orders: Order[]) {
  const own = orders.filter((o) => o.user === account.id);
  const cashReserved = own
    .filter((o) => o.side === "BUY")
    .reduce((n, o) => n + o.price * o.quantity, 0);
  const positionReserved = own.filter((o) => o.side === "SELL").reduce((n, o) => n + o.quantity, 0);
  return {
    ...account,
    cashReserved,
    positionReserved,
    availableCash: account.cash - cashReserved,
    availablePosition: account.position - positionReserved,
  };
}

/** Four journal legs balance independently for cash and asset units. */
export function journalLegs(fill: Fill): JournalLeg[] {
  const notional = fill.price * fill.quantity;
  return [
    { account: fill.buyer, asset: "CASH", amount: -notional },
    { account: fill.seller, asset: "CASH", amount: notional },
    { account: fill.buyer, asset: "ASSET", amount: fill.quantity },
    { account: fill.seller, asset: "ASSET", amount: -fill.quantity },
  ];
}

/** Immutable array model mirrors matching/ledger rules, not Java's data structures. */
export function submitOrder(
  current: Order[],
  incoming: Order,
  accounts?: Account[] | undefined,
): Result {
  const reject = (reason: string): Result => ({
    orders: current,
    fills: [],
    accounts,
    response: `REJECT,${incoming.id},${reason}`,
  });
  if (
    ![incoming.id, incoming.user, incoming.price, incoming.quantity].every(
      (v) => Number.isSafeInteger(v) && v > 0,
    ) ||
    !["BUY", "SELL"].includes(incoming.side)
  )
    return reject("INVALID_ORDER");
  if (!Number.isSafeInteger(incoming.price * incoming.quantity))
    return reject("ARITHMETIC_OVERFLOW");
  if (current.some((order) => order.id === incoming.id)) return reject("DUPLICATE_ID");
  if (accounts) {
    const account = accounts.find((a) => a.id === incoming.user);
    if (!account) return reject("UNKNOWN_ACCOUNT");
    const balance = accountBalance(account, current);
    if (incoming.side === "BUY" && incoming.price * incoming.quantity > balance.availableCash)
      return reject("INSUFFICIENT_CASH");
    if (incoming.side === "SELL" && incoming.quantity > balance.availablePosition)
      return reject("INSUFFICIENT_ASSET");
  }
  const orders = current.map((order) => ({ ...order }));
  const nextAccounts = accounts?.map((account) => ({ ...account }));
  // Stable sort preserves insertion order among equal-price makers (FIFO).
  const makers = orders
    .filter((order) => order.side !== incoming.side)
    .sort((a, b) => (incoming.side === "BUY" ? a.price - b.price : b.price - a.price));
  const crosses = (maker: Order) =>
    incoming.side === "BUY" ? maker.price <= incoming.price : maker.price >= incoming.price;
  // Reject the complete incoming order before mutating any account or maker.
  let projected = incoming.quantity;
  for (const maker of makers) {
    if (!projected || !crosses(maker)) break;
    if (maker.user === incoming.user) return reject("SELF_TRADE");
    projected -= Math.min(projected, maker.quantity);
  }
  const volume = current
    .filter((o) => o.side === incoming.side && o.price === incoming.price)
    .reduce((sum, o) => sum + o.quantity, 0);
  if (!Number.isSafeInteger(volume + projected)) return reject("ARITHMETIC_OVERFLOW");
  const fills: Fill[] = [];
  let remaining = incoming.quantity;
  for (const maker of makers) {
    if (!remaining || !crosses(maker)) break;
    const quantity = Math.min(remaining, maker.quantity);
    const buyer = incoming.side === "BUY" ? incoming.user : maker.user;
    const seller = incoming.side === "SELL" ? incoming.user : maker.user;
    const fill = {
      maker: maker.id,
      taker: incoming.id,
      buyer,
      seller,
      price: maker.price,
      quantity,
    };
    fills.push(fill);
    if (nextAccounts) {
      for (const leg of journalLegs(fill)) {
        const account = nextAccounts.find((a) => a.id === leg.account)!;
        if (leg.asset === "CASH") account.cash += leg.amount;
        else account.position += leg.amount;
      }
    }
    maker.quantity -= quantity;
    remaining -= quantity;
  }
  const resting = orders.filter((order) => order.quantity > 0);
  if (remaining) resting.push({ ...incoming, quantity: remaining });
  const filled = incoming.quantity - remaining;
  return {
    orders: resting,
    fills,
    accounts: nextAccounts,
    response: filled ? `OK,FILL,${incoming.id},${filled}` : `OK,REST,${incoming.id}`,
  };
}

export function cancelOrder(orders: Order[], id: number): Result {
  if (!Number.isSafeInteger(id) || id <= 0)
    return { orders, fills: [], response: `REJECT,${id},INVALID_ID` };
  const found = orders.some((order) => order.id === id);
  return {
    orders: found ? orders.filter((order) => order.id !== id) : orders,
    fills: [],
    response: found ? `OK,CANCEL,${id}` : `REJECT,${id},NOT_FOUND`,
  };
}

export function levels(orders: Order[], side: Side) {
  const volumes = new Map<number, number>();
  for (const order of orders.filter((o) => o.side === side))
    volumes.set(order.price, (volumes.get(order.price) ?? 0) + order.quantity);
  return [...volumes.entries()].sort((a, b) => (side === "BUY" ? b[0] - a[0] : a[0] - b[0]));
}
