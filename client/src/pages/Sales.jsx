import { useEffect, useState } from "react";
import Icon from "../components/Icon";
import { Confirm, Dialog, Empty, Field, Notice, SaleStatus, Spinner, useDebounced, useLoad } from "../components/ui";
import { PrintButtons, ReceiptView, useShop } from "../components/Receipt";
import { api } from "../lib/api";
import { PAYMENT_LABELS, PAYMENT_METHODS } from "../lib/constants";
import { date, dayKey, daysAgo, money, time } from "../lib/format";
import { useAuth } from "../store/auth";
import { toast } from "../store/toast";

const RANGES = [
  { id: "today", label: "Today", from: () => dayKey(), to: () => dayKey() },
  { id: "yesterday", label: "Yesterday", from: () => dayKey(daysAgo(1)), to: () => dayKey(daysAgo(1)) },
  { id: "7d", label: "Last 7 days", from: () => dayKey(daysAgo(6)), to: () => dayKey() },
  { id: "30d", label: "Last 30 days", from: () => dayKey(daysAgo(29)), to: () => dayKey() },
  { id: "all", label: "All time", from: () => "", to: () => "" },
];
const STATUSES = [
  ["", "All"],
  ["PAID", "Paid"],
  ["UNPAID", "Waiting for money"],
  ["VOIDED", "Voided"],
];
const PAGE = 30;

export default function Sales() {
  const [range, setRange] = useState("today");
  const [status, setStatus] = useState("");
  const [method, setMethod] = useState("");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [openId, setOpenId] = useState(null);
  const q = useDebounced(search);

  const r = RANGES.find((x) => x.id === range);
  const query = { from: r.from(), to: r.to(), status, method, search: q, take: PAGE };

  async function load(skip = 0) {
    setLoading(true);
    try {
      const res = await api.sales({ ...query, skip });
      setRows((old) => (skip ? [...old, ...res.data] : res.data));
      setMeta({ total: res.pagination.total, totals: res.totals });
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, status, method, q]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2>Sales history</h2>
          <p>Every bill from this till. Open one to reprint, mark it paid, or void it.</p>
        </div>
      </div>

      <div className="toolbar">
        <div className="segmented" role="tablist" aria-label="Date range">
          {RANGES.map((x) => (
            <button key={x.id} className={range === x.id ? "on" : ""} onClick={() => setRange(x.id)}>
              {x.label}
            </button>
          ))}
        </div>
        <select className="select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          {STATUSES.map(([v, l]) => (
            <option key={v} value={v}>
              {v ? l : "Any status"}
            </option>
          ))}
        </select>
        <select className="select" value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Payment method">
          <option value="">Any payment</option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
        <div className="search">
          <Icon name="search" size={18} />
          <input
            className="input input-search"
            placeholder="Receipt no., customer or product"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search sales"
          />
        </div>
      </div>

      {meta ? (
        <div className="stats">
          <div className="panel stat">
            <span className="stat-label">Bills</span>
            <span className="stat-value">{meta.totals.bills.toLocaleString("en-LK")}</span>
            <span className="stat-note">not counting voided bills</span>
          </div>
          <div className="panel stat">
            <span className="stat-label">Sales value</span>
            <span className="stat-value">{money(meta.totals.revenueLKR)}</span>
            <span className="stat-note">LKR</span>
          </div>
          <div className="panel stat">
            <span className="stat-label">Average bill</span>
            <span className="stat-value">{money(meta.totals.bills ? meta.totals.revenueLKR / meta.totals.bills : 0)}</span>
            <span className="stat-note">LKR</span>
          </div>
          <div className="panel stat">
            <span className="stat-label">Waiting for money</span>
            <span className="stat-value">{money(meta.totals.unpaidLKR)}</span>
            <span className="stat-note">credit and bank transfers</span>
          </div>
        </div>
      ) : null}

      {error ? <Notice tone="error">{error}</Notice> : null}

      <div className="panel">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Receipt</th>
                <th>Customer</th>
                <th className="num">Items</th>
                <th>Cashier</th>
                <th>Paid by</th>
                <th>Status</th>
                <th className="num">Total (LKR)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="clickable" onClick={() => setOpenId(s.id)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setOpenId(s.id)}>
                  <td className="nowrap">
                    <div className="cell-title">{time(s.createdAt)}</div>
                    <div className="cell-sub">{date(s.createdAt)}</div>
                  </td>
                  <td className="nowrap strong">{s.receiptNo}</td>
                  <td>{s.customerName || <span className="muted">Walk-in</span>}</td>
                  <td className="num">{s.itemCount}</td>
                  <td>{s.cashier?.name}</td>
                  <td>{PAYMENT_LABELS[s.payment?.method] || "—"}</td>
                  <td>
                    <SaleStatus status={s.status} />
                  </td>
                  <td className="num strong">{s.status === "VOIDED" ? <s className="muted">{money(s.totalLKR)}</s> : money(s.totalLKR)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && rows.length === 0 ? (
          <Empty icon="receipt" title="No bills here">
            Try a longer date range or clear the filters.
          </Empty>
        ) : null}
        {loading && rows.length === 0 ? <Spinner /> : null}
        {meta && rows.length < meta.total ? (
          <div className="panel-body row" style={{ justifyContent: "center" }}>
            <button className="btn" disabled={loading} onClick={() => load(rows.length)}>
              {loading ? "Loading…" : `Show more (${meta.total - rows.length} left)`}
            </button>
          </div>
        ) : null}
      </div>

      {openId ? (
        <SaleDetails
          id={openId}
          onClose={() => setOpenId(null)}
          onChanged={() => {
            load(0);
          }}
        />
      ) : null}
    </div>
  );
}

