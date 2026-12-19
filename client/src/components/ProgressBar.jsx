export default function ProgressBar({ value = 0, color }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  const fill = color || (pct >= 70 ? '#2FA86E' : pct >= 40 ? '#4A7EC7' : '#F2B43B');
  return (
    <div className="progress-row">
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${pct}%`, background: fill }} />
      </div>
      <span className="progress-pct">{pct}%</span>
    </div>
  );
}
