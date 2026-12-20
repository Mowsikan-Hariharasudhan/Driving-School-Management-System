import {
  createLibrary,
  defineComponent,
  useRenderNode,
  useTriggerAction,
} from '@openuidev/react-lang';
import { z } from 'zod/v4';
import {
  Info,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Sparkles,
} from 'lucide-react';
import StatusBadge from '../components/StatusBadge';

const PALETTE = ['#624461', '#2fa86e', '#3b76c2', '#f2b43b', '#e76565', '#8b5fa0', '#14b8a6'];

const TONE_MAP = {
  default: { bg: '#ffffff', border: '#e5e7eb', text: '#1f2937', accent: '#624461' },
  plum: { bg: '#f6f2f9', border: '#dfd4e8', text: '#4f354e', accent: '#624461' },
  green: { bg: '#effaf4', border: '#bfe8d2', text: '#166534', accent: '#2fa86e' },
  blue: { bg: '#eff5fc', border: '#c2d8f2', text: '#1e4e8c', accent: '#3b76c2' },
  amber: { bg: '#fffbeb', border: '#fde68a', text: '#92400e', accent: '#d97706' },
  red: { bg: '#fef2f2', border: '#fecaca', text: '#991b1b', accent: '#e76565' },
};

const KNOWN_STATUSES = new Set([
  'PAID', 'PARTIAL', 'UNPAID', 'AVAILABLE', 'MAINTENANCE', 'BREAKDOWN',
  'COMPLETED', 'SCHEDULED', 'CANCELLED', 'RESCHEDULED', 'PASS', 'FAIL',
  'PENDING', 'APPROVED', 'REJECTED', 'NEW', 'TRIAL_SCHEDULED', 'CONVERTED',
  'ACTIVE', 'READY', 'DOCUMENTS_PENDING', 'LL_ISSUED', 'ELIGIBLE_FOR_TEST',
  'TEST_SCHEDULED', 'TEST_PASSED', 'TEST_FAILED', 'EXPIRED', 'OPEN', 'RESOLVED',
]);

function formatMetricValue(val, unit = '') {
  const num = Number(val);
  if (!Number.isFinite(num)) return String(val ?? '—');
  const formatted = num.toLocaleString('en-IN', { maximumFractionDigits: 1 });
  if (unit === '₹') return `₹${formatted}`;
  if (unit === '%') return `${formatted}%`;
  return `${formatted}${unit ? unit : ''}`;
}

function ChildList({ children }) {
  const renderNode = useRenderNode();
  const list = Array.isArray(children) ? children : children ? [children] : [];
  return (
    <>
      {list.map((child, idx) => (
        <div key={idx} className="openui-node">
          {renderNode(child)}
        </div>
      ))}
    </>
  );
}

// 1. Report (Root Container)
const Report = defineComponent({
  name: 'Report',
  description: 'Root analytics report container with title, subtitle, and vertical stack of visualization blocks.',
  props: z.object({
    title: z.string(),
    subtitle: z.string().optional().nullable(),
    children: z.array(z.any()),
  }),
  component: ({ props }) => (
    <div className="openui-report">
      <div className="openui-report-header">
        <div className="openui-report-title">{props.title}</div>
        {props.subtitle && <div className="openui-report-sub">{props.subtitle}</div>}
      </div>
      <div className="openui-stack">
        <ChildList>{props.children}</ChildList>
      </div>
    </div>
  ),
});

// 2. Section (White Titled Card)
const Section = defineComponent({
  name: 'Section',
  description: 'Card section grouping related analytical components under a heading.',
  props: z.object({
    title: z.string(),
    children: z.array(z.any()),
  }),
  component: ({ props }) => (
    <div className="card openui-section">
      <div className="card-header" style={{ marginBottom: 10 }}>
        <h3 className="card-title">{props.title}</h3>
      </div>
      <div className="openui-stack">
        <ChildList>{props.children}</ChildList>
      </div>
    </div>
  ),
});

// 3. Grid (Responsive Multi-Column Layout)
const Grid = defineComponent({
  name: 'Grid',
  description: 'Responsive multi-column grid layout (2, 3, or 4 columns).',
  props: z.object({
    columns: z.number(),
    children: z.array(z.any()),
  }),
  component: ({ props }) => {
    const cols = Math.max(1, Math.min(4, Number(props.columns) || 2));
    return (
      <div className={`openui-grid openui-grid-${cols}`}>
        <ChildList>{props.children}</ChildList>
      </div>
    );
  },
});

