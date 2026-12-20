import { useState } from 'react';
import { formatINR } from '../services/api';

const DONUT_COLORS = ['#3B76C2', '#2FA86E', '#F2B43B', '#E76565', '#8B5FA0'];

/**
 * Interactive Grouped Bar Chart with dynamic auto-scaling Y-axis and hover tooltips.
 * Automatically adapts to hourly slots (Today), weekdays (Week), weeks (Month), or months (All Time).
 */
export function PlannedVsActualChart({ data = [] }) {
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!data.length) {
    return <div style={{ color: '#7c8594', padding: '28px 8px', textAlign: 'center', fontSize: 12.5 }}>No lesson data for this period.</div>;
  }

  const allZero = data.every((d) => d.planned === 0 && d.actual === 0);
  const w = 420;
  const h = 196;
  const padL = 28;
  const padR = 10;
  const padT = 18;
  const padB = 30;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const rawMax = Math.max(...data.flatMap((d) => [d.planned, d.actual]), 1);
  // Crisp integer step so small counts (1, 2, 4) fill the chart nicely
  const maxVal = rawMax <= 4 ? 4 : rawMax <= 8 ? Math.ceil(rawMax / 2) * 2 : Math.ceil(rawMax / 4) * 4;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * maxVal));
  const uniqueTicks = [...new Set(ticks)];

  const groupW = plotW / data.length;
  const barW = Math.min(20, Math.max(8, groupW * 0.28));
  const barGap = 4;

  const yAt = (v) => padT + (1 - v / maxVal) * plotH;
  const active = hoverIdx !== null ? data[hoverIdx] : null;
  const totalPlanned = data.reduce((s, d) => s + d.planned, 0);
  const totalActual = data.reduce((s, d) => s + d.actual, 0);

  return (
    <div style={{ position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 11.5, marginBottom: 6, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#374151', fontWeight: 500 }}>
            <i style={{ width: 9, height: 9, borderRadius: 3, background: '#8B5FA0', display: 'inline-block' }} />
            Planned ({totalPlanned})
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#374151', fontWeight: 500 }}>
            <i style={{ width: 9, height: 9, borderRadius: 3, background: '#2FA86E', display: 'inline-block' }} />
            Completed ({totalActual})
          </span>
        </div>

        {active ? (
          <span className="badge badge-purple" style={{ fontSize: 10.5 }}>
            {active.label}: {active.planned} planned · {active.actual} done
          </span>
        ) : (
          <span style={{ fontSize: 10.5, color: '#9ca3af' }}>Hover a bar for details</span>
        )}
      </div>

      {allZero ? (
        <div style={{ height: 165, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9ca3af', fontSize: 12.5, background: '#f9fafb', borderRadius: 8, border: '1px dashed #e5e7eb' }}>
          No scheduled or completed lessons in this period.
        </div>
      ) : (
        <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="190" style={{ display: 'block' }} onMouseLeave={() => setHoverIdx(null)}>
          {/* Horizontal grid lines */}
          {uniqueTicks.map((val) => {
            const y = yAt(val);
            return (
              <g key={val}>
                <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#eef0f4" strokeWidth="1" strokeDasharray={val === 0 ? '' : '3 3'} />
                <text x={padL - 7} y={y + 3.5} textAnchor="end" fontSize="9.5" fill="#8c94a3" fontWeight="500">
                  {val}
                </text>
              </g>
            );
          })}

          {/* Grouped Bars */}
          {data.map((d, i) => {
            const cx = padL + groupW * i + groupW / 2;
            const isHovered = hoverIdx === i;
            const pH = Math.max(d.planned > 0 ? 4 : 0, (d.planned / maxVal) * plotH);
            const aH = Math.max(d.actual > 0 ? 4 : 0, (d.actual / maxVal) * plotH);
            const baseY = padT + plotH;

            return (
              <g
                key={d.label}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoverIdx(i)}
              >
                {/* Invisible hover hit area + soft highlight band */}
                <rect
                  x={padL + groupW * i + 2}
                  y={padT - 4}
                  width={Math.max(4, groupW - 4)}
                  height={plotH + 6}
                  rx="6"
                  fill={isHovered ? 'rgba(98,68,97,0.06)' : 'transparent'}
                />

                {/* Planned Bar */}
                <rect
                  x={cx - barW - barGap / 2}
                  y={baseY - pH}
                  width={barW}
                  height={pH}
                  rx="4"
                  fill="#8B5FA0"
                  opacity={hoverIdx === null || isHovered ? 0.92 : 0.45}
                  style={{ transition: 'opacity 0.15s ease' }}
                />
                {d.planned > 0 && isHovered && (
                  <text x={cx - barW / 2 - barGap / 2} y={baseY - pH - 4} textAnchor="middle" fontSize="9" fontWeight="700" fill="#624461">
                    {d.planned}
                  </text>
                )}

                {/* Completed Bar */}
                <rect
                  x={cx + barGap / 2}
                  y={baseY - aH}
                  width={barW}
                  height={aH}
                  rx="4"
                  fill="#2FA86E"
                  opacity={hoverIdx === null || isHovered ? 0.96 : 0.45}
                  style={{ transition: 'opacity 0.15s ease' }}
                />
                {d.actual > 0 && isHovered && (
                  <text x={cx + barW / 2 + barGap / 2} y={baseY - aH - 4} textAnchor="middle" fontSize="9" fontWeight="700" fill="#1d7e4e">
                    {d.actual}
                  </text>
                )}

                {/* X-axis Label */}
                <text
                  x={cx}
                  y={h - 9}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight={isHovered ? '700' : '500'}
                  fill={isHovered ? '#1f2937' : '#7c8594'}
                >
                  {d.label}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

/**
 * Interactive Course Donut Chart with center KPI total, hover expansion, and count + revenue legend.
 */
export function CourseDonutChart({ data = [] }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const total = data.reduce((s, d) => s + d.count, 0);
  const r = 46;
  const c = 2 * Math.PI * r;
  let cumulative = 0;

  if (!data.length || total === 0) {
    return (
      <div style={{ height: 170, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, color: '#9ca3af', fontSize: 12.5, background: '#f9fafb', borderRadius: 8, border: '1px dashed #e5e7eb' }}>
        <svg width="46" height="46" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="34" fill="none" stroke="#e5e7eb" strokeWidth="14" />
        </svg>
        <span>No new enrollments in this period.</span>
      </div>
    );
  }

  const active = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
      <svg width="144" height="144" viewBox="0 0 130 130" style={{ flexShrink: 0 }} onMouseLeave={() => setHoverIdx(null)}>
        <circle cx="65" cy="65" r={r} fill="none" stroke="#f0f2f5" strokeWidth="20" />
        {data.map((item, idx) => {
          const frac = item.count / total;
          const dash = Math.max(0, frac * c - 2);
          const offset = -cumulative * c;
          cumulative += frac;
          const isHovered = hoverIdx === idx;
          return (
            <circle
              key={item.name}
              cx="65"
              cy="65"
              r={r}
              fill="none"
              stroke={DONUT_COLORS[idx % DONUT_COLORS.length]}
              strokeWidth={isHovered ? 24 : 20}
              strokeDasharray={`${dash} ${c}`}
              strokeDashoffset={offset}
              transform="rotate(-90 65 65)"
              opacity={hoverIdx === null || isHovered ? 1 : 0.45}
              style={{ cursor: 'pointer', transition: 'stroke-width 0.16s ease, opacity 0.16s ease' }}
              onMouseEnter={() => setHoverIdx(idx)}
            />
          );
        })}
        {/* Center Total or Active Slice Callout */}
        <text x="65" y="61" textAnchor="middle" fontSize="19" fontWeight="800" fill="#1f2937">
          {active ? active.count : total}
        </text>
        <text x="65" y="75" textAnchor="middle" fontSize="9" fontWeight="600" fill="#6b7280">
          {active ? `${active.percent}% share` : 'Enrollments'}
        </text>
      </svg>

      <div style={{ flex: 1, minWidth: 150, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {data.map((item, idx) => {
          const isHovered = hoverIdx === idx;
          return (
            <div
              key={item.name}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '5px 7px',
                borderRadius: 7,
                fontSize: 12,
                cursor: 'pointer',
                background: isHovered ? '#f6f2f9' : 'transparent',
                transition: 'background 0.14s ease',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: '#374151', minWidth: 0 }}>
                <i
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: 99,
                    flexShrink: 0,
                    background: DONUT_COLORS[idx % DONUT_COLORS.length],
                    display: 'inline-block',
                  }}
                />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</span>
              </span>
              <span style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                <strong style={{ color: '#1f2937' }}>{item.count}</strong>
                <span style={{ color: '#9ca3af', fontSize: 11 }}> ({item.percent}%)</span>
                {item.revenue > 0 && (
                  <div style={{ fontSize: 10.5, color: '#1d7e4e', fontWeight: 600 }}>{formatINR(item.revenue)}</div>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Compact proportional horizontal bar comparing school revenue, operating cost, govt fees & dues.
 */
export function FinanceBreakdownBar({ revenue = 0, govtFees = 0, operatingCost = 0, dues = 0 }) {
  const total = revenue + govtFees + operatingCost + dues;
  if (total <= 0) return null;

  const segments = [
    { label: 'Revenue', value: revenue, color: '#2FA86E' },
    { label: 'Govt Fees', value: govtFees, color: '#8B5FA0' },
    { label: 'Fleet Cost', value: operatingCost, color: '#E76565' },
    { label: 'Dues', value: dues, color: '#F2B43B' },
  ].filter((s) => s.value > 0);

  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ display: 'flex', height: 9, borderRadius: 99, overflow: 'hidden', background: '#f0f2f5', gap: 1 }}>
        {segments.map((s) => (
          <div
            key={s.label}
            title={`${s.label}: ${formatINR(s.value)}`}
            style={{ width: `${(s.value / total) * 100}%`, background: s.color, transition: 'width 0.3s ease' }}
          />
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 7, fontSize: 10.5, color: '#6b7280' }}>
        {segments.map((s) => (
          <span key={s.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <i style={{ width: 7, height: 7, borderRadius: 99, background: s.color, display: 'inline-block' }} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}
