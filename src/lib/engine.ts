/** Browser-only educational simulation. This is not a JVM/TCP benchmark. */
export type Side = 'BUY' | 'SELL';
export type Order = { id: number; user: number; side: Side; price: number; quantity: number };
export type Fill = { maker: number; taker: number; price: number; quantity: number };
export type Result = { orders: Order[]; fills: Fill[]; response: string };

/** Sample liquidity is deliberately fixed and labeled synthetic in the UI. */
export function seedOrders(): Order[] {
  return [
    { id: 1001, user: 1, side: 'BUY', price: 10000, quantity: 120 },
    { id: 1002, user: 2, side: 'BUY', price: 9995, quantity: 85 },
    { id: 1003, user: 1, side: 'BUY', price: 9990, quantity: 200 },
    { id: 1004, user: 2, side: 'BUY', price: 9985, quantity: 65 },
    { id: 1005, user: 1, side: 'BUY', price: 9980, quantity: 150 },
    { id: 1006, user: 3, side: 'SELL', price: 10005, quantity: 95 },
    { id: 1007, user: 4, side: 'SELL', price: 10010, quantity: 160 },
    { id: 1008, user: 3, side: 'SELL', price: 10015, quantity: 75 },
    { id: 1009, user: 4, side: 'SELL', price: 10020, quantity: 210 },
    { id: 1010, user: 3, side: 'SELL', price: 10025, quantity: 110 },
  ];
}

/** Immutable array model mirrors price/time rules, not Java's data structures. */
export function submitOrder(current: Order[], incoming: Order): Result {
  const reject = (reason: string): Result => ({ orders: current, fills: [], response: `REJECT,${incoming.id},${reason}` });
  if (![incoming.id, incoming.user, incoming.price, incoming.quantity].every(v => Number.isSafeInteger(v) && v > 0)) return reject('INVALID_ORDER');
  if (current.some(order => order.id === incoming.id)) return reject('DUPLICATE_ID');
  const orders = current.map(order => ({ ...order }));
  // Stable sorting preserves insertion order among equal-price makers (FIFO).
  const makers = orders.filter(order => order.side !== incoming.side).sort((a, b) => incoming.side === 'BUY' ? a.price - b.price : b.price - a.price);
  const fills: Fill[] = [];
  let remaining = incoming.quantity;
  for (const maker of makers) {
    if (!remaining || (incoming.side === 'BUY' ? maker.price > incoming.price : maker.price < incoming.price)) break;
    const quantity = Math.min(remaining, maker.quantity);
    fills.push({ maker: maker.id, taker: incoming.id, price: maker.price, quantity });
    maker.quantity -= quantity; remaining -= quantity;
  }
  const resting = orders.filter(order => order.quantity > 0);
  if (remaining) resting.push({ ...incoming, quantity: remaining });
  const filled = incoming.quantity - remaining;
  return { orders: resting, fills, response: filled ? `OK,FILL,${incoming.id},${filled}` : `OK,REST,${incoming.id}` };
}

export function cancelOrder(orders: Order[], id: number): Result {
  const found = orders.some(order => order.id === id);
  return { orders: found ? orders.filter(order => order.id !== id) : orders, fills: [], response: found ? `OK,CANCEL,${id}` : `REJECT,${id},NOT_FOUND` };
}
export function levels(orders: Order[], side: Side) {
  const volumes = new Map<number, number>();
  for (const order of orders.filter(o => o.side === side)) volumes.set(order.price, (volumes.get(order.price) ?? 0) + order.quantity);
  return [...volumes.entries()].sort((a,b) => side === 'BUY' ? b[0]-a[0] : a[0]-b[0]);
}