// 4. StatCard (Compact Odoo KPI Card)
const StatCard = defineComponent({
  name: 'StatCard',
  description: 'Compact KPI metric card with label, prominent formatted value, subtitle, and color tone.',
  props: z.object({
    label: z.string(),
    value: z.union([z.string(), z.number()]),
    subtitle: z.string().optional().nullable(),
    tone: z.enum(['default', 'green', 'blue', 'amber', 'red', 'plum']).optional().nullable(),
  }),
  component: ({ props }) => {
    const t = TONE_MAP[props.tone || 'default'] || TONE_MAP.default;
    return (
      <div
        className="openui-stat"
        style={{ background: t.bg, borderColor: t.border, borderLeftColor: t.accent }}
      >
        <div className="openui-stat-label">{props.label}</div>
        <div className="openui-stat-value" style={{ color: t.text }}>{String(props.value)}</div>
        {props.subtitle && <div className="openui-stat-sub">{props.subtitle}</div>}
      </div>
    );
  },
});

// 5. BarChart (Pure SVG Vertical Bar Chart)
const BarChart = defineComponent({
  name: 'BarChart',
  description: 'Vertical bar chart for comparing numeric values across categories.',
  props: z.object({
    title: z.string(),
    labels: z.array(z.string()),
    values: z.array(z.number()),
    unit: z.string().optional().nullable(),
    color: z.string().optional().nullable(),
    subtitle: z.string().optional().nullable(),
  }),
  component: ({ props }) => {
    const labels = Array.isArray(props.labels) ? props.labels : [];
    const values = Array.isArray(props.values) ? props.values.map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0)) : [];
    const count = Math.min(labels.length, values.length);
    if (count === 0) {
      return (
        <div className="card openui-chart-card">
          <div className="card-title">{props.title}</div>
          <div className="openui-empty">Waiting for bar chart data...</div>
        </div>
      );
    }

    const items = labels.slice(0, count).map((label, i) => ({ label, value: values[i] }));
    const maxVal = Math.max(...items.map((d) => d.value), 1) * 1.18;
    const w = 440;
    const h = 210;
    const padL = 48;
    const padR = 16;
    const padT = 22;
    const padB = 38;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const slotW = plotW / count;
    const barW = Math.min(48, Math.max(16, slotW * 0.62));
    const unit = props.unit || '';
    const fill = props.color || '#624461';

    return (
      <div className="card openui-chart-card">
        <div className="card-header" style={{ marginBottom: 6 }}>
          <div>
            <h3 className="card-title">{props.title}</h3>
            {props.subtitle && <div className="openui-chart-sub">{props.subtitle}</div>}
          </div>
        </div>
        <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="210" role="img" aria-label={props.title}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + (1 - t) * plotH;
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#eef0f3" strokeWidth="1" />
                <text x={padL - 7} y={y + 4} textAnchor="end" fontSize="9.5" fill="#8c94a3">
                  {Math.round(t * maxVal).toLocaleString('en-IN')}
                </text>
              </g>
            );
          })}
          {items.map((d, i) => {
            const cx = padL + i * slotW + slotW / 2;
            const barH = Math.max(2, (d.value / maxVal) * plotH);
            const y = padT + plotH - barH;
            const shortLabel = d.label.length > 13 ? `${d.label.slice(0, 12)}…` : d.label;
            return (
              <g key={`${d.label}-${i}`}>
                <title>{`${d.label}: ${formatMetricValue(d.value, unit)}`}</title>
                <rect
                  x={cx - barW / 2}
                  y={y}
                  width={barW}
                  height={barH}
                  rx="5"
                  fill={props.color ? fill : PALETTE[i % PALETTE.length]}
                />
                <text x={cx} y={y - 5} textAnchor="middle" fontSize="10" fontWeight="600" fill="#374151">
                  {formatMetricValue(d.value, unit)}
                </text>
                <text x={cx} y={h - 14} textAnchor="middle" fontSize="9.5" fill="#6b7280">
                  {shortLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  },
});

// 6. LineChart (Multi-Series Smooth Area / Line Chart)
const LineChart = defineComponent({
  name: 'LineChart',
  description: 'Multi-series line/area chart for trends over time or planned vs actual comparisons.',
  props: z.object({
    title: z.string(),
    labels: z.array(z.string()),
    series: z.array(z.object({
      name: z.string(),
      values: z.array(z.number()),
      color: z.string().optional().nullable(),
    })),
    unit: z.string().optional().nullable(),
    subtitle: z.string().optional().nullable(),
  }),
  component: ({ props }) => {
    const labels = Array.isArray(props.labels) ? props.labels : [];
    const series = Array.isArray(props.series) ? props.series : [];
    if (labels.length === 0 || series.length === 0) {
      return (
        <div className="card openui-chart-card">
          <div className="card-title">{props.title}</div>
          <div className="openui-empty">Waiting for trend data...</div>
        </div>
      );
    }

    const allVals = series.flatMap((s) => (Array.isArray(s.values) ? s.values.map(Number).filter(Number.isFinite) : []));
    const maxVal = Math.max(...allVals, 1) * 1.18;
    const w = 460;
    const h = 210;
    const padL = 42;
    const padR = 18;
    const padT = 18;
    const padB = 30;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const xAt = (i) => padL + (labels.length === 1 ? plotW / 2 : (i / (labels.length - 1)) * plotW);
    const yAt = (v) => padT + (1 - v / maxVal) * plotH;
    const unit = props.unit || '';

    return (
      <div className="card openui-chart-card">
        <div className="card-header" style={{ marginBottom: 4 }}>
          <div>
            <h3 className="card-title">{props.title}</h3>
            {props.subtitle && <div className="openui-chart-sub">{props.subtitle}</div>}
          </div>
          <div className="openui-legend-inline">
            {series.map((s, si) => (
              <span key={`${s.name}-${si}`} className="openui-legend-item">
                <i style={{ background: s.color || PALETTE[si % PALETTE.length] }} />
                {s.name}
              </span>
            ))}
          </div>
        </div>
        <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="210" role="img" aria-label={props.title}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + (1 - t) * plotH;
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#eef0f3" strokeWidth="1" />
                <text x={padL - 7} y={y + 4} textAnchor="end" fontSize="9.5" fill="#8c94a3">
                  {Math.round(t * maxVal).toLocaleString('en-IN')}
                </text>
              </g>
            );
          })}
          {series.map((s, si) => {
            const col = s.color || PALETTE[si % PALETTE.length];
            const pts = labels.map((_, i) => Number(s.values?.[i] ?? 0));
            const linePath = pts.map((v, i) => `${i === 0 ? 'M' : 'L'}${xAt(i)} ${yAt(v)}`).join(' ');
            const areaPath = `${linePath} L${xAt(pts.length - 1)} ${h - padB} L${xAt(0)} ${h - padB} Z`;
            return (
              <g key={`${s.name}-${si}`}>
                <path d={areaPath} fill={col} fillOpacity="0.1" />
                <path d={linePath} fill="none" stroke={col} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                {pts.map((v, i) => (
                  <circle key={i} cx={xAt(i)} cy={yAt(v)} r="3.5" fill={col} stroke="#fff" strokeWidth="1.5">
                    <title>{`${s.name} (${labels[i]}): ${formatMetricValue(v, unit)}`}</title>
                  </circle>
                ))}
              </g>
            );
          })}
          {labels.map((lbl, i) => (
            <text key={`${lbl}-${i}`} x={xAt(i)} y={h - 9} textAnchor="middle" fontSize="9.5" fill="#6b7280">
              {lbl}
            </text>
          ))}
        </svg>
      </div>
    );
  },
});

