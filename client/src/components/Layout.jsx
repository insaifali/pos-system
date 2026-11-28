import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import Icon from "./Icon";
import { Toasts, useLoad } from "./ui";
import { api } from "../lib/api";
import { useAuth } from "../store/auth";
import { ROLE_LABELS } from "../lib/constants";
import { initials } from "../lib/format";

export const NAV = [
  { to: "/till", icon: "till", label: "Till", title: "Till", minRole: "CASHIER" },
  { to: "/sales", icon: "receipt", label: "Sales", title: "Sales history", minRole: "CASHIER" },
  { to: "/products", icon: "box", label: "Products", title: "Products & stock", minRole: "CASHIER" },
  { to: "/promotions", icon: "tag", label: "Offers", title: "Offers & promotions", minRole: "MANAGER" },
  { to: "/insights", icon: "chart", label: "Insights", title: "Insights", minRole: "MANAGER" },
  { to: "/settings", icon: "settings", label: "Settings", title: "Settings", minRole: "CASHIER" },
  { to: "/help", icon: "help", label: "Help", title: "Help", minRole: "CASHIER" },
];

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 20_000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="topbar-clock">
      <strong>{now.toLocaleTimeString("en-LK", { hour: "2-digit", minute: "2-digit" })}</strong>
      <span>{now.toLocaleDateString("en-LK", { weekday: "long", day: "numeric", month: "short" })}</span>
    </div>
  );
}

export default function Layout() {
  const user = useAuth((s) => s.user);
  const can = useAuth((s) => s.can);
  const signOut = useAuth((s) => s.signOut);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const online = useOnline();
  const { data: shop, reload: reloadShop } = useLoad(() => api.shop(), [pathname === "/settings"]);
  const shopName = shop?.shopName?.trim() || "Kade POS";
  const accountTitle = `${user?.name} — ${ROLE_LABELS[user?.role]}`;
  const handleSignOut = () => {
    signOut();
    navigate("/sign-in", { replace: true });
  };

  return (
    <div className="shell">
      <nav className="rail" aria-label="Main">
        <NavLink to="/till" className="rail-logo" title={shopName} aria-label={`${shopName} — Till`}>
          <Icon name="logo" size={34} strokeWidth={2.2} />
          <span>{initials(shopName)}</span>
        </NavLink>
        <div className="rail-links">
          {NAV.filter((n) => can(n.minRole)).map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => `rail-link ${isActive ? "active" : ""}`} title={n.title}>
              <Icon name={n.icon} size={22} />
              <span>{n.label}</span>
            </NavLink>
          ))}
        </div>
        <div className="rail-user">
          <div className="avatar" title={accountTitle}>
            {initials(user?.name)}
          </div>
          <button className="icon-btn" title="Sign out" aria-label="Sign out" onClick={handleSignOut}>
            <Icon name="logout" />
          </button>
        </div>
      </nav>

      <div className="main">
        <header className="topbar">
          <div className="topbar-shop">
            <Icon name="store" />
            <strong>{shopName}</strong>
          </div>
          <div className="spacer" />
          <span className="small">
            <strong>{user?.name}</strong> <span className="muted">({ROLE_LABELS[user?.role]})</span>
          </span>
          {online ? null : (
            <span className="chip chip-amber" title="Sales are still saved on this computer and back up when the internet returns">
              <Icon name="cloudOff" size={15} /> Offline — still selling
            </span>
          )}
          <Clock />
        </header>
        <main className="content">
          <Outlet context={reloadShop} />
        </main>
      </div>
      <Toasts />
    </div>
  );
}