function SaleDetails({ id, onClose, onChanged }) {
  const { data: sale, error, reload } = useLoad(() => api.sale(id), [id]);
  const shop = useShop();
  const isManager = useAuth((s) => s.can("MANAGER"));
  const [action, setAction] = useState(null); // "paid" | "void"
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(null);

  async function run() {
    setBusy(true);
    setActionError(null);
    try {
      if (action === "paid") {
        await api.markPaid(id, text);
        toast.ok(`${sale.receiptNo} marked as paid`);
      } else {
        await api.voidSale(id, text);
        toast.ok(`${sale.receiptNo} voided — items are back in stock`);
      }
      setAction(null);
      setText("");
      reload();
      onChanged();
    } catch (e) {
      setActionError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      drawer
      title={sale ? sale.receiptNo : "Bill"}
      subtitle={sale ? `${date(sale.createdAt)} at ${time(sale.createdAt)}` : ""}
      onClose={onClose}
      footer={
        sale ? (
          <>
            {isManager && sale.status === "UNPAID" ? (
              <button className="btn btn-primary" onClick={() => setAction("paid")}>
                <Icon name="check" size={18} /> Mark paid
              </button>
            ) : null}
            {isManager && sale.status !== "VOIDED" ? (
              <button className="btn" onClick={() => setAction("void")}>
                <Icon name="ban" size={18} /> Void
              </button>
            ) : null}
            <PrintButtons saleId={sale.id} />
          </>
        ) : null
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!sale && !error ? <Spinner /> : null}
      {sale ? (
        <>
          <div className="row">
            <SaleStatus status={sale.status} />
            {sale.status === "UNPAID" && !isManager ? <span className="small muted">A manager marks this paid when the money arrives.</span> : null}
          </div>
          {sale.status === "VOIDED" ? (
            <Notice tone="warn">
              Voided by {sale.voidedBy?.name || "a manager"} on {date(sale.voidedAt)}: “{sale.voidReason}”. Items were returned to stock.
            </Notice>
          ) : null}
          {sale.note ? <Notice>Note: {sale.note}</Notice> : null}
          <ReceiptView sale={sale} shop={shop} />
        </>
      ) : null}

      {action ? (
        <Confirm
          title={action === "paid" ? "Mark this bill as paid?" : "Void this bill?"}
          message={
            action === "paid"
              ? `Confirm that LKR ${money(sale.totalLKR)} has been received for ${sale.receiptNo}.`
              : `All ${sale.itemCount} items go back into stock and the bill no longer counts as a sale. This can't be undone.`
          }
          confirmLabel={action === "paid" ? "Mark paid" : "Void bill"}
          danger={action === "void"}
          busy={busy}
          error={actionError}
          onConfirm={run}
          onClose={() => {
            setAction(null);
            setActionError(null);
            setText("");
          }}
        >
          <Field label={action === "paid" ? "Reference (optional)" : "Reason"} hint={action === "paid" ? "e.g. bank slip number, or “paid in cash”" : "Required — shown on the bill history"}>
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
          </Field>
        </Confirm>
      ) : null}
    </Dialog>
  );
}
