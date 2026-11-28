import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import Icon from "../components/Icon";
import { Chip, Dialog, Field, Notice, Spinner, useLoad } from "../components/ui";
import { api } from "../lib/api";
import { ROLE_LABELS } from "../lib/constants";
import { dateTime } from "../lib/format";
import { useAuth } from "../store/auth";
import { toast } from "../store/toast";

export default function Settings() {
  const can = useAuth((s) => s.can);
  const tabs = [
    ["shop", "Shop details", "CASHIER"],
    ["account", "My account", "CASHIER"],
    ["staff", "Staff", "ADMIN"],
    ["system", "System", "MANAGER"],
  ].filter(([, , role]) => can(role));
  const [tab, setTab] = useState("shop");

  return (
    <div className="page" style={{ maxWidth: 980 }}>
      <div className="tabs" role="tablist">
        {tabs.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === "shop" ? <ShopDetails editable={can("ADMIN")} /> : null}
      {tab === "account" ? <MyAccount /> : null}
      {tab === "staff" ? <Staff /> : null}
      {tab === "system" ? <SystemStatus /> : null}
    </div>
  );
}

function ShopDetails({ editable }) {
  const reloadShop = useOutletContext();
  const { data } = useLoad(() => api.shop(), []);
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (data) setF(data);
  }, [data]);
  if (!f) return <Spinner />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setF(await api.saveShop(f));
      reloadShop();
      toast.ok("Shop details saved");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel" onSubmit={save}>
      <div className="panel-head">
        <h2>Shop details</h2>
        <span className="small muted">Printed at the top and bottom of every receipt</span>
      </div>
      <div className="panel-body stack">
        {!editable ? <Notice>Only an admin can change these.</Notice> : null}
        <Field label="Shop name">
          <input className="input" value={f.shopName} onChange={set("shopName")} disabled={!editable} required />
        </Field>
        <div className="grid-2">
          <Field label="Address">
            <input className="input" value={f.address} onChange={set("address")} disabled={!editable} />
          </Field>
          <Field label="Phone">
            <input className="input" value={f.phone} onChange={set("phone")} disabled={!editable} />
          </Field>
        </div>
        <Field label="Message at the bottom of the receipt">
          <input className="input" value={f.receiptFooter} onChange={set("receiptFooter")} disabled={!editable} />
        </Field>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {editable ? (
          <div className="row">
            <button className="btn btn-primary" disabled={busy}>
              {busy ? "Saving…" : "Save shop details"}
            </button>
          </div>
        ) : null}
      </div>
    </form>
  );
}

function MyAccount() {
  const user = useAuth((s) => s.user);
  const [f, setF] = useState({ current: "", next: "", again: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function save(e) {
    e.preventDefault();
    if (f.next !== f.again) return setError("The two new passwords don't match");
    setBusy(true);
    setError(null);
    try {
      await api.changePassword(f.current, f.next);
      setF({ current: "", next: "", again: "" });
      toast.ok("Password changed");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel" onSubmit={save}>
      <div className="panel-head">
        <h2>My account</h2>
        <span className="small muted">
          {user.name}, {user.email} ({ROLE_LABELS[user.role]})
        </span>
      </div>
      <div className="panel-body stack" style={{ maxWidth: 420 }}>
        <Field label="Current password">
          <input className="input" type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} required />
        </Field>
        <Field label="New password" hint="At least 8 characters">
          <input className="input" type="password" autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} required minLength={8} />
        </Field>
        <Field label="New password again">
          <input className="input" type="password" autoComplete="new-password" value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} required />
        </Field>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="row">
          <button className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Change password"}
          </button>
        </div>
      </div>
    </form>
  );
}

