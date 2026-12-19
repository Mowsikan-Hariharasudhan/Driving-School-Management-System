/**
 * Pure SVG charts styled to match the Odoo reference dashboard:
 * - PlannedVsActualChart (purple & green smooth area chart)
 * - CourseDonutChart (multi-color donut with side legend)
 */
const DONUT_COLORS = ['#3B76C2', '#2FA86E', '#F2B43B', '#E76565', '#8B5FA0'];

export function PlannedVsActualChart({ data = [] }) {
  if (!data.length) return <div style={{ color: '#7c8594', padding: 20 }}>No trend data yet.</div>;

  const w = 420;
  const h = 180;
  const padL = 32;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const maxVal = Math.max(...data.flatMap((d) => [d.planned, d.actual]), 10) * 1.15;

  const xAt = (i) => padL + (i / Math.max(1, data.length - 1)) * (w - padL - padR);
  const yAt = (v) => padT + (1 - v / maxVal) * (h - padT - padB);

  const plannedPath = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${xAt(i)} ${yAt(d.planned)}`).join(' ');
  const actualPath = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${xAt(i)} ${yAt(d.actual)}`).join(' ');

  const plannedArea = `${plannedPath} L${xAt(data.length - 1)} ${h - padB} L${xAt(0)} ${h - padB} Z`;
  const actualArea = `${actualPath} L${xAt(data.length - 1)} ${h - padB} L${xAt(0)} ${h - padB} Z`;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 16, fontSize: 11.5, marginBottom: 4 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <i style={{ width: 9, height: 9, borderRadius: 99, background: '#8B5FA0', display: 'inline-block' }} />
          Planned
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <i style={{ width: 9, height: 9, borderRadius: 99, background: '#2FA86E', display: 'inline-block' }} />
          Actual
        </span>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="180">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padT + (1 - t) * (h - padT - padB);
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#eff1f4" strokeWidth="1" />
              <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="9.5" fill="#8c94a3">
                {Math.round(t * maxVal)}
              </text>
            </g>
          );
        })}

        <path d={plannedArea} fill="rgba(139,95,160,0.12)" />
        <path d={actualArea} fill="rgba(47,168,110,0.16)" />
        <path d={plannedPath} fill="none" stroke="#8B5FA0" strokeWidth="2.2" />
        <path d={actualPath} fill="none" stroke="#2FA86E" strokeWidth="2.2" />

        {data.map((d, i) => (
          <g key={d.label}>
            <circle cx={xAt(i)} cy={yAt(d.planned)} r="3" fill="#8B5FA0" />
            <circle cx={xAt(i)} cy={yAt(d.actual)} r="3" fill="#2FA86E" />
            <text x={xAt(i)} y={h - 7} textAnchor="middle" fontSize="9.5" fill="#7c8594">
              {d.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function CourseDonutChart({ data = [] }) {
  const total = data.reduce((s, d) => s + d.count, 0) || 1;
  const r = 46;
  const c = 2 * Math.PI * r;
  let cumulative = 0;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
      <svg width="142" height="142" viewBox="0 0 130 130">
        {data.length === 0 && <circle cx="65" cy="65" r={r} fill="none" stroke="#eef0f3" strokeWidth="22" />}
        {data.map((item, idx) => {
          const frac = item.count / total;
          const dash = frac * c;
          const offset = -cumulative * c;
          cumulative += frac;
          return (
            <circle
              key={item.name}
              cx="65"
              cy="65"
              r={r}
              fill="none"
              stroke={DONUT_COLORS[idx % DONUT_COLORS.length]}
              strokeWidth="22"
              strokeDasharray={`${dash} ${c}`}
              strokeDashoffset={offset}
              transform="rotate(-90 65 65)"
            />
          );
        })}
      </svg>

      <div style={{ flex: 1, minWidth: 140 }}>
        {data.map((item, idx) => (
          <div
            key={item.name}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '5px 0', fontSize: 12.5 }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: '#374151' }}>
              <i
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: 99,
                  background: DONUT_COLORS[idx % DONUT_COLORS.length],
                  display: 'inline-block',
                }}
              />
              {item.name}
            </span>
            <strong style={{ color: '#1f2937' }}>{item.percent}%</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
