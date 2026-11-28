import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "./Icon";
import { Dialog, Field, MoneyInput, Notice } from "./ui";
import { PAYMENT_METHODS } from "../lib/constants";
import { money, toNum } from "../lib/format";

/** Exact amount, then the next round notes a customer is likely to hand over. */
function quickAmounts(total) {
  const out = new Set([total]);
  for (const step of [100, 500, 1000, 5000]) {
    const v = Math.ceil(total / step) * step;
    if (v > total) out.add(v);
  }
  return [...out].sort((a, b) => a - b).slice(0, 5);
}

const REFERENCE_LABEL = {
  CARD: "Approval code (optional)",
  QR: "Transaction ID (optional)",
  BANK_TRANSFER: "Bank reference (optional)",
};

/**
 * Take payment for the current bill.
 * @param {{ total: number, items: number, onPay: (payload) => Promise<void>, onClose: () => void }} props
 */
export default function PaymentDialog({ total, items, onPay, onClose }) {
  const [method, setMethod] = useState("CASH");
  const [tendered, setTendered] = useState("");
  const [reference, setReference] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const cashRef = useRef(null);

  const cash = toNum(tendered);
  const change = Math.round((cash - total) * 100) / 100;
  const quick = useMemo(() => quickAmounts(total), [total]);
  const chosen = PAYMENT_METHODS.find((m) => m.value === method);

  useEffect(() => {
    if (method === "CASH") cashRef.current?.focus();
  }, [method]);

  const ready =
    (method !== "CASH" || (tendered !== "" && change >= 0)) && (method !== "CREDIT" || customerName.trim() !== "");

  async function submit(e) {
    e?.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onPay({
        payment: {
          method,
          ...(method === "CASH" && { tenderedLKR: cash }),
          ...(reference.trim() && { reference: reference.trim() }),
        },
        ...(customerName.trim() && { customerName: customerName.trim() }),
      });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Dialog
      title="Take payment"
      subtitle={`${items} item${items === 1 ? "" : "s"} on this bill`}
      size="lg"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Back to bill
          </button>
          <button className="btn btn-primary btn-lg" onClick={submit} disabled={!ready || busy}>
            <Icon name="check" />
            {busy ? "Saving…" : chosen?.paidNow ? "Complete sale" : "Save as unpaid"}
          </button>
        </>
      }
    >
      <form onSubmit={submit} className="stack">
        <div className="due">
          <span className="strong">Amount due</span>
          <strong>LKR {money(total)}</strong>
        </div>

        <div className="methods" role="radiogroup" aria-label="Payment method">
          {PAYMENT_METHODS.map((m) => (
            <button
              type="button"
              key={m.value}
              role="radio"
              aria-checked={method === m.value}
              className={`method ${method === m.value ? "on" : ""}`}
              onClick={() => setMethod(m.value)}
            >
              <Icon name={m.icon} size={22} />
              {m.label}
            </button>
          ))}
        </div>

        {method === "CASH" ? (
          <>
            <Field label="Cash received (LKR)">
              <MoneyInput ref={cashRef} className="input-lg" value={tendered} onChange={setTendered} placeholder={money(total)} />
            </Field>
            <div className="quick-cash">
              {quick.map((v) => (
                <button type="button" key={v} className="btn btn-sm" onClick={() => setTendered(String(v))}>
                  {v === total ? "Exact" : money(v).replace(/\.00$/, "")}
                </button>
              ))}
            </div>
            {tendered !== "" ? (
              <div className={`change ${change < 0 ? "short" : ""}`}>
                <span className="strong">{change < 0 ? "Still short by" : "Give back change"}</span>
                <strong>LKR {money(Math.abs(change))}</strong>
              </div>
            ) : null}
          </>
        ) : null}

        {REFERENCE_LABEL[method] ? (
          <Field label={REFERENCE_LABEL[method]}>
            <input className="input" value={reference} onChange={(e) => setReference(e.target.value)} autoFocus />
          </Field>
        ) : null}

        {method === "CREDIT" ? (
          <>
            <Field label="Customer name" hint="Who owes this money — shown in Sales until a manager marks it paid">
              <input className="input" value={customerName} onChange={(e) => setCustomerName(e.target.value)} autoFocus placeholder="e.g. Mrs. Perera, No. 12" />
            </Field>
          </>
        ) : null}

        {chosen && !chosen.paidNow ? (
          <Notice tone="warn">
            This bill is saved as <strong>waiting for money</strong>. A manager marks it paid in Sales when the money arrives.
          </Notice>
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
