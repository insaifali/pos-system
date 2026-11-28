/**
 * Simple bar chart made of HTML elements (no chart library).
 * @param {{ data: Array<{ key: string, label: string, value: number, tip: string, highlight?: boolean }>, height?: number }} props
 */
export default function BarChart({ data, height = 190 }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="bars" style={{ height }} role="img" aria-label={data.map((d) => `${d.label}: ${d.tip}`).join(", ")}>
      {data.map((d) => (
        <div className="bar-col" key={d.key}>
          <div className="bar-track">
            <div className={`bar ${d.highlight ? "today" : ""}`} style={{ height: `${(d.value / max) * 100}%` }}>
              <span className="bar-tip">{d.tip}</span>
            </div>
          </div>
          <div className="bar-label">{d.label}</div>
        </div>
      ))}
    </div>
  );
}