function Staff() {
  const me = useAuth((s) => s.user);
  const { data, error, reload } = useLoad(() => api.users(), []);
  const [editing, setEditing] = useState(null); // {} new or user

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Staff accounts</h2>
        <div className="spacer" />
        <button className="btn btn-primary btn-sm" onClick={() => setEditing({})}>
          <Icon name="plus" size={16} /> Add staff
        </button>
      </div>
      {error ? <div className="panel-body"><Notice tone="error">{error}</Notice></div> : null}
      {!data ? <Spinner /> : null}
      <table className="table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Role</th>
            <th>Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {(data || []).map((u) => (
            <tr key={u.id}>
              <td>
                <div className="cell-title">
                  {u.name} {u.id === me.id ? <span className="muted small">(you)</span> : null}
                </div>
                <div className="cell-sub">{u.email}</div>
              </td>
              <td>{ROLE_LABELS[u.role]}</td>
              <td>{u.active ? <Chip tone="green" dot>Active</Chip> : <Chip dot>Disabled</Chip>}</td>
              <td className="right">
                <button className="btn btn-sm btn-ghost" onClick={() => setEditing(u)}>
                  Edit
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="panel-body small muted" style={{ borderTop: "1px solid var(--line-2)" }}>
        Cashiers use the till and see sales. Managers also change stock, prices and offers, void bills and see Insights. Admins also manage staff and shop details.
      </div>
      {editing ? (
        <StaffForm
          user={editing.id ? editing : null}
          isMe={editing.id === me.id}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      ) : null}
    </div>
  );
}

function StaffForm({ user, isMe, onClose, onSaved }) {
  const [f, setF] = useState({ name: user?.name || "", email: user?.email || "", role: user?.role || "CASHIER", active: user?.active ?? true, password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      if (user) {
        await api.updateUser(user.id, { name: f.name, email: f.email, role: f.role, active: f.active });
        if (f.password) await api.resetPassword(user.id, f.password);
      } else {
        await api.addUser(f);
      }
      toast.ok(user ? `${f.name} updated` : `${f.name} can now sign in`);
      onSaved();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={user ? `Edit ${user.name}` : "Add staff"}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save} disabled={busy}>
            {busy ? "Saving…" : user ? "Save" : "Add staff"}
          </button>
        </>
      }
    >
      <div className="grid-2">
        <Field label="Name">
          <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />
        </Field>
        <Field label="Email (used to sign in)">
          <input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </Field>
      </div>
      <Field label="Role">
        <select className="select" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} disabled={isMe}>
          {Object.entries(ROLE_LABELS).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </Field>
      <Field label={user ? "New password (leave empty to keep the current one)" : "Password"} hint="At least 8 characters. Ask them to change it in My account.">
        <input className="input" type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
      </Field>
      {user && !isMe ? (
        <label className="check">
          <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Can sign in (untick to disable the account)
        </label>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </Dialog>
  );
}

function SystemStatus() {
  const { data: s, reload } = useLoad(() => api.system(), []);
  const [busy, setBusy] = useState(false);
  if (!s) return <Spinner />;
  return (
    <div className="panel">
      <div className="panel-head">
        <h2>System</h2>
        <div className="spacer" />
        <button className="btn btn-sm" onClick={reload}>
          <Icon name="refresh" size={16} /> Check again
        </button>
      </div>
      <div className="panel-body">
        <dl className="kv">
          <dt>Kade POS version</dt>
          <dd>{s.version}</dd>
          <dt>Database</dt>
          <dd>{s.database}</dd>
          <dt>Cloud backup</dt>
          <dd>
            {!s.sync.configured ? (
              <Chip>Off — add SUPABASE_URL to .env</Chip>
            ) : s.sync.online ? (
              <Chip tone="green" dot>Online</Chip>
            ) : (
              <Chip tone="amber" dot>Offline — will retry</Chip>
            )}
          </dd>
          <dt>Changes waiting to back up</dt>
          <dd>{s.sync.waiting.toLocaleString("en-LK")}</dd>
          {s.sync.lastSyncAt ? (
            <>
              <dt>Last backup</dt>
              <dd>{dateTime(s.sync.lastSyncAt)}</dd>
            </>
          ) : null}
          <dt>Receipt printer</dt>
          <dd>{s.printer.type === "none" ? "Browser printing only" : s.printer.type === "console" ? "Test mode (server terminal)" : `ESC/POS at ${s.printer.interface}`}</dd>
          <dt>AI summaries</dt>
          <dd>{s.aiSummaries ? <Chip tone="green">On</Chip> : <Chip>Off</Chip>}</dd>
          <dt>Node.js</dt>
          <dd>{s.node}</dd>
        </dl>
        {s.sync.lastError ? (
          <div style={{ marginTop: 14 }}>
            <Notice tone="warn">Last backup problem: {s.sync.lastError}</Notice>
          </div>
        ) : null}
        {s.sync.configured ? (
          <div className="row" style={{ marginTop: 14 }}>
            <button
              className="btn"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await api.syncNow();
                  toast.ok(`Backed up ${r.synced} change${r.synced === 1 ? "" : "s"}`);
                  reload();
                } catch (e) {
                  toast.error(e.message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Icon name="cloud" size={18} /> Back up now
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
