import { useEffect } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import Layout from "./components/Layout";
import { Spinner } from "./components/ui";
import { useAuth } from "./store/auth";
import SignIn from "./pages/SignIn";
import Till from "./pages/Till";
import Sales from "./pages/Sales";
import Products from "./pages/Products";
import Promotions from "./pages/Promotions";
import Insights from "./pages/Insights";
import Settings from "./pages/Settings";
import Help from "./pages/Help";

/** Only signed-in users (with at least `role`) may see the page. */
function Guard({ role = "CASHIER", children }) {
  const { user, ready, can } = useAuth();
  const location = useLocation();
  if (!ready) return <Spinner />;
  if (!user) return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  if (!can(role)) return <Navigate to="/till" replace />;
  return children;
}

export default function App() {
  const restore = useAuth((s) => s.restore);
  useEffect(() => {
    restore();
  }, [restore]);

  // Hash URLs (#/till) work both in the browser and in the desktop app,
  // which loads the screens from a file.
  return (
    <HashRouter>
      <Routes>
        <Route path="/sign-in" element={<SignIn />} />
        <Route
          element={
            <Guard>
              <Layout />
            </Guard>
          }
        >
          <Route path="/till" element={<Till />} />
          <Route path="/sales" element={<Sales />} />
          <Route path="/products" element={<Products />} />
          <Route path="/promotions" element={<Guard role="MANAGER"><Promotions /></Guard>} />
          <Route path="/insights" element={<Guard role="MANAGER"><Insights /></Guard>} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/help" element={<Help />} />
          <Route path="*" element={<Navigate to="/till" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
