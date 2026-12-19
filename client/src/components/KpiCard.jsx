/**
 * Compact KPI Card matching the Odoo reference dashboard:
 * Supports inline SVG sparkline, donut ring progress, or icon badge.
 */
export function KpiCard({ label, value, sub, variant = 'sparkGreen', percent = 0, icon }) {
  return (
    <div className="card kpi-card">
      <div className="kpi-label">{label}</div>
      <div className="kpi-body">
        <div>
          <div className="kpi-value">{value}</div>
          <div className="kpi-sub">{sub}</div>
        </div>

        {variant === 'sparkGreen' && (
          <svg width="74" height="32" viewBox="0 0 74 32">
            <path d="M2 28 L16 21 L30 23 L48 11 L62 15 L72 6 L72 30 L2 30 Z" fill="rgba(47,168,110,0.18)" />
            <path d="M2 28 L16 21 L30 23 L48 11 L62 15 L72 6" fill="none" stroke="#2FA86E" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        )}

        {variant === 'sparkPurple' && (
          <svg width="74" height="32" viewBox="0 0 74 32">
            <path d="M2 20 L18 14 L34 18 L50 10 L62 14 L72 9 L72 30 L2 30 Z" fill="rgba(139,95,160,0.16)" />
            <path d="M2 20 L18 14 L34 18 L50 10 L62 14 L72 9" fill="none" stroke="#8B5FA0" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        )}

        {variant === 'ringGreen' && <MiniRing percent={percent} color="#2FA86E" />}
        {variant === 'ringBlue' && <MiniRing percent={percent} color="#3B76C2" />}
        {variant === 'icon' && (
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 9,
              background: '#e9f6ef',
              color: '#2fa86e',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}

function MiniRing({ percent, color }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = c - (clamped / 100) * c;
  return (
    <svg width="52" height="52" viewBox="0 0 52 52">
      <circle cx="26" cy="26" r={r} fill="none" stroke="#edf0f4" strokeWidth="7" />
      <circle
        cx="26"
        cy="26"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="7"
        strokeDasharray={c}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform="rotate(-90 26 26)"
      />
    </svg>
  );
}
