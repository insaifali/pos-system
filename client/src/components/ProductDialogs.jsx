/** Dialogs for the Products screen: add/edit, change stock, shelf sections. */
import { useState } from "react";
import Icon from "./Icon";
import { Dialog, Field, MoneyInput, Notice, useLoad } from "./ui";
import { api } from "../lib/api";
import { STOCK_REASONS, UNITS } from "../lib/constants";
import { toNum } from "../lib/format";
import { toast } from "../store/toast";

export function ProductForm({ product, sections, onClose, onSaved }) {
  const isNew = !product;
  const [f, setF] = useState(() => ({
    name: product?.name || "",
    categoryId: product?.categoryId || sections[0]?.id || "",
    unit: product?.unit || "each",
    priceLKR: product ? String(product.priceLKR) : "",
    costLKR: product?.costLKR != null ? String(product.costLKR) : "",
    barcode: product?.barcode || "",
    sku: product?.sku || "",
    reorderLevel: String(product?.reorderLevel ?? 10),
    stockQty: "0",
    allowBelowCost: false,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v?.target ? (v.target.type === "checkbox" ? v.target.checked : v.target.value) : v }));

  const price = toNum(f.priceLKR);
  const cost = toNum(f.costLKR);
  const margin = price > 0 && f.costLKR !== "" ? Math.round(((price - cost) / price) * 100) : null;

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = {
      name: f.name,
      categoryId: f.categoryId,
      unit: f.unit,
      priceLKR: f.priceLKR,
      costLKR: f.costLKR || 0,
      barcode: f.barcode,
      reorderLevel: f.reorderLevel || 0,
      allowBelowCost: f.allowBelowCost,
      ...(f.sku.trim() && { sku: f.sku }),
      ...(isNew && { stockQty: f.stockQty || 0 }),
    };
    try {
      const saved = isNew ? await api.addProduct(body) : await api.updateProduct(product.id, body);
      toast.ok(isNew ? `${saved.name} added` : `${saved.name} saved`);
      onSaved(saved);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={isNew ? "Add product" : `Edit ${product.name}`}
      size="lg"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save} disabled={busy}>
            {busy ? "Saving…" : isNew ? "Add product" : "Save changes"}
          </button>
        </>
      }
    >
      {sections.length === 0 ? <Notice tone="warn">Create a shelf section first (Shelf sections button).</Notice> : null}
      <form className="stack" onSubmit={save}>
        <Field label="Product name">
          <input className="input" value={f.name} onChange={set("name")} placeholder="e.g. Nadu rice 5 kg" autoFocus required />
        </Field>
        <div className="grid-3">
          <Field label="Shelf section">
            <select className="select" value={f.categoryId} onChange={set("categoryId")}>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Sold per">
            <select className="select" value={f.unit} onChange={set("unit")}>
              {UNITS.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </Field>
          <Field label="Reorder when stock falls to" hint="Shows as “low stock” at this level">
            <input className="input num" type="number" min="0" value={f.reorderLevel} onChange={set("reorderLevel")} />
          </Field>
        </div>
        <div className="grid-3">
          <Field label="Selling price (LKR)">
            <MoneyInput value={f.priceLKR} onChange={set("priceLKR")} required />
          </Field>
          <Field label="Cost price (LKR)" hint={margin !== null ? `Margin ${margin}%` : "What you pay the supplier"}>
            <MoneyInput value={f.costLKR} onChange={set("costLKR")} />
          </Field>
          {isNew ? (
            <Field label="Stock on the shelf now">
              <input className="input num" type="number" min="0" value={f.stockQty} onChange={set("stockQty")} />
            </Field>
          ) : (
            <Field label="Stock" hint="Change it with the Stock button so every change is recorded">
              <input className="input num" value={product.stockQty} disabled />
            </Field>
          )}
        </div>
        <div className="grid-2">
          <Field label="Barcode" hint="Click here and scan the pack, or leave empty">
            <input className="input" value={f.barcode} onChange={set("barcode")} inputMode="numeric" />
          </Field>
          <Field label="SKU" hint={isNew ? "Leave empty to create one (P-0001…)" : undefined}>
            <input className="input" value={f.sku} onChange={set("sku")} />
          </Field>
        </div>
        {f.costLKR !== "" && cost > price && price > 0 ? (
          <label className="check">
            <input type="checkbox" checked={f.allowBelowCost} onChange={set("allowBelowCost")} />
            Sell below cost (cost is higher than the selling price)
          </label>
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

export function StockDialog({ product, onClose, onSaved }) {
  const [reason, setReason] = useState("RECEIVED");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const n = parseInt(qty, 10);
  const valid = Number.isInteger(n) && (reason === "ADJUSTED" ? n >= 0 : n > 0);
  const next = !valid ? null : reason === "ADJUSTED" ? n : reason === "DAMAGED" ? product.stockQty - n : product.stockQty + n;
  const r = STOCK_REASONS.find((x) => x.value === reason);

  async function save(e) {
    e?.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await api.changeStock(product.id, { reason, qty: n, note });
      toast.ok(`${saved.name}: stock is now ${saved.stockQty}`);
      onSaved(saved);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Dialog
      title="Change stock"
      subtitle={`${product.name} — ${product.stockQty} on the shelf now`}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save} disabled={busy || !valid || next < 0}>
            {busy ? "Saving…" : "Save stock"}
          </button>
        </>
      }
    >
      <form className="stack" onSubmit={save}>
        <div className="methods" style={{ gridTemplateColumns: "repeat(2, 1fr)" }} role="radiogroup" aria-label="Why is the stock changing?">
          {STOCK_REASONS.map((x) => (
            <button type="button" key={x.value} role="radio" aria-checked={reason === x.value} className={`method ${reason === x.value ? "on" : ""}`} onClick={() => setReason(x.value)}>
              {x.label}
              <span className="small" style={{ fontWeight: 500, opacity: 0.8 }}>{x.hint}</span>
            </button>
          ))}
        </div>
        <Field label={reason === "ADJUSTED" ? "How many did you count?" : `${r.verb} how many?`}>
          <input className="input input-lg" type="number" min="0" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus />
        </Field>
        <Field label="Note (optional)" hint="e.g. supplier name or invoice number">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {next !== null ? (
          <div className={`change ${next < 0 ? "short" : ""}`}>
            <span className="strong">Stock after saving</span>
            <strong>{next}</strong>
          </div>
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

export function SectionsDialog({ onClose, onChanged }) {
  const { data, reload } = useLoad(() => api.sections(), []);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState(null);

  async function act(fn, okText) {
    setError(null);
    try {
      await fn();
      if (okText) toast.ok(okText);
      reload();
      onChanged();
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  }

  return (
    <Dialog title="Shelf sections" subtitle="Group products the way your shelves are laid out" onClose={onClose}>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) act(() => api.addSection(name), `Added ${name}`).then((ok) => ok && setName(""));
        }}
      >
        <input className="input" style={{ flex: 1 }} placeholder="New section, e.g. Frozen food" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn btn-primary">
          <Icon name="plus" size={18} /> Add
        </button>
      </form>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <table className="table">
        <tbody>
          {(data || []).map((s) => (
            <tr key={s.id}>
              <td>
                {editing?.id === s.id ? (
                  <input
                    className="input"
                    value={editing.name}
                    autoFocus
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") act(() => api.renameSection(s.id, editing.name), "Section renamed").then((ok) => ok && setEditing(null));
                      if (e.key === "Escape") setEditing(null);
                    }}
                  />
                ) : (
                  <span className="strong">{s.name}</span>
                )}
              </td>
              <td className="muted small nowrap">{s.productCount} products</td>
              <td className="right nowrap">
                {editing?.id === s.id ? (
                  <button className="btn btn-sm" onClick={() => act(() => api.renameSection(s.id, editing.name), "Section renamed").then((ok) => ok && setEditing(null))}>
                    Save
                  </button>
                ) : (
                  <button className="icon-btn" title="Rename" aria-label={`Rename ${s.name}`} onClick={() => setEditing({ id: s.id, name: s.name })}>
                    <Icon name="edit" size={18} />
                  </button>
                )}
                <button
                  className="icon-btn"
                  title={s.productCount ? "Move its products first" : "Delete"}
                  aria-label={`Delete ${s.name}`}
                  disabled={s.productCount > 0}
                  onClick={() => act(() => api.removeSection(s.id), `Deleted ${s.name}`)}
                >
                  <Icon name="trash" size={18} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Dialog>
  );
}
