/**
 * Reusable shimmer skeleton loaders matching FirstGear ERP card, KPI, table, and profile layouts.
 */
export function SkeletonBlock({ width = '100%', height = 14, radius = 6, style = {} }) {
  return (
    <div
      className="fg-skeleton"
      style={{ width, height, borderRadius: radius, ...style }}
      aria-hidden="true"
    />
  );
}

export function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard">
      <div className="control-bar">
        <SkeletonBlock width={230} height={26} />
        <div style={{ display: 'flex', gap: 8 }}>
          <SkeletonBlock width={220} height={32} />
          <SkeletonBlock width={100} height={32} />
        </div>
      </div>

      <div className="kpi-grid">
        {[1, 2, 3, 4, 5].map((i) => (
          <div className="card kpi-card" key={i}>
            <SkeletonBlock width="58%" height={12} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 14 }}>
              <div style={{ width: '55%' }}>
                <SkeletonBlock width="80%" height={26} />
                <SkeletonBlock width="65%" height={11} style={{ marginTop: 8 }} />
              </div>
              <SkeletonBlock width={46} height={46} radius={99} />
            </div>
          </div>
        ))}
      </div>

      <div className="grid-2">
        {[1, 2].map((i) => (
          <div className="card" key={i}>
            <SkeletonBlock width={160} height={16} style={{ marginBottom: 14 }} />
            {[1, 2, 3, 4, 5].map((r) => (
              <div key={r} style={{ display: 'flex', gap: 12, padding: '10px 0', borderBottom: '1px solid #f0f1f4' }}>
                <SkeletonBlock width="22%" height={12} />
                <SkeletonBlock width="28%" height={12} />
                <SkeletonBlock width="20%" height={12} />
                <SkeletonBlock width="20%" height={18} radius={99} />
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="grid-3">
        {[1, 2, 3].map((i) => (
          <div className="card" key={i} style={{ minHeight: 200 }}>
            <SkeletonBlock width={140} height={16} style={{ marginBottom: 14 }} />
            <SkeletonBlock width="100%" height={140} radius={10} />
          </div>
        ))}
      </div>
    </div>
  );
}


export function TableSkeleton({ rows = 6, cols = 6, titleWidth = 190 }) {
  return (
    <div aria-busy="true" aria-label="Loading data">
      <div className="control-bar">
        <SkeletonBlock width={titleWidth} height={24} />
        <SkeletonBlock width={130} height={32} />
      </div>
      <div className="card">
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 12, paddingBottom: 10, borderBottom: '1px solid #e5e7eb' }}>
          {Array.from({ length: cols }).map((_, i) => (
            <SkeletonBlock key={i} width="70%" height={11} />
          ))}
        </div>
        {Array.from({ length: rows }).map((_, ri) => (
          <div
            key={ri}
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${cols}, 1fr)`,
              gap: 12,
              padding: '13px 0',
              borderBottom: ri === rows - 1 ? 'none' : '1px solid #f0f1f4',
            }}
          >
            {Array.from({ length: cols }).map((_, ci) => (
              <SkeletonBlock key={ci} width={ci === 0 ? '68%' : ci === cols - 1 ? '55%' : '82%'} height={13} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}


export function ProfileSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading profile">
      <div className="control-bar">
        <SkeletonBlock width={150} height={24} />
        <SkeletonBlock width={120} height={22} radius={99} />
      </div>
      <div className="card" style={{ marginBottom: 14, display: 'flex', alignItems: 'center', gap: 14 }}>
        <SkeletonBlock width={58} height={58} radius={99} />
        <div style={{ flex: 1 }}>
          <SkeletonBlock width={190} height={20} />
          <SkeletonBlock width={240} height={12} style={{ marginTop: 8 }} />
        </div>
      </div>
      <div className="grid-2">
        <div className="card" style={{ minHeight: 240 }}>
          <SkeletonBlock width={160} height={16} style={{ marginBottom: 16 }} />
          <div className="form-grid">
            <SkeletonBlock height={38} />
            <SkeletonBlock height={38} />
            <SkeletonBlock height={38} />
            <SkeletonBlock height={38} />
          </div>
        </div>
        <div className="card" style={{ minHeight: 240 }}>
          <SkeletonBlock width={160} height={16} style={{ marginBottom: 16 }} />
          <SkeletonBlock height={38} style={{ marginBottom: 12 }} />
          <SkeletonBlock height={38} style={{ marginBottom: 12 }} />
          <SkeletonBlock height={38} />
        </div>
      </div>
    </div>
  );
}

// Compatibility alias for teammate-contributed pages
export const PageSkeleton = DashboardSkeleton;
