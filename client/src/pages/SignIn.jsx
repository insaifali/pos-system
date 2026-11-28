import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import { Field, Notice } from "../components/ui";
import { useAuth } from "../store/auth";
import { api } from "../lib/api";

const DEMO = [
  ["admin@kade.lk", "admin123", "Admin"],
  ["manager@kade.lk", "manager123", "Manager"],
  ["cashier@kade.lk", "cashier123", "Cashier"],
];

export default function SignIn() {
  const { user, ready, notice, signIn, createOwner } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [needsOwner, setNeedsOwner] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.firstRun().then((r) => setNeedsOwner(r.needsOwner)).catch(() => {});
  }, []);

  if (ready && user) return <Navigate to={location.state?.from || "/till"} replace />;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (needsOwner) await createOwner(form);
      else await signIn(form.email, form.password);
      navigate(location.state?.from || "/till", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="signin">
      <section className="signin-art" aria-hidden="true">
        <div className="brand">
          <Icon name="logo" size={36} strokeWidth={2.2} />
          Kade POS
        </div>
        <div>
          <h1>The till for the shop down the road.</h1>
          <p>Ring up bills in seconds, know what to restock before the shelf is empty, and keep selling when the internet drops.</p>
        </div>
        <div className="signin-tags">
          <span className="price-tag">Scan &amp; sell</span>
          <span className="price-tag">Credit book</span>
          <span className="price-tag">Restock forecast</span>
          <span className="price-tag">Works offline</span>
        </div>
      </section>

      <section className="signin-form">
        <form className="signin-card" onSubmit={submit}>
          <div>
            <h2>{needsOwner ? "Set up your shop" : "Sign in"}</h2>
            <p className="muted" style={{ marginTop: 6 }}>
              {needsOwner
                ? "This is a new database. Create the owner account — you can add staff later in Settings."
                : "Use the account your shop admin gave you."}
            </p>
          </div>

          {notice && !error ? <Notice tone="warn">{notice}</Notice> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}

          {needsOwner ? (
            <Field label="Your name">
              <input className="input" value={form.name} onChange={set("name")} autoComplete="name" required />
            </Field>
          ) : null}
          <Field label="Email">
            <input className="input" type="email" value={form.email} onChange={set("email")} autoComplete="username" autoFocus required />
          </Field>
          <Field label="Password" hint={needsOwner ? "At least 8 characters" : undefined}>
            <input
              className="input"
              type="password"
              value={form.password}
              onChange={set("password")}
              autoComplete={needsOwner ? "new-password" : "current-password"}
              required
            />
          </Field>
          <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
            {busy ? "Please wait…" : needsOwner ? "Create owner account" : "Sign in"}
          </button>

          {import.meta.env.DEV && !needsOwner ? (
            <div className="demo-logins">
              <span className="small muted">Demo accounts (development only) — click to fill in:</span>
              {DEMO.map(([email, password, role]) => (
                <button type="button" key={email} onClick={() => setForm((f) => ({ ...f, email, password }))}>
                  <span>{email}</span>
                  <span className="muted">{role}</span>
                </button>
              ))}
            </div>
          ) : null}
        </form>
      </section>
    </div>
  );
}
