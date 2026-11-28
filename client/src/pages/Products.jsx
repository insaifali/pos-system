import { useState } from "react";
import Icon from "../components/Icon";
import { Confirm, Dialog, Empty, Notice, Spinner, StockChip, useDebounced, useLoad } from "../components/ui";
import { ProductForm, SectionsDialog, StockDialog } from "../components/ProductDialogs";
import { api } from "../lib/api";
import { MOVEMENT_LABELS } from "../lib/constants";
import { dateTime, money, plural } from "../lib/format";
import { useAuth } from "../store/auth";
import { toast } from "../store/toast";

export default function Products() {
  const isManager = useAuth((s) => s.can("MANAGER"));
  const [search, setSearch] = useState("");
  const [section, setSection] = useState("");
  const [stock, setStock] = useState("");
  const [archived, setArchived] = useState(false);
  const q = useDebounced(search);

  const list = useLoad(() => api.products({ search: q, categoryId: section, stock, archived: archived ? 1 : "" }), [q, section, stock, archived]);
  const sections = useLoad(() => api.sections(), []);

  const [dialog, setDialog] = useState(null); // { type, product }
  const close = () => setDialog(null);
  const saved = () => {
    close();
    list.reload();
    sections.reload();
  };

  const products = list.data?.data || [];
  const sum = list.data?.summary;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2>{archived ? "Archived products" : "Products & stock"}</h2>
          <p>{archived ? "Products no longer sold. Old receipts still show them." : "Everything on your shelves, with prices and stock levels."}</p>
        </div>
        <div className="spacer" />
        {isManager ? (
          <>
            <button className="btn" onClick={() => setDialog({ type: "sections" })}>
              <Icon name="layers" size={18} /> Shelf sections
            </button>
            <button className="btn btn-primary" onClick={() => setDialog({ type: "form" })}>
              <Icon name="plus" size={18} /> Add product
            </button>
          </>
        ) : null}
      </div>

      {sum && !archived ? (
        <div className="stats">
          <div className="panel stat">
            <span className="stat-label">Products</span>
            <span className="stat-value">{sum.count}</span>
            <span className="stat-note">{plural(sum.units, "unit")} on the shelves</span>
          </div>
          <button className="panel stat" style={{ textAlign: "left", cursor: "pointer" }} onClick={() => setStock(stock === "low" ? "" : "low")}>
            <span className="stat-label">Running low</span>
            <span className="stat-value" style={{ color: sum.low ? "var(--turmeric-ink)" : undefined }}>{sum.low}</span>
            <span className="stat-note">{stock === "low" ? "Showing these — click to show all" : "At or below their reorder level"}</span>
          </button>
          <button className="panel stat" style={{ textAlign: "left", cursor: "pointer" }} onClick={() => setStock(stock === "out" ? "" : "out")}>
            <span className="stat-label">Out of stock</span>
            <span className="stat-value" style={{ color: sum.out ? "var(--chili)" : undefined }}>{sum.out}</span>
            <span className="stat-note">{stock === "out" ? "Showing these — click to show all" : "Can't be sold until restocked"}</span>
          </button>
          <div className="panel stat">
            <span className="stat-label">Stock value</span>
            <span className="stat-value">{money(isManager ? sum.costValueLKR : sum.retailValueLKR)}</span>
            <span className="stat-note">{isManager ? `LKR at cost (${money(sum.retailValueLKR)} at selling price)` : "LKR at selling price"}</span>
          </div>
        </div>
      ) : null}

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={18} />
          <input className="input input-search" placeholder="Name, SKU or barcode" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search products" />
        </div>
        <select className="select" value={section} onChange={(e) => setSection(e.target.value)} aria-label="Shelf section">
          <option value="">All sections</option>
          {(sections.data || []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <div className="segmented" aria-label="Stock level">
          {[
            ["", "Any stock"],
            ["low", "Low"],
            ["out", "Out"],
          ].map(([v, l]) => (
            <button key={v} className={stock === v ? "on" : ""} onClick={() => setStock(v)}>
              {l}
            </button>
          ))}
        </div>
        {isManager ? (
          <label className="check" style={{ marginLeft: "auto" }}>
            <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Show archived
          </label>
        ) : null}
      </div>

      {list.error ? <Notice tone="error">{list.error}</Notice> : null}

      <div className="panel">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Section</th>
                <th className="num">Price (LKR)</th>
                {isManager ? <th className="num">Cost (LKR)</th> : null}
                <th>Stock</th>
                <th className="num">Reorder at</th>
                {isManager ? <th className="right">Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className="clickable" onClick={() => setDialog({ type: "details", product: p })}>
                  <td>
                    <div className="cell-title">{p.name}</div>
                    <div className="cell-sub">
                      {p.sku}
                      {p.barcode ? `, barcode ${p.barcode}` : ""}
                    </div>
                  </td>
                  <td>{p.category?.name}</td>
                  <td className="num">
                    {p.promotion ? (
                      <>
                        <div className="strong">{money(p.salePriceLKR)}</div>
                        <div className="cell-sub">
                          <s>{money(p.priceLKR)}</s> {p.promotion.text}
                        </div>
                      </>
                    ) : (
                      <span className="strong">{money(p.priceLKR)}</span>
                    )}
                  </td>
                  {isManager ? <td className="num muted">{money(p.costLKR)}</td> : null}
                  <td>
                    <StockChip qty={p.stockQty} reorderLevel={p.reorderLevel} unit={p.unit} />
                  </td>
                  <td className="num muted">{p.reorderLevel}</td>
                  {isManager ? (
                    <td className="right nowrap" onClick={(e) => e.stopPropagation()}>
                      {archived ? (
                        <button
                          className="btn btn-sm"
                          onClick={async () => {
                            try {
                              await api.updateProduct(p.id, { active: true });
                              toast.ok(`${p.name} is back on sale`);
                              list.reload();
                            } catch (e) {
                              toast.error(e.message);
                            }
                          }}
                        >
                          Put back on sale
                        </button>
                      ) : (
                        <>
                          <button className="btn btn-sm" onClick={() => setDialog({ type: "stock", product: p })}>
                            Stock
                          </button>{" "}
                          <button className="btn btn-sm btn-ghost" onClick={() => setDialog({ type: "form", product: p })}>
                            Edit
                          </button>
                        </>
                      )}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {list.loading && !list.data ? <Spinner /> : null}
        {list.data && products.length === 0 ? (
          <Empty
            title={search || section || stock ? "No products match" : "No products yet"}
            action={
              isManager && !search && !section && !stock ? (
                <button className="btn btn-primary" onClick={() => setDialog({ type: "form" })}>
                  Add your first product
                </button>
              ) : null
            }
          >
            {search || section || stock ? "Try clearing the filters." : null}
          </Empty>
        ) : null}
      </div>

      {dialog?.type === "form" ? <ProductForm product={dialog.product} sections={sections.data || []} onClose={close} onSaved={saved} /> : null}
      {dialog?.type === "stock" ? <StockDialog product={dialog.product} onClose={close} onSaved={saved} /> : null}
      {dialog?.type === "sections" ? <SectionsDialog onClose={close} onChanged={() => { list.reload(); sections.reload(); }} /> : null}
      {dialog?.type === "details" ? (
        <ProductDetails
          id={dialog.product.id}
          isManager={isManager}
          onClose={close}
          onEdit={(p) => setDialog({ type: "form", product: p })}
          onStock={(p) => setDialog({ type: "stock", product: p })}
          onRemoved={saved}
        />
      ) : null}
    </div>
  );
}

function ProductDetails({ id, isManager, onClose, onEdit, onStock, onRemoved }) {
  const { data: p, error } = useLoad(() => api.product(id), [id]);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [removeError, setRemoveError] = useState(null);

  return (
    <Dialog
      drawer
      title={p?.name || "Product"}
      subtitle={p ? `${p.category?.name}, ${p.sku}` : ""}
      onClose={onClose}
      footer={
        p && isManager && p.active ? (
          <>
            <button className="btn btn-ghost" onClick={() => setConfirm(true)}>
              <Icon name="trash" size={18} /> Remove
            </button>
            <div style={{ flex: 1 }} />
            <button className="btn" onClick={() => onEdit(p)}>
              <Icon name="edit" size={18} /> Edit
            </button>
            <button className="btn btn-primary" onClick={() => onStock(p)}>
              Change stock
            </button>
          </>
        ) : null
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!p && !error ? <Spinner /> : null}
      {p ? (
        <>
          <dl className="kv">
            <dt>Selling price</dt>
            <dd>LKR {money(p.priceLKR)}</dd>
            {p.promotion ? (
              <>
                <dt>Offer price</dt>
                <dd>
                  LKR {money(p.salePriceLKR)} ({p.promotion.text})
                </dd>
              </>
            ) : null}
            {isManager ? (
              <>
                <dt>Cost price</dt>
                <dd>LKR {money(p.costLKR)}</dd>
                <dt>Margin</dt>
                <dd>{p.salePriceLKR > 0 ? Math.round(((p.salePriceLKR - p.costLKR) / p.salePriceLKR) * 100) : 0}%</dd>
              </>
            ) : null}
            <dt>In stock</dt>
            <dd>
              <StockChip qty={p.stockQty} reorderLevel={p.reorderLevel} unit={p.unit} />
            </dd>
            <dt>Reorder at</dt>
            <dd>{p.reorderLevel}</dd>
            <dt>Barcode</dt>
            <dd>{p.barcode || "—"}</dd>
          </dl>

          <h3 style={{ fontSize: 15, marginTop: 6 }}>Stock history</h3>
          {p.movements.length === 0 ? (
            <p className="muted small">No stock changes yet.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>What happened</th>
                  <th className="num">Change</th>
                  <th className="num">After</th>
                </tr>
              </thead>
              <tbody>
                {p.movements.map((m) => (
                  <tr key={m.id}>
                    <td className="small nowrap">{dateTime(m.createdAt)}</td>
                    <td>
                      <div>{MOVEMENT_LABELS[m.reason] || m.reason}</div>
                      <div className="cell-sub">{[m.note, m.user?.name].filter(Boolean).join(", ")}</div>
                    </td>
                    <td className={`num ${m.change > 0 ? "movement-up" : "movement-down"}`}>{m.change > 0 ? `+${m.change}` : m.change}</td>
                    <td className="num">{m.balance}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      ) : null}

      {confirm ? (
        <Confirm
          title={`Remove ${p.name}?`}
          message="If it has been sold before, it is archived instead so old receipts stay correct. You can put archived products back on sale later."
          confirmLabel="Remove product"
          busy={busy}
          error={removeError}
          onClose={() => setConfirm(false)}
          onConfirm={async () => {
            setBusy(true);
            try {
              const r = await api.removeProduct(p.id);
              toast.ok(r.archived ? `${p.name} archived` : `${p.name} deleted`);
              onRemoved();
            } catch (e) {
              setRemoveError(e.message);
              setBusy(false);
            }
          }}
        />
      ) : null}
    </Dialog>
  );
}
