import { Link } from "react-router-dom";

const SHORTCUTS = [
  ["F2", "Jump to the scan / search box on the till"],
  ["Enter", "In the search box: add the scanned or only matching product"],
  ["F9", "Take payment for the current bill"],
  ["Esc", "Close a window, or clear the search box"],
];

const TASKS = [
  ["Sell", "On the Till, scan a barcode or tap a product. Change quantities on the bill, then press Take payment. Pick how the customer pays; for cash, type what they gave you and the change is shown."],
  ["Sell on credit", "Choose Credit (pay later) and type the customer's name. The bill shows in Sales as waiting for money until a manager marks it paid."],
  ["Reprint or void a bill", "Open Sales, click the bill. Managers can void it (items go back into stock) or mark an unpaid bill as paid."],
  ["Receive a delivery", "Products → Stock on the product → Delivery received, and type how many arrived."],
  ["Fix a wrong count", "Products → Stock → Shelf count, and type the number you counted. The difference is recorded."],
  ["Put something on offer", "Offers → New offer. The till shows the offer price and the receipt shows what the customer saved."],
  ["Know what to reorder", "Insights → Restock first lists what will run out soonest and how many to order."],
];

export default function Help() {
  return (
    <div className="page" style={{ maxWidth: 900 }}>
      <div className="page-head">
        <div>
          <h2>Help</h2>
          <p>Quick answers for everyday jobs at the counter.</p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>How do I…</h2>
        </div>
        <table className="table">
          <tbody>
            {TASKS.map(([task, how]) => (
              <tr key={task}>
                <td className="cell-title nowrap" style={{ verticalAlign: "top", width: 200 }}>
                  {task}
                </td>
                <td>{how}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Keyboard shortcuts</h2>
        </div>
        <table className="table">
          <tbody>
            {SHORTCUTS.map(([key, what]) => (
              <tr key={key}>
                <td style={{ width: 120 }}>
                  <span className="kbd" style={{ fontSize: 13 }}>{key}</span>
                </td>
                <td>{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>When the internet is down</h2>
        </div>
        <div className="panel-body stack">
          <p>Keep selling. Everything is saved on this computer first. If cloud backup is switched on, changes are sent automatically when the connection returns — check Settings → System to see how many are waiting.</p>
          <p className="muted small">
            Barcode scanners work like a keyboard: click the search box on the <Link to="/till">Till</Link> (or press F2) and scan.
          </p>
        </div>
      </div>
    </div>
  );
}
