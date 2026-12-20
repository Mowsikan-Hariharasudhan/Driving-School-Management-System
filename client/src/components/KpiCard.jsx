/**
 * Compact KPI Card with real data-driven SVG sparkline, progress ring, or icon badge.
 */
export function KpiCard({ label, value, sub, variant = 'sparkGreen', percent = 0, series = [], icon }) {
  return (
    <div className="card kpi-card">
      <div className="kpi-label">{label}</div>
      <div className="kpi-body">
        <div style={{ minWidth: 0 }}>
          <div className="kpi-value">{value}</div>
          <div className="kpi-sub">{sub}</div>
        </div>

        {variant === 'sparkGreen' && <MiniSparkline series={series} stroke="#2FA86E" fill="rgba(47,168,110,0.18)" />}
        {variant === 'sparkPurple' && <MiniSparkline series={series} stroke="#8B5FA0" fill="rgba(139,95,160,0.16)" />}
        {variant === 'ringGreen' && <MiniRing percent={percent} color="#2FA86E" />}
        {variant === 'ringBlue' && <MiniRing percent={percent} color="#3B76C2" />}
        {variant === 'icon' && (
          <div
            style={{
              width: 38,
              height: 38,
              flexShrink: 0,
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

function MiniSparkline({ series, stroke, fill }) {
  const w = 74;
  const h = 32;
  const pad = 3;
  const vals = Array.isArray(series) && series.length >= 2 ? series : [0, 0];
  const max = Math.max(...vals, 1);
  const allZero = vals.every((v) => v === 0);

  const pts = vals.map((v, i) => {
    const x = pad + (i / Math.max(1, vals.length - 1)) * (w - pad * 2);
    const y = allZero ? h - 5 : h - 4 - (v / max) * (h - 9);
    return [x, y];
  });

  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)} ${h - 2} L${pts[0][0].toFixed(1)} ${h - 2} Z`;

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ flexShrink: 0 }} aria-hidden="true">
      {!allZero && <path d={area} fill={fill} />}
      <path d={line} fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity={allZero ? 0.35 : 1} />
    </svg>
  );
}

function MiniRing({ percent, color }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent || 0));
  const offset = c - (clamped / 100) * c;
  return (
    <svg width="50" height="50" viewBox="0 0 52 52" style={{ flexShrink: 0 }} aria-hidden="true">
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
        style={{ transition: 'stroke-dashoffset 0.35s ease' }}
      />
    </svg>
  );
}
