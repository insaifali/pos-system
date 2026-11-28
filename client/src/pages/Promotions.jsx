import { useState } from "react";
import Icon from "../components/Icon";
import { Chip, Dialog, Empty, Field, MoneyInput, Notice, Spinner, useLoad } from "../components/ui";
import { api } from "../lib/api";
import { date, dayKey, daysAgo, money } from "../lib/format";
import { toast } from "../store/toast";

const STATE = { LIVE: ["Running", "green"], SCHEDULED: ["Starts later", "blue"], ENDED: ["Ended", ""] };

export default function Promotions() {
  const promos = useLoad(() => api.promotions(), []);
  const ideas = useLoad(() => api.promotionIdeas(), []);
  const [creating, setCreating] = useState(null); // {} or { productId, value }

  const live = (promos.data || []).filter((p) => p.state !== "ENDED");
  const ended = (promos.data || []).filter((p) => p.state === "ENDED");

  async function end(p) {
    try {
      await api.endPromotion(p.id);
      toast.ok(`Offer on ${p.product.name} ended`);
      promos.reload();
      ideas.reload();
    } catch (e) {
      toast.error(e.message);
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2>Offers & promotions</h2>
          <p>Price cuts show on the till automatically and are printed on the receipt as savings.</p>
        </div>
        <div className="spacer" />
        <button className="btn btn-primary" onClick={() => setCreating({})}>
          <Icon name="plus" size={18} /> New offer
        </button>
      </div>

      {promos.error ? <Notice tone="error">{promos.error}</Notice> : null}

      <div className="panel">
        <div className="panel-head">
          <h2>Current offers</h2>
          <span className="muted small">{live.length} running or scheduled</span>
        </div>
        {!promos.data ? <Spinner /> : null}
        {promos.data && live.length === 0 ? (
          <Empty icon="tag" title="No offers running">
            Start one yourself, or use the suggestions below to clear slow stock.
          </Empty>
        ) : null}
        {live.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Offer</th>
                  <th className="num">Normal price</th>
                  <th className="num">Offer price</th>
                  <th>Ends</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {live.map((p) => (
                  <tr key={p.id}>
                    <td className="cell-title">{p.product.name}</td>
                    <td>{p.text}</td>
                    <td className="num muted">{money(p.product.priceLKR)}</td>
                    <td className="num strong">{money(p.salePriceLKR)}</td>
                    <td>{p.endsAt ? date(p.endsAt) : <span className="muted">Until you end it</span>}</td>
                    <td>
                      <Chip tone={STATE[p.state][1]} dot>
                        {STATE[p.state][0]}
                      </Chip>
                    </td>
                    <td className="right">
                      <button className="btn btn-sm" onClick={() => end(p)}>
                        End offer
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      <div className="grid-2" style={{ alignItems: "start" }}>
        <div className="panel">
          <div className="panel-head">
            <h2>Slow-moving stock</h2>
          </div>
          <div className="panel-body stack">
            <p className="muted small">More stock than you'll sell in the next six weeks at today's pace. A small discount frees up cash and shelf space.</p>
            {!ideas.data ? <Spinner /> : null}
            {ideas.data?.slowMovers.length === 0 ? <p className="muted">Nothing is moving slowly right now.</p> : null}
            {ideas.data?.slowMovers.map((s) => (
              <div key={s.id} className="row-between" style={{ borderTop: "1px solid var(--line-2)", paddingTop: 12 }}>
                <div>
                  <div className="strong">{s.name}</div>
                  <div className="small muted">
                    {s.stockQty} in stock, selling about {s.avgPerDay < 0.1 ? "less than 1 a week" : `${Math.round(s.avgPerDay * 7)} a week`}
                    {s.daysLeft ? `, lasts ~${s.daysLeft} days` : ""}
                  </div>
                </div>
                <button className="btn btn-sm" onClick={() => setCreating({ productId: s.id, type: "PERCENT", value: "10", label: "Clearance" })}>
                  Make an offer
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <h2>Often bought together</h2>
          </div>
          <div className="panel-body stack">
            <p className="muted small">From the last 90 days of bills. Shelve these near each other, or offer one when the other is bought.</p>
            {!ideas.data ? <Spinner /> : null}
            {ideas.data?.boughtTogether.length === 0 ? <p className="muted">Not enough bills yet to spot pairs.</p> : null}
            {ideas.data?.boughtTogether.map((p) => (
              <div key={`${p.productA.id}${p.productB.id}`} style={{ borderTop: "1px solid var(--line-2)", paddingTop: 12 }}>
                <div className="strong">
                  {p.productA.name} + {p.productB.name}
                </div>
                <div className="small muted">
                  On {p.bills} bills ({p.share}% of all bills), {p.lift}× more often than chance
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {ended.length ? (
        <details className="panel">
          <summary className="panel-head" style={{ cursor: "pointer" }}>
            <h2>Ended in the last 30 days ({ended.length})</h2>
          </summary>
          <div className="table-wrap">
            <table className="table">
              <tbody>
                {ended.map((p) => (
                  <tr key={p.id}>
                    <td className="cell-title">{p.product.name}</td>
                    <td>{p.text}</td>
                    <td className="muted">Started {date(p.startsAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ) : null}

      {creating ? (
        <NewOffer
          preset={creating}
          onClose={() => setCreating(null)}
          onSaved={() => {
            setCreating(null);
            promos.reload();
            ideas.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function NewOffer({ preset, onClose, onSaved }) {
  const products = useLoad(() => api.products(), []);
  const [f, setF] = useState({ productId: preset.productId || "", type: preset.type || "PERCENT", value: preset.value || "", label: preset.label || "", endsOn: dayKey(daysAgo(-14)) });
  const [noEnd, setNoEnd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const product = (products.data?.data || []).find((p) => p.id === f.productId);
  const v = parseFloat(f.value) || 0;
  const preview = product ? Math.max(0, f.type === "PERCENT" ? product.priceLKR * (1 - v / 100) : product.priceLKR - v) : null;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api.startPromotion({ ...f, endsOn: noEnd ? undefined : f.endsOn });
      toast.ok(`Offer started on ${product?.name}`);
      onSaved();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <Dialog
      title="New offer"
      subtitle="Starting a new offer replaces any offer already on that product."
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save} disabled={busy || !f.productId || !v}>
            {busy ? "Starting…" : "Start offer"}
          </button>
        </>
      }
    >
      <Field label="Product">
        <select className="select" value={f.productId} onChange={(e) => setF({ ...f, productId: e.target.value })}>
          <option value="">Choose a product…</option>
          {(products.data?.data || []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} (LKR {money(p.priceLKR)})
            </option>
          ))}
        </select>
      </Field>
      <div className="grid-2">
        <Field label="Discount type">
          <div className="segmented">
            <button type="button" className={f.type === "PERCENT" ? "on" : ""} onClick={() => setF({ ...f, type: "PERCENT" })}>
              Percent off
            </button>
            <button type="button" className={f.type === "AMOUNT" ? "on" : ""} onClick={() => setF({ ...f, type: "AMOUNT" })}>
              Rupees off
            </button>
          </div>
        </Field>
        <Field label={f.type === "PERCENT" ? "Percent off" : "Rupees off each"}>
          <MoneyInput value={f.value} onChange={(value) => setF({ ...f, value })} />
        </Field>
      </div>
      <Field label="Name on the receipt (optional)" hint="e.g. Avurudu special, Weekend deal">
        <input className="input" value={f.label} maxLength={40} onChange={(e) => setF({ ...f, label: e.target.value })} />
      </Field>
      <div className="grid-2" style={{ alignItems: "end" }}>
        <Field label="Last day of the offer">
          <input className="input" type="date" value={f.endsOn} min={dayKey()} disabled={noEnd} onChange={(e) => setF({ ...f, endsOn: e.target.value })} />
        </Field>
        <label className="check" style={{ height: 42 }}>
          <input type="checkbox" checked={noEnd} onChange={(e) => setNoEnd(e.target.checked)} /> Run until I end it
        </label>
      </div>
      {preview !== null && v > 0 ? (
        <div className="change">
          <span className="strong">Customers pay</span>
          <strong>
            LKR {money(preview)} <span className="small muted">instead of {money(product.priceLKR)}</span>
          </strong>
        </div>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </Dialog>
  );
}
