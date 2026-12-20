export function SkeletonBlock({ width = '100%', height = 14, radius = 6, style = {} }) {
  return (
    <div
      className="skeleton-shimmer"
      style={{ width, height, borderRadius: radius, ...style }}
      aria-hidden="true"
    />
  );
}

export function TableSkeleton({ rows = 5, cols = 4 }) {
  return (
    <div className="card" aria-busy="true" aria-label="Loading table data">
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
        <SkeletonBlock width={160} height={18} />
        <SkeletonBlock width={90} height={14} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 12 }}>
            {Array.from({ length: cols }).map((__, cIdx) => (
              <SkeletonBlock key={cIdx} height={14} width={cIdx === 0 ? '80%' : '100%'} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard">
      <div className="control-bar">
        <SkeletonBlock width={230} height={26} />
        <div className="control-actions">
          <SkeletonBlock width={220} height={32} />
          <SkeletonBlock width={96} height={32} />
        </div>
      </div>

      <div className="kpi-grid">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="card kpi-card">
            <SkeletonBlock width="65%" height={13} />
            <div style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <div>
                <SkeletonBlock width={64} height={28} />
                <SkeletonBlock width={80} height={11} style={{ marginTop: 8 }} />
              </div>
              <SkeletonBlock width={58} height={30} radius={6} />
            </div>
          </div>
        ))}
      </div>

      <div className="grid-2">
        <div className="card">
          <SkeletonBlock width={180} height={16} style={{ marginBottom: 16 }} />
          <SkeletonBlock width="100%" height={190} radius={8} />
        </div>
        <div className="card">
          <SkeletonBlock width={160} height={16} style={{ marginBottom: 16 }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <SkeletonBlock width="100%" height={36} />
            <SkeletonBlock width="100%" height={36} />
            <SkeletonBlock width="100%" height={36} />
            <SkeletonBlock width="100%" height={36} />
          </div>
        </div>
      </div>

      <TableSkeleton rows={4} cols={5} />
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }} aria-busy="true" aria-label="Loading page">
      <div className="control-bar">
        <SkeletonBlock width={210} height={24} />
        <SkeletonBlock width={130} height={32} />
      </div>
      <div className="grid-2">
        <div className="card">
          <SkeletonBlock width="45%" height={16} style={{ marginBottom: 12 }} />
          <SkeletonBlock width="100%" height={14} style={{ marginBottom: 8 }} />
          <SkeletonBlock width="90%" height={14} style={{ marginBottom: 8 }} />
          <SkeletonBlock width="70%" height={14} />
        </div>
        <div className="card">
          <SkeletonBlock width="45%" height={16} style={{ marginBottom: 12 }} />
          <SkeletonBlock width="100%" height={14} style={{ marginBottom: 8 }} />
          <SkeletonBlock width="85%" height={14} style={{ marginBottom: 8 }} />
          <SkeletonBlock width="60%" height={14} />
        </div>
      </div>
      <TableSkeleton rows={4} cols={4} />
    </div>
  );
}
