import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * Renders an Ola Maps GeoJSON LineString driving route with auto-fitted bounds,
 * subtle grid backdrop, Origin (green) & Destination (plum) pins, distance/duration badges,
 * and an interactive clickable car marker that animates smoothly along the road geometry.
 */
export default function RouteMapPreview({ route, height = 220, showControls = false }) {
  const rafRef = useRef(null);
  const progressRef = useRef(0);
  const [status, setStatus] = useState('Ready'); // Ready | Paused | Moving | Arrived
  const [carState, setCarState] = useState(null);

  const validCoords = useMemo(() => {
    if (!route) return [];
    const coords =
      Array.isArray(route.geometry?.coordinates) && route.geometry.coordinates.length >= 2
        ? route.geometry.coordinates
        : [
            [Number(route.originLng), Number(route.originLat)],
            [Number(route.destLng), Number(route.destLat)],
          ];
    return coords.filter(([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat));
  }, [route]);

  const w = 520;
  const h = 220;
  const pad = 28;

  const { points, screenPoints, start, end } = useMemo(() => {
    if (validCoords.length === 1) {
      return {
        points: '',
        screenPoints: [{ x: w / 2, y: h / 2 }],
        start: { x: w / 2, y: h / 2 },
        end: null,
      };
    }
    if (validCoords.length < 2) {
      return { points: '', screenPoints: [], start: null, end: null };
    }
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

    const pts = validCoords.map(([lng, lat]) => ({ x: toX(lng), y: toY(lat) }));
    const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    return {
      points: poly,
      screenPoints: pts,
      start: pts[0],
      end: pts[pts.length - 1],
    };
  }, [validCoords]);

  useEffect(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    progressRef.current = 0;
    setStatus('Ready');
    if (screenPoints.length >= 2) {
      const dx = screenPoints[1].x - screenPoints[0].x;
      const dy = screenPoints[1].y - screenPoints[0].y;
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      setCarState({ x: screenPoints[0].x, y: screenPoints[0].y, angle });
    } else {
      setCarState(null);
    }
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [route?.id, screenPoints]);

  if (!route) return null;

  if (validCoords.length < 1 || !start) {
    return <div style={{ fontSize: 12, color: '#7c8594' }}>No valid coordinates available to preview.</div>;
  }

  const pauseCarAnimation = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (status === 'Moving') setStatus('Paused');
  };

  const resetCarAnimation = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    progressRef.current = 0;
    setStatus('Ready');
    if (screenPoints.length >= 2) {
      const dx = screenPoints[1].x - screenPoints[0].x;
      const dy = screenPoints[1].y - screenPoints[0].y;
      setCarState({
        x: screenPoints[0].x,
        y: screenPoints[0].y,
        angle: (Math.atan2(dy, dx) * 180) / Math.PI,
      });
    }
  };

  const startCarAnimation = () => {
    if (status === 'Moving') {
      pauseCarAnimation();
      return;
    }
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (screenPoints.length < 2) return;

    const segments = [];
    let totalLength = 0;
    for (let i = 0; i < screenPoints.length - 1; i++) {
      const a = screenPoints[i];
      const b = screenPoints[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len > 0) {
        segments.push({ a, b, len, angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI });
        totalLength += len;
      }
    }
    if (totalLength === 0) return;

    const durationMs = Math.max(3000, Math.min(12000, totalLength * 18));
    const initialProgress = status === 'Arrived' ? 0 : progressRef.current;
    const startTime = performance.now() - initialProgress * durationMs;
    setStatus('Moving');

    const step = (now) => {
      const progress = Math.min((now - startTime) / durationMs, 1);
      progressRef.current = progress;
      const targetDist = progress * totalLength;

      let acc = 0;
      let currentSeg = segments[segments.length - 1];
      let segT = 1;

      for (const seg of segments) {
        if (acc + seg.len >= targetDist) {
          currentSeg = seg;
          segT = (targetDist - acc) / seg.len;
          break;
        }
        acc += seg.len;
      }

      setCarState({
        x: currentSeg.a.x + (currentSeg.b.x - currentSeg.a.x) * segT,
        y: currentSeg.a.y + (currentSeg.b.y - currentSeg.a.y) * segT,
        angle: currentSeg.angle,
      });

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        setStatus('Arrived');
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(step);
  };

  const statusBadgeClass =
    status === 'Moving'
      ? 'badge badge-blue'
      : status === 'Arrived'
      ? 'badge badge-green'
      : 'badge';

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
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span className={statusBadgeClass}>{status}</span>
          {route.estimatedDistanceM > 0 && (
            <span className="badge badge-blue">{(route.estimatedDistanceM / 1000).toFixed(1)} km</span>
          )}
          {route.estimatedDurationS > 0 && (
            <span className="badge badge-green">{Math.round(route.estimatedDurationS / 60)} min</span>
          )}
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={height} style={{ display: 'block' }}>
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
        <circle cx={start.x} cy={start.y} r="7" fill="#2fa86e" stroke="#fff" strokeWidth="2.5" />
        <text x={start.x} y={start.y - 12} textAnchor="middle" fontSize="10" fontWeight="700" fill="#166534">
          START
        </text>

        {/* Destination pin (red) */}
        {end && (
          <>
            <circle cx={end.x} cy={end.y} r="7" fill="#dc2626" stroke="#fff" strokeWidth="2.5" />
            <text x={end.x} y={end.y - 12} textAnchor="middle" fontSize="10" fontWeight="700" fill="#b91c1c">
              END
            </text>
          </>
        )}

        {/* Numbered Intermediate Stop markers (purple) */}
        {Array.isArray(route.waypoints) &&
          route.waypoints.map((wp, idx) => {
            const wLng = Number(wp.lng);
            const wLat = Number(wp.lat);
            if (!Number.isFinite(wLng) || !Number.isFinite(wLat)) return null;
            const lngs = validCoords.map((c) => c[0]);
            const lats = validCoords.map((c) => c[1]);
            const minLng = Math.min(...lngs);
            const maxLng = Math.max(...lngs);
            const minLat = Math.min(...lats);
            const maxLat = Math.max(...lats);
            const spanLng = Math.max(maxLng - minLng, 0.001);
            const spanLat = Math.max(maxLat - minLat, 0.001);
            const wx = pad + ((wLng - minLng) / spanLng) * (w - pad * 2);
            const wy = h - pad - ((wLat - minLat) / spanLat) * (h - pad * 2);
            return (
              <g key={`wp-${idx}`}>
                <circle cx={wx} cy={wy} r="8" fill="#714B67" stroke="#fff" strokeWidth="2" />
                <text x={wx} y={wy + 3.5} textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff">
                  {idx + 1}
                </text>
              </g>
            );
          })}

        {/* Interactive Car Marker */}
        {carState && (
          <g
            transform={`translate(${carState.x.toFixed(1)}, ${carState.y.toFixed(1)}) rotate(${carState.angle.toFixed(1)})`}
            onClick={startCarAnimation}
            style={{ cursor: 'pointer' }}
            role="button"
            aria-label="Start or restart vehicle movement"
          >
            <title>Click to {status === 'Moving' ? 'restart' : 'start'} vehicle movement</title>
            <rect x="-12" y="-7" width="24" height="14" rx="4" fill="#1e3a8a" stroke="#ffffff" strokeWidth="2" />
            <rect x="2" y="-5" width="6" height="10" rx="1.5" fill="#93c5fd" />
            <circle cx="-6" cy="-7" r="2" fill="#0f172a" />
            <circle cx="6" cy="-7" r="2" fill="#0f172a" />
            <circle cx="-6" cy="7" r="2" fill="#0f172a" />
            <circle cx="6" cy="7" r="2" fill="#0f172a" />
          </g>
        )}
      </svg>

      {showControls && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 12px',
            background: '#fff',
            borderTop: '1px solid #eef0f3',
            fontSize: 12,
          }}
        >
          <span style={{ color: '#6b7280' }}>
            Simulated vehicle animation along saved road geometry
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              style={{ background: '#714B67', borderColor: '#714B67' }}
              onClick={startCarAnimation}
            >
              {status === 'Moving' ? 'Pause Simulation' : status === 'Paused' ? 'Resume Simulation' : 'Start Simulation'}
            </button>
            <button type="button" className="btn btn-sm" onClick={resetCarAnimation}>
              Reset
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
