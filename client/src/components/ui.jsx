/** Small building blocks shared by every screen. */
import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { useToasts } from "../store/toast";
import { SALE_STATUS } from "../lib/constants";

export function Toasts() {
  const items = useToasts((s) => s.items);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast ${t.tone === "error" ? "toast-error" : ""}`}>
          <Icon name={t.tone === "error" ? "alert" : "check"} />
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * Pop-up window. Closes with Esc or a click outside (unless `busy`).
 * Only the top-most dialog reacts to Esc.
 */
export function Dialog({ title, subtitle, onClose, children, footer, size = "", busy = false, drawer = false, className = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape" || busy) return;
      const all = document.querySelectorAll(".overlay");
      if (all[all.length - 1] === ref.current) onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  return (
    <div
      ref={ref}
      className={`overlay ${drawer ? "drawer-overlay" : ""}`}
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose?.()}
    >
      <div className={`${drawer ? "drawer" : `dialog ${size ? `dialog-${size}` : ""}`} ${className}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="dialog-head no-print">
          <div>
            <h2>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button className="icon-btn" onClick={onClose} disabled={busy} aria-label="Close">
            <Icon name="x" />
          </button>
        </div>
        <div className="dialog-body">{children}</div>
        {footer ? <div className="dialog-foot no-print">{footer}</div> : null}
      </div>
    </div>
  );
}

/** "Are you sure?" dialog with an optional extra field (children). */
export function Confirm({ title, message, confirmLabel, danger = true, busy, error, onConfirm, onClose, children }) {
  return (
    <Dialog
      title={title}
      size="sm"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Go back
          </button>
          <button className={`btn ${danger ? "btn-danger" : "btn-primary"}`} onClick={onConfirm} disabled={busy}>
            {busy ? "Working…" : confirmLabel}
          </button>
        </>
      }
    >
      {message ? <p>{message}</p> : null}
      {children}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </Dialog>
  );
}

export function Notice({ tone = "info", children }) {
  return (
    <div className={`notice ${tone === "error" ? "notice-error" : tone === "warn" ? "notice-warn" : ""}`} role={tone === "error" ? "alert" : undefined}>
      <Icon name={tone === "info" ? "info" : "alert"} size={18} />
      <div>{children}</div>
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint ? <small>{hint}</small> : null}
    </label>
  );
}

export function Spinner() {
  return <div className="spinner" role="progressbar" aria-label="Loading" />;
}

export function Empty({ icon = "box", title, children, action }) {
  return (
    <div className="empty">
      <Icon name={icon} size={36} strokeWidth={1.5} />
      <strong>{title}</strong>
      {children ? <p>{children}</p> : null}
      {action}
    </div>
  );
}

export function Chip({ tone = "", dot = false, children }) {
  return <span className={`chip ${tone ? `chip-${tone}` : ""} ${dot ? "chip-dot" : ""}`}>{children}</span>;
}

export function SaleStatus({ status }) {
  const s = SALE_STATUS[status] || { label: status, tone: "" };
  return (
    <Chip tone={s.tone} dot>
      {s.label}
    </Chip>
  );
}

/** Stock level chip: out / low / ok */
export function StockChip({ qty, reorderLevel, unit }) {
  if (qty <= 0) return <Chip tone="red">Out of stock</Chip>;
  if (qty <= reorderLevel) return <Chip tone="amber">{qty} left</Chip>;
  return <Chip tone="green">{qty} {unit && unit !== "each" ? unit : "in stock"}</Chip>;
}

/** Number input for rupee amounts. Keeps the raw text so typing feels natural. */
export function MoneyInput({ value, onChange, className = "", ...rest }) {
  return (
    <input
      className={`input num ${className}`}
      type="number"
      inputMode="decimal"
      min="0"
      step="0.01"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onFocus={(e) => e.target.select()}
      {...rest}
    />
  );
}

/** Loads data with `loader()`; re-runs when deps change. */
export function useLoad(loader, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    loader()
      .then((data) => live && setState({ data, error: null, loading: false }))
      .catch((error) => live && setState({ data: null, error: error.message, loading: false }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

/** Value that only updates after the user stops typing for `ms`. */
export function useDebounced(value, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}
