/**
 * Renders an Ola Maps GeoJSON LineString driving route with auto-fitted bounds,
 * subtle grid backdrop, Origin (green) & Destination (plum) pins, and distance/duration badges.
 */
export default function RouteMapPreview({ route }) {
  if (!route) return null;

  const coords = Array.isArray(route.geometry?.coordinates) && route.geometry.coordinates.length >= 2
    ? route.geometry.coordinates
    : [
        [Number(route.originLng), Number(route.originLat)],
        [Number(route.destLng), Number(route.destLat)],
      ];

  const validCoords = coords.filter(([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat));
  if (validCoords.length < 2) {
    return <div style={{ fontSize: 12, color: '#7c8594' }}>No valid coordinates available to preview.</div>;
  }

  const w = 520;
  const h = 220;
  const pad = 28;
  const lngs = validCoords.map((c) => c[0]);
  const lats = validCoords.map((c) => c[1]);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const spanLng = Math.max(maxLng - minLng, 0.001);
  const spanLat = Math.max(maxLat - minLat, 0.001);

  const toX = (lng) => pad + ((lng - minLng) / spanLng) * (w - pad * 2);
  const toY = (lat) => h - pad - ((lat - minLat) / spanLat) * (h - pad * 2);

  const points = validCoords.map(([lng, lat]) => `${toX(lng).toFixed(1)},${toY(lat).toFixed(1)}`).join(' ');
  const start = validCoords[0];
  const end = validCoords[validCoords.length - 1];

  return (
    <div style={{ border: '1px solid #e5e7eb', borderRadius: 10, overflow: 'hidden', background: '#f8fafc' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '8px 12px',
          background: '#fff',
          borderBottom: '1px solid #eef0f3',
          fontSize: 12,
        }}
      >
        <div>
          <strong>{route.routeCode ? `${route.routeCode} · ` : ''}{route.name || 'Route Preview'}</strong>
          <div style={{ fontSize: 11, color: '#6b7280' }}>{route.originName} → {route.destName}</div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {route.estimatedDistanceM > 0 && (
            <span className="badge badge-blue">{(route.estimatedDistanceM / 1000).toFixed(1)} km</span>
          )}
          {route.estimatedDurationS > 0 && (
            <span className="badge badge-green">{Math.round(route.estimatedDurationS / 60)} min</span>
          )}
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="220" style={{ display: 'block' }}>
        {/* Subtle map grid */}
        {[0.2, 0.4, 0.6, 0.8].map((t) => (
          <g key={t}>
            <line x1={w * t} y1={0} x2={w * t} y2={h} stroke="#e9edf2" strokeWidth="1" />
            <line x1={0} y1={h * t} x2={w} y2={h * t} stroke="#e9edf2" strokeWidth="1" />
          </g>
        ))}

        {/* Road-following Ola Maps polyline */}
        <polyline
          fill="none"
          stroke="rgba(98, 68, 97, 0.22)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points}
        />
        <polyline
          fill="none"
          stroke="#624461"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points}
        />

        {/* Origin pin (green) */}
        <circle cx={toX(start[0])} cy={toY(start[1])} r="7" fill="#2fa86e" stroke="#fff" strokeWidth="2.5" />
        <text x={toX(start[0])} y={toY(start[1]) - 12} textAnchor="middle" fontSize="10" fontWeight="700" fill="#166534">
          START
        </text>

        {/* Destination pin (plum) */}
        <circle cx={toX(end[0])} cy={toY(end[1])} r="7" fill="#624461" stroke="#fff" strokeWidth="2.5" />
        <text x={toX(end[0])} y={toY(end[1]) - 12} textAnchor="middle" fontSize="10" fontWeight="700" fill="#4f354e">
          END
        </text>
      </svg>
    </div>
  );
}
