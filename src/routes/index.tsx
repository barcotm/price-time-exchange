import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Cpu,
  Database,
  FileCode2,
  Folder,
  GitBranch,
  Layers3,
  Play,
  RotateCcw,
  Search,
  Terminal,
  X,
} from "lucide-react";
import {
  seedOrders,
  seedAccounts,
  accountBalance,
  journalLegs,
  submitOrder,
  cancelOrder,
  levels,
  type Side,
  type Fill,
} from "../lib/engine";
import { sourceFiles } from "../lib/source-code";
import { CodeGuide } from "../components/code-guide";
import type { GuideReference } from "../lib/code-guide";
import results from "../../reference-engine/benchmark-results.json";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { file?: string; q?: string } => ({
    ...(typeof search["file"] === "string" ? { file: search["file"] } : {}),
    ...(typeof search["q"] === "string" ? { q: search["q"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Barcot — Low-Latency Order Matching Engine" },
      {
        name: "description",
        content:
          "Explore a Java price-time-priority order book, an interactive browser simulation, and a fully commented reference codebase.",
      },
      { property: "og:title", content: "Barcot — Built for the critical path" },
      {
        property: "og:description",
        content: "A transparent engineering showcase of an in-memory Java matching engine.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: EngineShowcase,
});

function Mark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}
function SectionLabel({ number, children }: { number: string; children: React.ReactNode }) {
  return (
    <div className="section-label">
      <span>{number}</span>
      {children}
    </div>
  );
}
function EngineShowcase() {
  const [active, setActive] = useState("Overview");
  return (
    <div className="site-shell">
      <header className="site-header">
        <a href="#overview" className="brand">
          <Mark />
          barcot
          <span className="brand-divider" />
          <span className="brand-sub">ENGINEERING / 01</span>
        </a>
        <nav aria-label="Main navigation">
          {["Overview", "Architecture", "Live demo", "Codebase", "Benchmarks"].map((label) => (
            <a
              key={label}
              className={active === label ? "active" : ""}
              href={`#${label.toLowerCase().replace(" ", "-")}`}
              onClick={() => setActive(label)}
            >
              {label}
            </a>
          ))}
        </nav>
        <a
          className="header-source"
          href="https://github.com/barcotm/price-time-exchange-1aba169c"
          target="_blank"
          rel="noreferrer"
        >
          <Code2 size={15} /> GitHub <ArrowUpRight size={14} />
        </a>
      </header>
      <main>
        <section id="overview" className="hero">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="status-dot" /> A SYSTEMS ENGINEERING PROJECT
            </div>
            <h1>
              Built for the
              <br />
              <span>critical path.</span>
            </h1>
            <p className="hero-description">
              A price-time-priority order matching engine.
              <br />
              Deterministic matching. Balanced trades.
            </p>
            <p className="hero-detail">
              An educational exchange with a Java order book, asynchronous PostgreSQL ledger, and
              reproducible Python benchmarks.
            </p>
            <div className="hero-actions">
              <a href="#live-demo" className="button primary">
                <Play size={15} fill="currentColor" /> Try the simulator <ArrowUpRight size={17} />
              </a>
              <a href="#codebase" className="button secondary">
                <Code2 size={17} /> Read the code
              </a>
            </div>
            <div className="stack-tags">
              <span>Java 17</span>
              <span>PostgreSQL</span>
              <span>Python</span>
              <span>Maven</span>
              <span>JDBC</span>
            </div>
          </div>
          <div className="engine-visual">
            <div className="visual-top">
              <span>
                <span className="status-dot" /> THE MATCHING PATH
              </span>
              <span>01 / SYSTEM VIEW</span>
            </div>
            <div className="visual-request">
              <Terminal size={15} />
              <code>LIMIT,1024,7,BUY,10005,50</code>
              <span className="request-badge">TCP :9999</span>
            </div>
            <div className="connector">
              <span>parse · validate · route</span>
              <ChevronDown size={17} />
            </div>
            <div className="visual-engine">
              <div className="visual-engine-title">
                <Cpu size={20} />
                <strong>In-memory order book</strong>
                <span>JAVA</span>
              </div>
              <div className="visual-book">
                <div>
                  <label>
                    BIDS <span>BUY</span>
                  </label>
                  {[
                    [10000, 120],
                    [9995, 85],
                    [9990, 200],
                  ].map(([p, q]) => (
                    <div className="mini-level bid" key={p}>
                      <span>{p}</span>
                      <span>{q}</span>
                    </div>
                  ))}
                </div>
                <div>
                  <label>
                    ASKS <span>SELL</span>
                  </label>
                  {[
                    [10005, 95],
                    [10010, 160],
                    [10015, 75],
                  ].map(([p, q]) => (
                    <div className="mini-level ask" key={p}>
                      <span>{p}</span>
                      <span>{q}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="engine-caption">
                TreeMap prices <span>·</span> FIFO queues <span>·</span> O(1) ID lookup
              </div>
            </div>
            <div className="visual-output">
              <div>
                <ArrowRight size={16} />
                <span>Trade events</span>
                <small>SPSC RING BUFFER</small>
              </div>
              <ChevronRight size={17} />
              <div>
                <Database size={17} />
                <span>PostgreSQL</span>
                <small>ASYNC LEDGER</small>
              </div>
            </div>
            <div className="visual-footer">
              <span>One matching thread. No locks on the hot path.</span>
              <span className="square-indicator" />
            </div>
          </div>
        </section>
        <div className="principle-strip">
          <div>
            <span>01</span>
            <strong>Price-time priority</strong>
            <p>Best price first. First in, first filled.</p>
          </div>
          <div>
            <span>02</span>
            <strong>Integer precision</strong>
            <p>Long ticks. No floating-point money.</p>
          </div>
          <div>
            <span>03</span>
            <strong>Decoupled persistence</strong>
            <p>Trade events off the matching path.</p>
          </div>
          <div className="transparent">
            <GitBranch size={17} />
            <strong>Inspectable design</strong>
            <p>Browse the actual reference files.</p>
          </div>
        </div>
        <section id="architecture" className="architecture section">
          <div className="section-heading">
            <div>
              <SectionLabel number="01">THE ARCHITECTURE</SectionLabel>
              <h2>Small pieces. Deliberate choices.</h2>
            </div>
            <p>
              Keep the matching path lean.
              <br />
              Move everything else out of its way.
            </p>
          </div>
          <div className="architecture-grid">
            {[
              {
                icon: Layers3,
                title: "The order book",
                tag: "MATCHING CORE",
                description:
                  "Sorted price levels meet custom doubly linked FIFO queues. A HashMap finds orders instantly for cancellation.",
                foot: "TreeMap + HashMap + linked queues",
              },
              {
                icon: Cpu,
                title: "The event buffer",
                tag: "LOCK-FREE HANDOFF",
                description:
                  "Preallocated trade slots in a bounded SPSC ring. Power-of-two capacity, bitmask indexing, volatile sequence cursors.",
                foot: "One producer → one consumer",
              },
              {
                icon: Database,
                title: "The persistence layer",
                tag: "TRANSACTIONAL LEDGER",
                description:
                  "Batches trades, four balanced journal entries and account updates in one PostgreSQL transaction. Retries use a unique event ID.",
                foot: "JDBC · atomic commit · reconciliation",
              },
            ].map((card) => (
              <article className="architecture-card" key={card.title}>
                <div className="card-icon">
                  <card.icon size={21} />
                  <span>{card.tag}</span>
                </div>
                <h3>{card.title}</h3>
                <p>{card.description}</p>
                <div className="card-foot">{card.foot}</div>
              </article>
            ))}
          </div>
        </section>
        <Demo />
        <SourceBrowser />
        <BenchmarkResults />
        <section className="project-status">
          <div>
            <span className="status-dot" />
            <strong>A focused educational exchange.</strong>
            <p>
              The Java engine supports a local memory-only mode and an asynchronous
              PostgreSQL-backed mode. The browser remains a separate simulation.
            </p>
          </div>
          <div>
            <span className="status-pill">SCOPE</span>
            <p>
              Single asset, synthetic accounts, and one matching thread. No real-money trading,
              authentication, multi-client reactor or crash recovery.
            </p>
          </div>
        </section>
      </main>
      <footer>
        <a className="brand" href="#overview">
          <Mark />
          barcot
        </a>
        <span>ENGINEERED TO BE UNDERSTOOD.</span>
        <a href="#overview">Back to top ↑</a>
      </footer>
    </div>
  );
}

export function Demo() {
  const [orders, setOrders] = useState(seedOrders);
  const [accounts, setAccounts] = useState(seedAccounts);
  const [fills, setFills] = useState<Fill[]>([]);
  const [side, setSide] = useState<Side>("BUY");
  const [mode, setMode] = useState<"LIMIT" | "CANCEL">("LIMIT");
  const [price, setPrice] = useState("10005");
  const [quantity, setQuantity] = useState("50");
  const [orderId, setOrderId] = useState("1024");
  const [user, setUser] = useState("7");
  const [log, setLog] = useState<string[]>([
    "// Synthetic book initialized. Submit an order to begin.",
  ]);
  const [tab, setTab] = useState("Order book");
  const [outcome, setOutcome] = useState("");
  const bids = levels(orders, "BUY");
  const asks = levels(orders, "SELL");
  const spread = bids[0] && asks[0] ? asks[0][0] - bids[0][0] : null;
  const balance = accountBalance(
    accounts.find((a) => a.id === Number(user))!,
    orders,
  );
  const format = (n: number) => n.toLocaleString("en-US");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const id = Number(orderId);
    const result =
      mode === "CANCEL"
        ? cancelOrder(orders, id)
        : submitOrder(
            orders,
            { id, user: Number(user), side, price: Number(price), quantity: Number(quantity) },
            accounts,
          );
    setOrders(result.orders);
    if (result.accounts) setAccounts(result.accounts);
    setFills((prev) => [...result.fills, ...prev]);
    const request =
      mode === "CANCEL" ? `CANCEL,${id}` : `LIMIT,${id},${user},${side},${price},${quantity}`;
    setLog((prev) => [`← ${result.response}`, `→ ${request}`, ...prev].slice(0, 16));
    if (result.response.startsWith("REJECT")) {
      const reason = result.response.split(",")[2] ?? "UNKNOWN";
      const messages: Record<string, string> = {
        DUPLICATE_ID: "That order ID is already active.",
        NOT_FOUND: "No open order has that ID.",
        SELF_TRADE: "An order cannot match against the same account.",
        INSUFFICIENT_CASH: "Not enough available cash for this limit order.",
        INSUFFICIENT_ASSET: "Not enough available asset units.",
        ARITHMETIC_OVERFLOW: "The price or quantity is too large.",
        INVALID_ORDER: "Enter positive whole numbers within the allowed range.",
      };
      setOutcome(messages[reason] ?? "Request rejected: " + reason);
    } else if (mode === "CANCEL") {
      setOutcome("Order cancelled. Its reserved resources are available again.");
    } else {
      const filled = result.fills.reduce((sum, fill) => sum + fill.quantity, 0);
      setOutcome(
        filled
          ? `Executed ${format(filled)} of ${format(Number(quantity))} units. ${Number(quantity) - filled ? "Remainder rests on the book." : "Order fully filled."}`
          : "Order accepted and resting on the book.",
      );
      setOrderId(String(id + 1));
    }
  }
  function reset() {
    setOrders(seedOrders());
    setAccounts(seedAccounts());
    setFills([]);
    setLog(["// Synthetic book reset."]);
    setOrderId("1024");
    setSide("BUY");
    setMode("LIMIT");
    setPrice("10005");
    setQuantity("50");
    setUser("7");
    setTab("Order book");
    setOutcome("");
  }
  function example(kind: "fill" | "rest" | "sweep") {
    setMode("LIMIT");
    setUser("7");
    setSide("BUY");
    setOrderId(String(Math.max(1023, ...orders.map((o) => o.id)) + 1));
    setPrice(
      String(
        kind === "rest"
          ? (asks[0]?.[0] ?? 10005) - 1
          : kind === "sweep"
            ? (asks[Math.min(1, asks.length - 1)]?.[0] ?? 10010)
            : (asks[0]?.[0] ?? 10005),
      ),
    );
    setQuantity(String(kind === "sweep" ? 300 : 50));
    setOutcome("");
  }
  const tabs = ["Order book", "Trades", "Orders", "Accounts", "Journal"];
  return (
    <section id="live-demo" className="section demo-section">
      <div className="section-heading">
        <div>
          <SectionLabel number="02">THE INTERACTIVE LAB</SectionLabel>
          <h2>See the matching rules in action.</h2>
        </div>
        <span className="simulation-badge">
          <span className="status-dot" /> BROWSER SIMULATION
        </span>
      </div>
      <p className="section-description">
        Submit or cancel a limit order, then inspect the trade and its balanced cash and asset
        entries. Prices are integer ticks.
      </p>
      <div className="demo-window">
        <div className="demo-toolbar">
          <div>
            <span className="terminal-dots">
              <i />
              <i />
              <i />
            </span>
            <strong>engine.playground</strong>
            <span className="toolbar-label">SYNTHETIC LIQUIDITY</span>
          </div>
          <button onClick={reset} className="text-button">
            <RotateCcw size={13} /> Reset demo
          </button>
        </div>
        <div className="demo-body">
          <form className="order-form" onSubmit={submit}>
            <div className="panel-title">
              <Terminal size={16} />
              <h3>Submit an order</h3>
            </div>
            <div className="mode-tabs">
              {(["LIMIT", "CANCEL"] as const).map((m) => (
                <button
                  type="button"
                  key={m}
                  aria-pressed={mode === m}
                  className={mode === m ? "selected" : ""}
                  onClick={() => {
                    setMode(m);
                    setOutcome("");
                  }}
                >
                  {m === "LIMIT" ? "Limit order" : "Cancel request"}
                </button>
              ))}
            </div>
            {mode === "LIMIT" && (
              <>
                <label className="field-label" htmlFor="account-select">
                  ACCOUNT
                </label>
                <select id="account-select" value={user} onChange={(e) => setUser(e.target.value)}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      Account {a.id}
                    </option>
                  ))}
                </select>
                <div className="account-mini">
                  <span>
                    Available cash <strong>{format(balance.availableCash)}</strong>
                  </span>
                  <span>
                    Available asset <strong>{format(balance.availablePosition)}</strong>
                  </span>
                </div>
                <span className="field-label">SIDE</span>
                <div className="side-switch">
                  {(["BUY", "SELL"] as const).map((s) => (
                    <button
                      type="button"
                      key={s}
                      aria-pressed={side === s}
                      className={`${s.toLowerCase()} ${side === s ? "selected" : ""}`}
                      onClick={() => setSide(s)}
                    >
                      {s === "BUY" ? "Buy" : "Sell"}
                    </button>
                  ))}
                </div>
              </>
            )}
            <label className="field-label" htmlFor="order-id">
              ORDER ID
            </label>
            <input
              id="order-id"
              type="number"
              min="1"
              max={Number.MAX_SAFE_INTEGER}
              step="1"
              required
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
            />
            {mode === "LIMIT" && (
              <div className="form-row">
                <div>
                  <label className="field-label" htmlFor="price">
                    PRICE <small>ticks</small>
                  </label>
                  <input
                    id="price"
                    type="number"
                    min="1"
                    max={Number.MAX_SAFE_INTEGER}
                    step="1"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="quantity">
                    QUANTITY
                  </label>
                  <input
                    id="quantity"
                    type="number"
                    min="1"
                    max={Number.MAX_SAFE_INTEGER}
                    step="1"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                </div>
              </div>
            )}
            <button type="submit" className="button primary submit-button">
              {mode === "LIMIT" ? "Submit limit order" : "Cancel order"}
              <ArrowRight size={15} />
            </button>
            {outcome && (
              <p
                role="status"
                className={`order-outcome ${log[0]?.includes("REJECT") ? "rejected" : ""}`}
              >
                {outcome}
              </p>
            )}
            <p className="form-note">
              {mode === "LIMIT"
                ? "Crossing orders execute at the resting order’s price. Any remainder stays on the book."
                : "Select an active order from the Orders tab or enter its ID. Cancellation releases its remaining reservation."}
            </p>
            <div className="demo-examples" aria-label="Example orders">
              <button type="button" onClick={() => example("fill")}>
                Quick fill
              </button>
              <button type="button" onClick={() => example("rest")}>
                Rest order
              </button>
              <button type="button" onClick={() => example("sweep")}>
                Sweep levels
              </button>
            </div>
          </form>
          <div className="book-panel">
            <div className="book-tabs" aria-label="Demo views">
              {tabs.map((t) => (
                <button
                  aria-pressed={tab === t}
                  className={tab === t ? "selected" : ""}
                  key={t}
                  onClick={() => setTab(t)}
                >
                  {t}
                  {t === "Trades" && <span>{fills.length}</span>}
                </button>
              ))}
            </div>
            {tab === "Order book" ? (
              <>
                <div className="book-columns">
                  {(["BUY", "SELL"] as const).map((s) => {
                    const data = s === "BUY" ? bids : asks;
                    const max = Math.max(1, ...data.map(([, q]) => q));
                    return (
                      <div key={s}>
                        <div className={`book-side-title ${s === "BUY" ? "bid-text" : "ask-text"}`}>
                          {s === "BUY" ? "Bids" : "Asks"}
                          <span>{s}</span>
                        </div>
                        <div className="table-heading">
                          <span>PRICE</span>
                          <span>QUANTITY</span>
                          <span>TOTAL</span>
                        </div>
                        {data.slice(0, 5).map(([p, q], index, arr) => (
                          <div
                            className={`book-row ${s === "BUY" ? "bid-row" : "ask-row"}`}
                            key={p}
                          >
                            <span className="depth-bar" style={{ width: `${(100 * q) / max}%` }} />
                            <strong>{format(p)}</strong>
                            <span>{format(q)}</span>
                            <span>
                              {format(arr.slice(0, index + 1).reduce((sum, l) => sum + l[1], 0))}
                            </span>
                          </div>
                        ))}
                        {!data.length && <p className="empty-state">No resting orders</p>}
                        {data.length > 5 && (
                          <p className="form-note">Showing best 5 of {data.length} levels</p>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="spread-line">
                  <span>SPREAD</span>
                  <strong>{spread === null ? "—" : `${spread} ticks`}</strong>
                  <span>
                    Price-time priority <Check size={12} />
                  </span>
                </div>
              </>
            ) : tab === "Trades" ? (
              <div className="data-table">
                <div className="data-head">
                  <span>MAKER → TAKER</span>
                  <span>PRICE</span>
                  <span>QUANTITY</span>
                </div>
                {fills.length ? (
                  fills.map((f, i) => (
                    <div className="data-line" key={`${f.taker}-${i}`}>
                      <span>
                        {f.maker} → {f.taker}
                      </span>
                      <span>{format(f.price)}</span>
                      <span>{format(f.quantity)}</span>
                    </div>
                  ))
                ) : (
                  <div className="empty-state">No trades yet. Submit a crossing order.</div>
                )}
              </div>
            ) : tab === "Orders" ? (
              <div className="data-table">
                <div className="data-head">
                  <span>ORDER ID / SIDE</span>
                  <span>PRICE</span>
                  <span>REMAINING</span>
                </div>
                {orders.length ? (
                  orders.map((o) => (
                    <button
                      type="button"
                      title={`Prepare cancellation of order ${o.id}`}
                      className="data-line order-row-button"
                      key={o.id}
                      onClick={() => {
                        setMode("CANCEL");
                        setOrderId(String(o.id));
                        setOutcome("");
                      }}
                    >
                      <span>
                        {o.id}{" "}
                        <small className={o.side === "BUY" ? "bid-text" : "ask-text"}>
                          {o.side}
                        </small>
                      </span>
                      <span>{format(o.price)}</span>
                      <span>{format(o.quantity)}</span>
                    </button>
                  ))
                ) : (
                  <p className="empty-state">No open orders.</p>
                )}
              </div>
            ) : tab === "Accounts" ? (
              <div className="data-table ledger-scroll">
                <p className="form-note ledger-intro">
                  Total balances change on fills. Available balances subtract resources reserved by
                  open orders.
                </p>
                <table className="ledger-table">
                  <thead>
                    <tr>
                      <th>Account</th>
                      <th>Cash</th>
                      <th>Cash reserved</th>
                      <th>Asset</th>
                      <th>Asset reserved</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((a) => {
                      const b = accountBalance(a, orders);
                      return (
                        <tr key={a.id} className={a.id === Number(user) ? "current-account" : ""}>
                          <td>{a.id}</td>
                          <td>{format(b.cash)}</td>
                          <td>{format(b.cashReserved)}</td>
                          <td>{format(b.position)}</td>
                          <td>{format(b.positionReserved)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="data-table ledger-scroll">
                <p className="form-note ledger-intro">
                  Every simulated fill records four entries: two cash and two asset. Each pair sums
                  to zero.
                </p>
                {fills.length ? (
                  <table className="ledger-table">
                    <thead>
                      <tr>
                        <th>Trade</th>
                        <th>Account</th>
                        <th>Unit</th>
                        <th>Change</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fills.flatMap((f, i) =>
                        journalLegs(f).map((leg, j) => (
                          <tr key={`${i}-${j}`}>
                            <td>{j === 0 ? `${f.maker} → ${f.taker}` : ""}</td>
                            <td>{leg.account}</td>
                            <td>{leg.asset}</td>
                            <td className={leg.amount > 0 ? "bid-text" : "ask-text"}>
                              {leg.amount > 0 ? "+" : ""}
                              {format(leg.amount)}
                            </td>
                          </tr>
                        )),
                      )}
                    </tbody>
                  </table>
                ) : (
                  <p className="empty-state">No entries yet. Try a quick fill.</p>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="protocol-console">
          <div className="console-label">
            <span>
              <Terminal size={13} /> PROTOCOL OUTPUT
            </span>
            <span>SIMULATED CSV</span>
          </div>
          <div aria-live="polite" className="console-log">
            {log.map((line, i) => (
              <div
                key={`${line}-${i}`}
                className={
                  line.startsWith("←")
                    ? line.includes("REJECT")
                      ? "log-reject"
                      : "log-success"
                    : ""
                }
              >
                {line}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="demo-disclaimer">
        <span>↳</span> Runs locally in your browser. The Java service and PostgreSQL ledger are run
        separately; the demo makes no network or database calls.
      </div>
    </section>
  );
}

function SourceBrowser() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const selected =
    sourceFiles.find((f) => f.path === search.file) ??
    sourceFiles.find((f) => f.name === "OrderBook.java") ??
    sourceFiles[0]!;
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [reference, setReference] = useState<GuideReference | null>(null);
  const codeRef = useRef<HTMLPreElement>(null);
  useEffect(() => {
    if (reference?.path === selected.path) {
      codeRef.current?.querySelector(`[data-line="${reference.start}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [reference, selected.path]);
  const query = search.q ?? "";
  const filtered = sourceFiles.filter((f) => f.path.toLowerCase().includes(query.toLowerCase()));
  const groups = [...new Set(sourceFiles.map((f) => f.group))];
  async function copy() {
    try {
      await navigator.clipboard.writeText(selected.content);
      setCopied(true);
      setCopyError(false);
    } catch {
      setCopyError(true);
    }
  }
  return (
    <section id="codebase" className="section source-section">
      <div className="section-heading">
        <div>
          <SectionLabel number="03">NOTHING BEHIND THE CURTAIN</SectionLabel>
          <h2>The whole system. Line by line.</h2>
        </div>
        <span className="outline-badge">
          <FileCode2 size={13} />
          {sourceFiles.length} ENGINE FILES
        </span>
      </div>
      <p className="section-description">
        Browse the actual Java, SQL, Python and test files. Start with OrderBook.java, then
        AccountLedger.java and the persistence worker.
      </p>
      <div className="source-guide-layout">
      <div className="source-window">
        <aside className="file-sidebar">
          <div className="explorer-title">
            <Folder size={15} /> EXPLORER<span>REFERENCE</span>
          </div>
          <div className="file-search">
            <Search size={14} />
            <input
              aria-label="Search files"
              placeholder="Find a file…"
              value={query}
              onChange={(e) =>
                void navigate({
                  to: ".",
                  search: (prev) => ({ ...prev, q: e.target.value }),
                  replace: true,
                  resetScroll: false,
                })
              }
            />
            {query && (
              <button
                aria-label="Clear file search"
                onClick={() =>
                  void navigate({
                    to: ".",
                    search: (prev) => ({ ...prev, q: "" }),
                    replace: true,
                    resetScroll: false,
                  })
                }
              >
                <X size={12} />
              </button>
            )}
          </div>
          <div className="file-list">
            {groups.map((group) => {
              const groupFiles = filtered.filter((f) => f.group === group);
              return groupFiles.length ? (
                <div className="file-group" key={group}>
                  <div className="file-group-label">
                    <ChevronDown size={12} />
                    <Folder size={13} />
                    {group}
                  </div>
                  {groupFiles.map((file) => (
                    <button
                      key={file.path}
                      title={file.path}
                      className={selected.path === file.path ? "selected" : ""}
                      onClick={() => {
                        setReference(null);
                        setCopied(false);
                        setCopyError(false);
                        void navigate({
                          to: ".",
                          search: (prev) => ({ ...prev, file: file.path }),
                          replace: true,
                          resetScroll: false,
                        });
                      }}
                    >
                      <FileCode2 size={13} />
                      <span>{file.name}</span>
                    </button>
                  ))}
                </div>
              ) : null;
            })}
            {!filtered.length && <p className="empty-state">No files match this search.</p>}
          </div>
          <div className="explorer-footer">
            <GitBranch size={13} /> reference / educational
          </div>
        </aside>
        <div className="code-panel">
          <div className="code-tab-bar">
            <span>
              <FileCode2 size={14} />
              {selected.name}
            </span>
            <button className="text-button" onClick={() => void copy()}>
              {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy code"}
            </button>
          </div>
          <div className="code-breadcrumb">
            reference-engine <ChevronRight size={12} />
            <span>{selected.path}</span>
          </div>
          {copyError && <p role="alert">Clipboard unavailable. Select and copy the code below.</p>}
          <pre ref={codeRef} className="code-content" aria-label={`Source of ${selected.name}`}>
            <code>
              {selected.content.split("\n").map((line, i) => (
                <div data-line={i + 1} className={`code-line${reference?.path === selected.path && i + 1 >= reference.start && i + 1 <= reference.end ? " cited-line" : ""}`} key={i}>
                  <span className="line-number">{i + 1}</span>
                  <span
                    className={
                      line.trim().startsWith("//") ||
                      line.trim().startsWith("*") ||
                      line.trim().startsWith("/**") ||
                      line.trim().startsWith("--") ||
                      line.trim().startsWith("#")
                        ? "code-comment"
                        : ""
                    }
                  >
                    {highlightLine(line)}
                  </span>
                </div>
              ))}
            </code>
          </pre>
          <div className="code-status">
            <span>
              {selected.language} <span>·</span> UTF-8
            </span>
            <span>
              {selected.content.split("\n").length} lines <span>·</span> Read-only
            </span>
          </div>
        </div>
      </div>
      <CodeGuide file={selected} onReference={(ref) => {
        setReference(ref);
        setCopied(false);
        setCopyError(false);
        void navigate({ to: ".", search: (prev) => ({ ...prev, file: ref.path, q: "" }), replace: true, resetScroll: false });
      }} />
      </div>
      <div className="source-note">
        <Braces size={15} />
        <span>
          Educational reference engine. The browser imports these files as text; run the Java
          service locally to execute them.
        </span>
      </div>
    </section>
  );
}
function highlightLine(line: string) {
  return line
    .split(
      /(\b(?:public|private|final|class|return|if|else|while|new|long|int|void|import|package|for|true|false|null|def|try|catch|with|raise|CREATE|TABLE|NOT|NULL|CHECK|PRIMARY|KEY)\b|"[^"]*"|'[^']*')/g,
    )
    .map((part, i) => (
      <span
        key={i}
        className={
          /^["']/.test(part)
            ? "code-string"
            : /^(public|private|final|class|return|if|else|while|new|long|int|void|import|package|for|true|false|null|def|try|catch|with|raise|CREATE|TABLE|NOT|NULL|CHECK|PRIMARY|KEY)$/.test(
                  part,
                )
              ? "code-keyword"
              : undefined
        }
      >
        {part}
      </span>
    ));
}

function BenchmarkResults() {
  const memory = results.modes.memory;
  const postgres = results.modes.postgres;
  const fmt = (n: number, decimals = 0) =>
    n.toLocaleString("en-US", { maximumFractionDigits: decimals, minimumFractionDigits: decimals });
  const max = Math.max(memory.median.throughput, postgres.median.throughput);
  const measures = [
    ["p50 latency", memory.median.p50, postgres.median.p50],
    ["p95 latency", memory.median.p95, postgres.median.p95],
    ["p99 latency", memory.median.p99, postgres.median.p99],
    ["p99.9 latency", memory.median["p99.9"], postgres.median["p99.9"]],
  ] as const;
  const audit = postgres.runs[0]!.audit;
  return (
    <section id="benchmarks" className="section benchmarks">
      <div className="section-heading">
        <div>
          <SectionLabel number="04">MEASURE, THEN CLAIM</SectionLabel>
          <h2>Performance is a result. Not a promise.</h2>
        </div>
        <span className="outline-badge">
          <Check size={13} /> 6 MEASURED RUNS
        </span>
      </div>
      <p className="section-description">
        Median of three fresh runs per mode. Each run uses 2,000 warm-up requests and 10,000
        measured requests with the same seeded workload (42).
      </p>
      <div className="benchmark-comparison">
        <div className="benchmark-card">
          <h3>TCP response throughput</h3>
          <p className="form-note">Completed requests / second, including rejections</p>
          {(
            [
              ["Memory only", memory],
              ["PostgreSQL", postgres],
            ] as const
          ).map(([label, mode]) => (
            <div className="benchmark-bar-row" key={label}>
              <div>
                <span>{label}</span>
                <strong>{fmt(mode.median.throughput)}</strong>
              </div>
              <div className="benchmark-bar-track">
                <span style={{ width: `${(100 * mode.median.throughput) / max}%` }} />
              </div>
              <small>
                Run range: {fmt(mode.throughput_range[0]!)}–{fmt(mode.throughput_range[1]!)}
              </small>
            </div>
          ))}
        </div>
        <div className="benchmark-card">
          <h3>Round-trip latency</h3>
          <table className="benchmark-table">
            <thead>
              <tr>
                <th>Percentile</th>
                <th>Memory</th>
                <th>PostgreSQL</th>
              </tr>
            </thead>
            <tbody>
              {measures.map(([name, a, b]) => (
                <tr key={name}>
                  <td>{name}</td>
                  <td>{fmt(a, 2)} µs</td>
                  <td>{fmt(b, 2)} µs</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="benchmark-audit">
        <div>
          <span>COMPLETED / RUN</span>
          <strong>10,000</strong>
          <p>8,775 accepted · 1,225 expected cancellation rejections</p>
        </div>
        <div>
          <span>DURABLE TRADES / PG RUN</span>
          <strong>{fmt(audit.trades)}</strong>
          <p>{fmt(audit.journal_entries)} journal entries, including warm-up</p>
        </div>
        <div>
          <span>LEDGER AUDIT</span>
          <strong>0 mismatches</strong>
          <p>All three PostgreSQL runs reconciled</p>
        </div>
      </div>
      <p className="benchmark-note">
        <strong>Measurement context:</strong> {results.environment.java}; PostgreSQL{" "}
        {results.environment.postgres}; Python {results.environment.python}; shared Linux host.
        Single sequential localhost connection. Responses acknowledge matching, not a durable
        commit. Median database-mode shutdown (including backlog drain):{" "}
        {fmt(postgres.median_shutdown_seconds, 2)} s. These are local experimental results, not
        production throughput guarantees.
      </p>
      <div className="benchmark-command">
        <Terminal size={16} />
        <code>
          python benchmark.py --mode postgres --warm-up 2000 --orders 10000 --seed 42 --output
          run.json --samples run.csv
        </code>
      </div>
      <p className="source-note">
        All six individual summaries are available in the code explorer as benchmark-results.json.
        The Python tester also exports raw request timings.
      </p>
    </section>
  );
}