// 7. PieChart (Donut Chart with Legend & Percentages)
const PieChart = defineComponent({
  name: 'PieChart',
  description: 'Donut/pie chart showing proportional shares across categories with legend and percentages.',
  props: z.object({
    title: z.string(),
    labels: z.array(z.string()),
    values: z.array(z.number()),
    unit: z.string().optional().nullable(),
    subtitle: z.string().optional().nullable(),
  }),
  component: ({ props }) => {
    const labels = Array.isArray(props.labels) ? props.labels : [];
    const values = Array.isArray(props.values) ? props.values.map((v) => Math.max(0, Number(v) || 0)) : [];
    const count = Math.min(labels.length, values.length);
    const items = labels.slice(0, count).map((label, i) => ({ label, value: values[i] }));
    const total = items.reduce((s, d) => s + d.value, 0);
    const r = 46;
    const c = 2 * Math.PI * r;
    let cumulative = 0;
    const unit = props.unit || '';

    return (
      <div className="card openui-chart-card">
        <div className="card-header" style={{ marginBottom: 8 }}>
          <div>
            <h3 className="card-title">{props.title}</h3>
            {props.subtitle && <div className="openui-chart-sub">{props.subtitle}</div>}
          </div>
        </div>
        {count === 0 ? (
          <div className="openui-empty">Waiting for distribution data...</div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
            <svg width="144" height="144" viewBox="0 0 130 130" role="img" aria-label={props.title}>
              {total === 0 ? (
                <circle cx="65" cy="65" r={r} fill="none" stroke="#eef0f3" strokeWidth="22" />
              ) : (
                items.map((item, idx) => {
                  const frac = item.value / total;
                  const dash = frac * c;
                  const offset = -cumulative * c;
                  cumulative += frac;
                  return (
                    <circle
                      key={`${item.label}-${idx}`}
                      cx="65"
                      cy="65"
                      r={r}
                      fill="none"
                      stroke={PALETTE[idx % PALETTE.length]}
                      strokeWidth="22"
                      strokeDasharray={`${dash} ${c}`}
                      strokeDashoffset={offset}
                      transform="rotate(-90 65 65)"
                    >
                      <title>{`${item.label}: ${formatMetricValue(item.value, unit)} (${Math.round(frac * 100)}%)`}</title>
                    </circle>
                  );
                })
              )}
              <text x="65" y="62" textAnchor="middle" fontSize="15" fontWeight="700" fill="#1f2937">
                {formatMetricValue(total, unit === '₹' ? '₹' : '')}
              </text>
              <text x="65" y="76" textAnchor="middle" fontSize="9.5" fill="#7c8594">
                Total
              </text>
            </svg>

            <div style={{ flex: 1, minWidth: 150 }}>
              {items.map((item, idx) => {
                const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
                return (
                  <div key={`${item.label}-${idx}`} className="openui-pie-legend-row">
                    <span className="openui-legend-item">
                      <i style={{ background: PALETTE[idx % PALETTE.length] }} />
                      {item.label}
                    </span>
                    <span style={{ fontWeight: 600, color: '#1f2937', whiteSpace: 'nowrap' }}>
                      {formatMetricValue(item.value, unit)} <small style={{ color: '#7c8594', fontWeight: 500 }}>({pct}%)</small>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  },
});

// 8. ProgressList (Horizontal Progress Bars)
const ProgressList = defineComponent({
  name: 'ProgressList',
  description: 'List of horizontal progress bars for completion, readiness, skills, or utilization.',
  props: z.object({
    title: z.string(),
    items: z.array(z.object({
      label: z.string(),
      value: z.number(),
      max: z.number(),
      displayValue: z.string().optional().nullable(),
      tone: z.enum(['green', 'blue', 'amber', 'red', 'plum']).optional().nullable(),
    })),
  }),
  component: ({ props }) => {
    const items = Array.isArray(props.items) ? props.items : [];
    return (
      <div className="card openui-chart-card">
        <div className="card-header" style={{ marginBottom: 8 }}>
          <h3 className="card-title">{props.title}</h3>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {items.map((item, i) => {
            const max = Number(item.max) > 0 ? Number(item.max) : 100;
            const pct = Math.max(0, Math.min(100, Math.round((Number(item.value) / max) * 100)));
            const color = item.tone ? (TONE_MAP[item.tone]?.accent || '#624461') : (pct >= 70 ? '#2fa86e' : pct >= 40 ? '#3b76c2' : '#f2b43b');
            return (
              <div key={`${item.label}-${i}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                  <span style={{ fontWeight: 500, color: '#374151' }}>{item.label}</span>
                  <strong style={{ color: '#1f2937' }}>{item.displayValue || `${pct}%`}</strong>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${pct}%`, background: color }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  },
});

// 9. DataTable (Clean Odoo Table with Automatic Status Pills)
const DataTable = defineComponent({
  name: 'DataTable',
  description: 'Structured table displaying records with automatic styled status pills.',
  props: z.object({
    title: z.string(),
    columns: z.array(z.string()),
    rows: z.array(z.array(z.union([z.string(), z.number(), z.null()]))),
  }),
  component: ({ props }) => {
    const columns = Array.isArray(props.columns) ? props.columns : [];
    const rows = Array.isArray(props.rows) ? props.rows : [];
    return (
      <div className="card openui-chart-card">
        <div className="card-header" style={{ marginBottom: 8 }}>
          <h3 className="card-title">{props.title}</h3>
          <span className="badge badge-gray">{rows.length} row(s)</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {columns.map((col, idx) => <th key={idx}>{col}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={Math.max(1, columns.length)} style={{ color: '#7c8594' }}>No matching records.</td></tr>
              ) : (
                rows.map((row, ri) => (
                  <tr key={ri}>
                    {(Array.isArray(row) ? row : []).map((cell, ci) => {
                      const str = String(cell ?? '—').trim();
                      const upper = str.toUpperCase().replace(/\s+/g, '_');
                      if (KNOWN_STATUSES.has(upper)) {
                        return <td key={ci}><StatusBadge status={upper} /></td>;
                      }
                      return <td key={ci}>{str}</td>;
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  },
});

// 10. Callout (Insight / Warning Banner)
const Callout = defineComponent({
  name: 'Callout',
  description: 'Highlighted insight, recommendation, warning, or access notice banner.',
  props: z.object({
    title: z.string(),
    body: z.string(),
    tone: z.enum(['info', 'success', 'warning', 'danger']).optional().nullable(),
  }),
  component: ({ props }) => {
    const map = {
      info: { bg: '#eff5fc', border: '#c2d8f2', color: '#1e4e8c', Icon: Info },
      success: { bg: '#effaf4', border: '#bfe8d2', color: '#166534', Icon: CheckCircle2 },
      warning: { bg: '#fffbeb', border: '#fde68a', color: '#92400e', Icon: AlertTriangle },
      danger: { bg: '#fef2f2', border: '#fecaca', color: '#991b1b', Icon: AlertOctagon },
    };
    const cfg = map[props.tone || 'info'] || map.info;
    const Icon = cfg.Icon;
    return (
      <div className="openui-callout" style={{ background: cfg.bg, borderColor: cfg.border, color: cfg.color }}>
        <Icon size={16} style={{ flexShrink: 0, marginTop: 1 }} />
        <div>
          <div style={{ fontWeight: 700, fontSize: 12.5 }}>{props.title}</div>
          <div style={{ fontSize: 12.5, marginTop: 2, opacity: 0.92 }}>{props.body}</div>
        </div>
      </div>
    );
  },
});

// 11. TextBlock (Concise Analytical Narrative)
const TextBlock = defineComponent({
  name: 'TextBlock',
  description: 'Concise analytical explanation or narrative summary block.',
  props: z.object({
    heading: z.string().optional().nullable(),
    body: z.string(),
  }),
  component: ({ props }) => (
    <div className="openui-textblock">
      {props.heading && <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 3, color: '#1f2937' }}>{props.heading}</div>}
      <p style={{ fontSize: 12.5, color: '#4b5563', lineHeight: 1.55 }}>{props.body}</p>
    </div>
  ),
});

// 12. FollowUps (Interactive Clickable Action Chips)
const FollowUps = defineComponent({
  name: 'FollowUps',
  description: 'Clickable follow-up question suggestions that trigger the next assistant turn.',
  props: z.object({
    suggestions: z.array(z.string()),
  }),
  component: ({ props }) => {
    const triggerAction = useTriggerAction();
    const list = Array.isArray(props.suggestions) ? props.suggestions.filter(Boolean) : [];
    if (list.length === 0) return null;
    return (
      <div className="openui-followups">
        <span className="openui-followups-label">
          <Sparkles size={12} /> Follow-up:
        </span>
        {list.map((q, idx) => (
          <button
            key={idx}
            type="button"
            className="openui-chip"
            onClick={() => triggerAction(q, 'followUps', { type: 'follow_up', params: { prompt: q } })}
          >
            {q}
          </button>
        ))}
      </div>
    );
  },
});

export const firstGearLibrary = createLibrary({
  root: 'Report',
  components: [
    Report,
    Section,
    Grid,
    StatCard,
    BarChart,
    LineChart,
    PieChart,
    ProgressList,
    DataTable,
    Callout,
    TextBlock,
    FollowUps,
  ],
});
