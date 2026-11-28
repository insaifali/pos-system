import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Icon from "../components/Icon";
import { Confirm, Dialog, Empty, Notice, Spinner } from "../components/ui";
import PaymentDialog from "../components/PaymentDialog";
import { PrintButtons, ReceiptView, useShop } from "../components/Receipt";
import { api } from "../lib/api";
import { billTotals } from "../lib/pricing";
import { money, rupees, toNum } from "../lib/format";
import { useBill } from "../store/bill";
import { toast } from "../store/toast";

/** The checkout screen: shelf on the left, the bill slip on the right. */
export default function Till() {
  const [products, setProducts] = useState(null);
  const [sections, setSections] = useState([]);
  const [section, setSection] = useState("all");
  const [query, setQuery] = useState("");
  const [loadError, setLoadError] = useState(null);
  const [paying, setPaying] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [done, setDone] = useState(null); // completed sale
  const searchRef = useRef(null);
  const billLinesRef = useRef(null);
  const revealNewLine = useRef(false);

  const { lines, add, setQty, remove, clear, refresh } = useBill();
  const totals = billTotals(lines);

  useLayoutEffect(() => {
    const list = billLinesRef.current;
    if (revealNewLine.current && list) {
      revealNewLine.current = false;
      list.scrollTop = list.scrollHeight;
    }
  }, [lines]);

  const loadShelf = useCallback(async () => {
    try {
      const [res, secs] = await Promise.all([api.products(), api.sections()]);
      setProducts(res.data);
      setSections(secs);
      refresh(new Map(res.data.map((p) => [p.id, p])));
      setLoadError(null);
    } catch (e) {
      setLoadError(e.message);
    }
  }, [refresh]);

  useEffect(() => {
    loadShelf();
  }, [loadShelf]);

  const visible = useMemo(() => {
    if (!products) return [];
    const q = query.trim().toLowerCase();
    return products.filter(
      (p) =>
        (section === "all" || p.categoryId === section) &&
        (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.barcode || "").includes(q)),
    );
  }, [products, section, query]);

  const counts = useMemo(() => {
    const c = new Map();
    for (const p of products || []) c.set(p.categoryId, (c.get(p.categoryId) || 0) + 1);
    return c;
  }, [products]);

  /** Add one, but never more than the shelf holds. */
  const addToBill = useCallback(
    (product) => {
      const inBill = useBill.getState().qtyOf(product.id);
      if (inBill + 1 > product.stockQty) {
        toast.error(product.stockQty <= 0 ? `${product.name} is out of stock` : `Only ${product.stockQty} × ${product.name} in stock`);
        return;
      }
      if (inBill === 0) revealNewLine.current = true;
      add(product, 1);
    },
    [add],
  );

  /** Enter in the search box: exact barcode/SKU first, else the only match. */
  function onSearchEnter() {
    const q = query.trim();
    if (!q || !products) return;
    const exact = products.find((p) => p.barcode === q || p.sku.toLowerCase() === q.toLowerCase());
    const pick = exact || (visible.length === 1 ? visible[0] : null);
    if (pick) {
      addToBill(pick);
      setQuery("");
    } else if (/^\d{6,}$/.test(q)) {
      toast.error(`No product with barcode ${q}`);
      setQuery("");
    }
  }

  // Keyboard: F2 = search/scan, F9 = take payment
  useEffect(() => {
    const onKey = (e) => {
      if (document.querySelector(".overlay")) return;
      if (e.key === "F2") {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === "F9" && useBill.getState().lines.length) {
        e.preventDefault();
        setPaying(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function pay(details) {
    try {
      const sale = await api.checkout({
        items: lines.map((l) => ({ productId: l.product.id, qty: l.qty })),
        ...details,
      });
      clear();
      setPaying(false);
      setDone(sale);
      toast.ok(sale.status === "PAID" ? `Sale ${sale.receiptNo} complete` : `Sale ${sale.receiptNo} saved as unpaid`);
      loadShelf();
    } catch (e) {
      // Stock or prices changed on another till — refresh so the bill is correct.
      if (e.status === 409) loadShelf();
      throw e;
    }
  }

  return (
    <div className="till">
      <section className="till-shelf" aria-label="Products">
        <div className="scan-row">
          <div className="search">
            <Icon name="barcode" />
            <input
              ref={searchRef}
              className="input input-search"
              placeholder="Scan a barcode or type a product name"
              value={query}
              autoFocus
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onSearchEnter();
                if (e.key === "Escape") setQuery("");
              }}
              aria-label="Scan or search products"
            />
          </div>
          <span className="row small muted nowrap" title="Keyboard shortcuts">
            <span className="kbd">F2</span> scan <span className="kbd">F9</span> pay
          </span>
        </div>

        <div className="shelf-tabs" role="tablist" aria-label="Shelf sections">
          <button className={`shelf-tab ${section === "all" ? "on" : ""}`} onClick={() => setSection("all")}>
            Everything<span>{products?.length ?? ""}</span>
          </button>
          {sections
            .filter((s) => counts.get(s.id))
            .map((s) => (
              <button key={s.id} className={`shelf-tab ${section === s.id ? "on" : ""}`} onClick={() => setSection(s.id)}>
                {s.name}
                <span>{counts.get(s.id)}</span>
              </button>
            ))}
        </div>

        {loadError ? <Notice tone="error">{loadError}</Notice> : null}
        {!products && !loadError ? <Spinner /> : null}
        {products && visible.length === 0 ? (
          <Empty icon="search" title="Nothing matches">
            {products.length === 0 ? "Add products in Products first." : "Try another name, or scan the barcode."}
          </Empty>
        ) : null}

        <div className="tiles">
          {visible.map((p) => {
            const inBill = lines.find((l) => l.product.id === p.id)?.qty || 0;
            const out = p.stockQty <= 0;
            return (
              <button
                key={p.id}
                className={`tile ${inBill ? "in-bill" : ""}`}
                onClick={() => addToBill(p)}
                disabled={out}
                title={out ? "Out of stock" : `Add ${p.name}`}
              >
                <span className="tile-name">{p.name}</span>
                <span className={`tile-meta ${!out && p.stockQty <= p.reorderLevel ? "low" : ""}`}>
                  {p.stockQty <= 0 ? "Out of stock" : p.stockQty <= p.reorderLevel ? `Only ${p.stockQty} left` : `${p.stockQty} ${p.unit === "each" ? "in stock" : p.unit}`}
                </span>
                {p.promotion ? <span className="price-tag">{p.promotion.type === "PERCENT" ? `${p.promotion.value}% off` : `Rs ${p.promotion.value} off`}</span> : null}
                <span className="tile-price">
                  <strong>Rs {rupees(p.salePriceLKR)}</strong>
                  {p.promotion ? <s>{rupees(p.priceLKR)}</s> : null}
                </span>
                {inBill ? <span className="tile-count" aria-label={`${inBill} on bill`}>{inBill}</span> : null}
              </button>
            );
          })}
        </div>
      </section>

      <aside className="bill-side" aria-label="Current bill">
        <div className="bill">
          <div className="bill-head">
            <h2>Bill</h2>
            <span className="muted small">{totals.items ? `${totals.items} item${totals.items === 1 ? "" : "s"}` : "empty"}</span>
            <div className="spacer" />
            {lines.length ? (
              <button className="btn btn-ghost btn-sm" onClick={() => setConfirmClear(true)}>
                Clear
              </button>
            ) : null}
          </div>

          <div className="bill-lines" ref={billLinesRef}>
            {lines.length === 0 ? (
              <Empty icon="till" title="Ready for the next customer">
                Scan a barcode or tap a product to start a bill.
              </Empty>
            ) : (
              lines.map(({ product: p, qty }) => (
                <div className="bill-line" key={p.id}>
                  <div className="bill-line-name">{p.name}</div>
                  <div className="bill-line-total">{money(toNum(p.salePriceLKR) * qty)}</div>
                  <div className="bill-line-sub">
                    <div className="qty">
                      <button onClick={() => setQty(p.id, qty - 1)} aria-label={`One less ${p.name}`}>
                        <Icon name="minus" size={16} />
                      </button>
                      <input
                        value={qty}
                        inputMode="numeric"
                        aria-label={`Quantity of ${p.name}`}
                        onChange={(e) => {
                          const n = parseInt(e.target.value.replace(/\D/g, ""), 10);
                          if (Number.isNaN(n)) return;
                          if (n > p.stockQty) toast.error(`Only ${p.stockQty} × ${p.name} in stock`);
                          setQty(p.id, Math.min(n, p.stockQty));
                        }}
                        onFocus={(e) => e.target.select()}
                      />
                      <button onClick={() => addToBill(p)} aria-label={`One more ${p.name}`}>
                        <Icon name="plus" size={16} />
                      </button>
                    </div>
                    <span>× {money(p.salePriceLKR)}</span>
                    {p.promotion ? <span className="promo">{p.promotion.type === "PERCENT" ? `${p.promotion.value}% off` : `Rs ${p.promotion.value} off`}</span> : null}
                    <span className="spacer" />
                    <button className="icon-btn" onClick={() => remove(p.id)} aria-label={`Remove ${p.name}`} title="Remove">
                      <Icon name="trash" size={17} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="bill-sums">
            {totals.savings > 0 ? (
              <>
                <div className="line">
                  <span>Before offers</span>
                  <span>{money(totals.subtotal)}</span>
                </div>
                <div className="line saving">
                  <span>Offers saved</span>
                  <span>−{money(totals.savings)}</span>
                </div>
              </>
            ) : null}
            <div className="bill-total">
              <span>Total</span>
              <strong>
                <small>LKR</small>
                {money(totals.total)}
              </strong>
            </div>
          </div>
        </div>

        <button className="btn btn-primary btn-block pay-btn" disabled={!lines.length} onClick={() => setPaying(true)}>
          Take payment <span className="kbd">F9</span>
        </button>
      </aside>

      {paying ? <PaymentDialog total={totals.total} items={totals.items} onPay={pay} onClose={() => setPaying(false)} /> : null}

      {confirmClear ? (
        <Confirm
          title="Clear this bill?"
          message="All items will be removed from the bill. Nothing has been charged."
          confirmLabel="Clear bill"
          onConfirm={() => {
            clear();
            setConfirmClear(false);
            searchRef.current?.focus();
          }}
          onClose={() => setConfirmClear(false)}
        />
      ) : null}

      {done ? (
        <SaleDone
          sale={done}
          onClose={() => {
            setDone(null);
            setTimeout(() => searchRef.current?.focus(), 0);
          }}
        />
      ) : null}
    </div>
  );
}

function SaleDone({ sale, onClose }) {
  const shop = useShop();
  const p = sale.payment;
  return (
    <Dialog
      title={sale.status === "PAID" ? "Sale complete" : "Saved as unpaid"}
      subtitle={sale.receiptNo}
      onClose={onClose}
      footer={
        <>
          <PrintButtons saleId={sale.id} />
          <button className="btn btn-primary" onClick={onClose} autoFocus>
            Next customer
          </button>
        </>
      }
    >
      {p?.changeLKR != null && toNum(p.changeLKR) > 0 ? (
        <div className="change">
          <span className="strong">Give back change</span>
          <strong>LKR {money(p.changeLKR)}</strong>
        </div>
      ) : null}
      <ReceiptView sale={sale} shop={shop} />
    </Dialog>
  );
}
