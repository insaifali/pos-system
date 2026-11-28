import { useState } from "react";
import { money, dateTime, toNum } from "../lib/format";
import { PAYMENT_LABELS } from "../lib/constants";
import { useLoad } from "./ui";
import { api } from "../lib/api";
import Icon from "./Icon";
import { toast } from "../store/toast";

/** The receipt as the customer sees it. Also what gets printed. */
export function ReceiptView({ sale, shop }) {
  const p = sale.payment;
  return (
    <div className="receipt print-area">
      <div className="receipt-shop">
        <strong>{shop?.shopName || "Kade POS"}</strong>
        {shop?.address ? <span>{shop.address}</span> : null}
        {shop?.phone ? <span>{shop.phone}</span> : null}
      </div>
      <div className="r-row"><span>Receipt</span><span>{sale.receiptNo}</span></div>
      <div className="r-row"><span>Date</span><span>{dateTime(sale.createdAt)}</span></div>
      <div className="r-row"><span>Cashier</span><span>{sale.cashier?.name || "—"}</span></div>
      {sale.customerName ? <div className="r-row"><span>Customer</span><span>{sale.customerName}</span></div> : null}
      <hr />
      {sale.lines.map((l) => (
        <div className="r-item" key={l.id}>
          <div className="r-row"><span>{l.productName}</span><span>{money(l.lineTotalLKR)}</span></div>
          <div className="r-row muted">
            <span>{l.qty} × {money(l.unitPriceLKR)}{toNum(l.savingsLKR) > 0 ? ` (was ${money(l.listPriceLKR)})` : ""}</span>
          </div>
        </div>
      ))}
      <hr />
      {toNum(sale.savingsLKR) > 0 ? <div className="r-row"><span>You saved</span><span>{money(sale.savingsLKR)}</span></div> : null}
      <div className="r-row r-total"><span>Total LKR</span><span>{money(sale.totalLKR)}</span></div>
      {p ? (
        <>
          <div className="r-row"><span>Paid by</span><span>{PAYMENT_LABELS[p.method] || p.method}</span></div>
          {p.tenderedLKR != null ? <div className="r-row"><span>Cash given</span><span>{money(p.tenderedLKR)}</span></div> : null}
          {p.changeLKR != null ? <div className="r-row strong"><span>Change</span><span>{money(p.changeLKR)}</span></div> : null}
          {p.reference ? <div className="r-row"><span>Reference</span><span>{p.reference}</span></div> : null}
        </>
      ) : null}
      {sale.status === "UNPAID" ? <div className="stamp">NOT PAID YET</div> : null}
      {sale.status === "VOIDED" ? <div className="stamp">VOIDED</div> : null}
      <hr />
      {shop?.receiptFooter ? <div className="r-foot">{shop.receiptFooter}</div> : null}
    </div>
  );
}

/** Print buttons: browser print dialog, plus the thermal printer if set up. */
export function PrintButtons({ saleId }) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button
        className="btn"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const r = await api.printReceipt(saleId);
            (r.printed ? toast.ok : toast.error)(r.message);
          } catch (e) {
            toast.error(e.message);
          } finally {
            setBusy(false);
          }
        }}
        title="Send to the thermal receipt printer (set PRINTER_TYPE in .env)"
      >
        <Icon name="receipt" size={18} /> Receipt printer
      </button>
      <button className="btn" onClick={() => window.print()}>
        <Icon name="printer" size={18} /> Print
      </button>
    </>
  );
}

/** Shop details for receipts, loaded once per dialog. */
export function useShop() {
  return useLoad(() => api.shop(), []).data;
}
