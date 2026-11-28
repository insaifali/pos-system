import { useState } from "react";
import { Link } from "react-router-dom";
import BarChart from "../components/BarChart";
import Icon from "../components/Icon";
import { Chip, Empty, Notice, Spinner, useLoad } from "../components/ui";
import { api } from "../lib/api";
import { PAYMENT_LABELS } from "../lib/constants";
import { dateTime, money, short } from "../lib/format";
import { toast } from "../store/toast";

function Change({ now, before }) {
  if (!before) return <span>No sales at this time yesterday</span>;
  const pct = Math.round(((now - before) / before) * 100);
  return (
    <span>
      <span className={pct >= 0 ? "up" : "down"}>
        {pct >= 0 ? "▲" : "▼"} {Math.abs(pct)}%
      </span>{" "}
      vs. this time yesterday
    </span>
  );
}

export default function Insights() {
  const { data: o, error, loading, reload } = useLoad(() => api.overview(), []);

  if (error) return <div className="page"><Notice tone="error">{error}</Notice></div>;
  if (!o) return <Spinner />;

  const marginPct = o.month.revenueLKR ? Math.round((o.month.grossProfitLKR / o.month.revenueLKR) * 100) : 0;
  const monthName = new Date().toLocaleDateString("en-LK", { month: "long" });
  const busiest = [...o.busyHours].sort((a, b) => b.bills - a.bills)[0];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2>How the shop is doing</h2>
          <p>Updated {dateTime(o.generatedAt)}. Voided bills are not counted.</p>
        </div>
        <div className="spacer" />
        <button className="btn" onClick={reload} disabled={loading}>
          <Icon name="refresh" size={18} /> Refresh
        </button>
      </div>

      <div className="stats">
        <div className="panel stat feature">
          <span className="stat-label">Sales today</span>
          <span className="stat-value">LKR {money(o.today.revenueLKR)}</span>
          <span className="stat-note">
            <Change now={o.today.revenueLKR} before={o.yesterdaySoFar.revenueLKR} />
          </span>
        </div>
        <div className="panel stat">
          <span className="stat-label">Bills today</span>
          <span className="stat-value">{o.today.bills}</span>
          <span className="stat-note">Average bill LKR {money(o.today.avgBillLKR)}</span>
        </div>
        <div className="panel stat">
          <span className="stat-label">Sales in {monthName}</span>
          <span className="stat-value">LKR {short(o.month.revenueLKR)}</span>
          <span className="stat-note">{o.month.bills.toLocaleString("en-LK")} bills, {o.month.items.toLocaleString("en-LK")} items</span>
        </div>
        <div className="panel stat">
          <span className="stat-label">Profit in {monthName}</span>
          <span className="stat-value">LKR {short(o.month.grossProfitLKR)}</span>
          <span className="stat-note">{marginPct}% of sales, after the cost of goods</span>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)", gap: 18 }}>
        <div className="panel">
          <div className="panel-head">
            <h2>Sales, last 14 days</h2>
            <div className="spacer" />
            <span className="small muted">LKR per day</span>
          </div>
          <div className="panel-body">
            <BarChart
              data={o.dailyRevenue.map((d, i) => {
                const day = new Date(`${d.date}T00:00:00`);
                const isToday = i === o.dailyRevenue.length - 1;
                return {
                  key: d.date,
                  label: isToday ? "Today" : day.toLocaleDateString("en-LK", { weekday: "short", day: "numeric" }),
                  value: d.revenueLKR,
                  tip: short(d.revenueLKR),
                  highlight: isToday,
                };
              })}
            />
          </div>
        </div>
        <div className="panel">
          <div className="panel-head">
            <h2>How customers pay</h2>
            <div className="spacer" />
            <span className="small muted">{monthName}</span>
          </div>
          <div className="panel-body stack">
            {o.paymentMix.length === 0 ? <p className="muted">No sales this month yet.</p> : null}
            {o.paymentMix.map((m) => (
              <div className="mix-row" key={m.method}>
                <span>{PAYMENT_LABELS[m.method] || m.method}</span>
                <div className="meter">
                  <i style={{ width: `${m.share}%` }} />
                </div>
                <span className="right strong num">{m.share}%</span>
              </div>
            ))}
            {busiest?.bills ? (
              <p className="small muted" style={{ marginTop: 6 }}>
                Busiest hour over the last 30 days: <strong>{String(busiest.hour).padStart(2, "0")}:00–{String(busiest.hour + 1).padStart(2, "0")}:00</strong>
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: "start" }}>
        <div className="panel">
          <div className="panel-head">
            <h2>Restock first</h2>
            <div className="spacer" />
            <Chip tone={o.stock.out ? "red" : ""}>{o.stock.out} out</Chip>
            <Chip tone={o.stock.low ? "amber" : ""}>{o.stock.low} low</Chip>
          </div>
          {o.stock.restock.length === 0 ? (
            <Empty icon="check" title="Shelves look good">Nothing is running low.</Empty>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="num">In stock</th>
                  <th className="num">Lasts</th>
                  <th className="num">Order</th>
                </tr>
              </thead>
              <tbody>
                {o.stock.restock.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="cell-title">{p.name}</div>
                      <div className="cell-sub">
                        sells ~{Math.round(p.forecast.expectedUnits)} in the next 7 days{p.forecast.reasons.length ? ` (${p.forecast.reasons.join(", ")})` : ""}
                      </div>
                    </td>
                    <td className="num">{p.stockQty}</td>
                    <td className="num">{p.stockQty <= 0 ? <Chip tone="red">Out</Chip> : p.daysLeft === null ? "—" : p.daysLeft < 1 ? <Chip tone="red">Today</Chip> : `${p.daysLeft} d`}</td>
                    <td className="num strong">{p.reorderQty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="panel-body small muted" style={{ borderTop: "1px solid var(--line-2)" }}>
            “Order” covers the next two weeks plus your reorder level, based on recent sales and the Sri Lankan calendar (festivals, salary week, Poya).{" "}
            <Link to="/products">Change stock in Products</Link>
          </div>
        </div>

        <div className="stack">
          <div className="panel">
            <div className="panel-head">
              <h2>Best sellers</h2>
              <div className="spacer" />
              <span className="small muted">last 30 days</span>
            </div>
            <table className="table">
              <tbody>
                {o.topProducts.map((p, i) => (
                  <tr key={p.productId}>
                    <td className="muted num" style={{ width: 28 }}>{i + 1}</td>
                    <td className="cell-title">{p.name}</td>
                    <td className="num muted">{p.qty} sold</td>
                    <td className="num strong">{money(p.revenueLKR)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="panel">
            <div className="panel-head">
              <h2>Waiting for money</h2>
              <div className="spacer" />
              <span className="strong num">LKR {money(o.unpaid.totalLKR)}</span>
            </div>
            {o.unpaid.count === 0 ? (
              <Empty icon="check" title="Nothing owed">Every bill is paid.</Empty>
            ) : (
              <table className="table">
                <tbody>
                  {o.unpaid.items.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <div className="cell-title">{s.customerName || PAYMENT_LABELS[s.method]}</div>
                        <div className="cell-sub">{s.receiptNo}</div>
                      </td>
                      <td className="muted small">{s.daysWaiting === 0 ? "today" : `${s.daysWaiting} day${s.daysWaiting === 1 ? "" : "s"}`}</td>
                      <td className="num strong">{money(s.totalLKR)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {o.unpaid.count > o.unpaid.items.length ? (
              <div className="panel-body small">
                <Link to="/sales">See all {o.unpaid.count} in Sales</Link>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <AiSummary />
    </div>
  );
}

function AiSummary() {
  const { data, reload } = useLoad(() => api.aiSummary(), []);
  const [busy, setBusy] = useState(false);
  if (!data) return null;
  return (
    <div className="panel">
      <div className="panel-head">
        <Icon name="sparkle" />
        <h2>Summary in plain words</h2>
        <div className="spacer" />
        {data.summary ? <span className="small muted">Written {dateTime(data.summary.createdAt)}</span> : null}
        <button
          className="btn btn-sm"
          disabled={!data.configured || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await api.writeAiSummary();
              reload();
            } catch (e) {
              toast.error(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Writing…" : data.summary ? "Write a new one" : "Write summary"}
        </button>
      </div>
      <div className="panel-body">
        {!data.configured ? (
          <Notice>
            Optional: add an <strong>ANTHROPIC_API_KEY</strong> to the <code>.env</code> file and restart to get a short written summary of these numbers. Everything else on this page works without it.
          </Notice>
        ) : data.summary ? (
          <div className="ai-box">{data.summary.text}</div>
        ) : (
          <p className="muted">No summary yet. It needs an internet connection; the last one stays here when you're offline.</p>
        )}
      </div>
    </div>
  );
}
