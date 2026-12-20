import { useEffect, useRef, useState } from 'react';
import { OlaMaps } from 'olamaps-web-sdk';

const DEFAULT_CENTER = [77.0085, 10.6589];
const OLA_STYLE_URL =
  'https://api.olamaps.io/tiles/vector/v1/styles/default-light-standard/style.json';

export default function OlaMapView({ route, height = 420 }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const olaRef = useRef(null);
  const markersRef = useRef([]);
  const simMarkerRef = useRef(null);
  const rafRef = useRef(null);
  const progressRef = useRef(0);

  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapError, setMapError] = useState(null);
  const [simStatus, setSimStatus] = useState('Ready'); // Ready | Moving | Paused | Arrived
  const [vehicleMode, setVehicleMode] = useState('CAR'); // CAR | BIKE

  const apiKey = import.meta.env.VITE_OLA_MAPS_API_KEY?.trim();

  useEffect(() => {
    if (!containerRef.current) return;
    if (!apiKey) {
      setMapError('VITE_OLA_MAPS_API_KEY is missing in client/.env.');
      return;
    }

    setMapError(null);
    let resizeObserver;
    let cancelled = false;

    (async () => {
      try {
        const olaMaps = new OlaMaps({ apiKey });
        olaRef.current = olaMaps;

        const map = await Promise.resolve(
          olaMaps.init({
            style: OLA_STYLE_URL,
            container: containerRef.current,
            center: DEFAULT_CENTER,
            zoom: 12,
          })
        );

        if (cancelled || !map) return;
        mapRef.current = map;

        if (typeof map.on === 'function') {
          const markLoaded = () => {
            if (!cancelled) {
              if (typeof map.resize === 'function') map.resize();
              setMapLoaded(true);
              setMapError(null);
            }
          };
          map.on('load', markLoaded);
          map.on('styledata', () => {
            if (typeof map.isStyleLoaded === 'function' && map.isStyleLoaded()) {
              markLoaded();
            }
          });
          if (typeof map.isStyleLoaded === 'function' && map.isStyleLoaded()) {
            markLoaded();
          }
          map.once?.('idle', markLoaded);
          map.once?.('render', () => {
            if (!cancelled) {
              markLoaded();
            }
          });
          map.on('error', (e) => {
            if (!cancelled) {
              const msg = e?.error?.message || '';
              // Ignore non-fatal Ola Maps style warning for optional 3d_model layer
              if (msg.includes('3d_model')) return;
              const status = e?.error?.status;
              if (status === 401 || status === 403) {
                setMapError(`Ola Maps authentication/permission error (${status}).`);
              } else if (msg) {
                setMapError(msg);
              }
            }
          });
        } else {
          setMapLoaded(true);
        }

        if (typeof ResizeObserver !== 'undefined' && typeof map.resize === 'function') {
          resizeObserver = new ResizeObserver(() => map.resize());
          resizeObserver.observe(containerRef.current);
        }
      } catch (err) {
        if (!cancelled) {
          setMapError(err?.message || 'Failed to initialize Ola Maps Web SDK.');
        }
      }
    })();

    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (simMarkerRef.current) {
        simMarkerRef.current.remove();
        simMarkerRef.current = null;
      }
      if (resizeObserver) resizeObserver.disconnect();
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      setMapLoaded(false);
    };
  }, [apiKey]);

  useEffect(() => {
    const map = mapRef.current;
    const ola = olaRef.current;
    if (!map || !ola || !mapLoaded) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const allPoints = [];

    if (route?.originLng != null && route?.originLat != null) {
      const pt = [Number(route.originLng), Number(route.originLat)];
      allPoints.push(pt);
      markersRef.current.push(ola.addMarker({ color: '#16a34a' }).setLngLat(pt).addTo(map));
    }

    if (Array.isArray(route?.waypoints)) {
      route.waypoints.forEach((wp) => {
        if (wp?.lng != null && wp?.lat != null) {
          const pt = [Number(wp.lng), Number(wp.lat)];
          allPoints.push(pt);
          markersRef.current.push(ola.addMarker({ color: '#714B67' }).setLngLat(pt).addTo(map));
        }
      });
    }

    if (route?.destLng != null && route?.destLat != null) {
      const pt = [Number(route.destLng), Number(route.destLat)];
      allPoints.push(pt);
      markersRef.current.push(ola.addMarker({ color: '#dc2626' }).setLngLat(pt).addTo(map));
    }

    const coords = route?.geometry?.coordinates;
    if (Array.isArray(coords) && coords.length >= 2) {
      const geojson = {
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: coords },
      };
      if (map.getSource('dsms-route-source')) {
        map.getSource('dsms-route-source').setData(geojson);
      } else {
        map.addSource('dsms-route-source', { type: 'geojson', data: geojson });
        map.addLayer({
          id: 'dsms-route-layer',
          type: 'line',
          source: 'dsms-route-source',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: { 'line-color': '#714B67', 'line-width': 5 },
        });
      }
      coords.forEach((c) => allPoints.push(c));
    } else {
      if (map.getLayer('dsms-route-layer')) map.removeLayer('dsms-route-layer');
      if (map.getSource('dsms-route-source')) map.removeSource('dsms-route-source');
    }

    if (allPoints.length === 1) {
      map.flyTo({ center: allPoints[0], zoom: 14 });
    } else if (allPoints.length >= 2) {
      const lngs = allPoints.map((c) => c[0]);
      const lats = allPoints.map((c) => c[1]);
      map.fitBounds(
        [
          [Math.min(...lngs), Math.min(...lats)],
          [Math.max(...lngs), Math.max(...lats)],
        ],
        { padding: 50, duration: 500 }
      );
    }
  }, [route, mapLoaded]);

  const coords = route?.geometry?.coordinates;
  const hasRoute = Array.isArray(coords) && coords.length >= 2;

  const createVehicleEl = (mode) => {
    const el = document.createElement('div');
    el.style.width = '64px';
    el.style.height = '64px';
    el.style.zIndex = '20';
    el.style.display = 'flex';
    el.style.alignItems = 'center';
    el.style.justifyContent = 'center';
    el.style.background = 'transparent';
    el.style.filter = 'drop-shadow(0 4px 6px rgba(0,0,0,0.45))';
    el.innerHTML =
      mode === 'BIKE'
        ? `<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#714B67" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="17.5" r="3.5" fill="#1f2937"/><circle cx="18.5" cy="17.5" r="3.5" fill="#1f2937"/><path d="M15 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm-3 11.5V14l-3-3 4-3 2 3h2"/></svg>`
        : `<svg width="58" height="58" viewBox="0 0 24 24" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.2"><path d="M5 11l1.5-4.5h11L19 11m-14 0v6a1 1 0 001 1h1a1 1 0 001-1v-1h8v1a1 1 0 001 1h1a1 1 0 001-1v-6m-14 0h14M7.5 14h.01M16.5 14h.01"/><rect x="6.5" y="7.5" width="11" height="3" rx="0.5" fill="#e2e8f0"/></svg>`;
    return el;
  };

  const resetSim = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    progressRef.current = 0;
    setSimStatus('Ready');
    if (simMarkerRef.current && hasRoute) {
      simMarkerRef.current.setLngLat(coords[0]);
    }
  };

  const toggleSim = () => {
    const map = mapRef.current;
    const ola = olaRef.current;
    if (!map || !ola || !hasRoute) return;

    if (simStatus === 'Moving') {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      setSimStatus('Paused');
      return;
    }

    if (!simMarkerRef.current) {
      simMarkerRef.current = ola.addMarker({ element: createVehicleEl(vehicleMode) }).setLngLat(coords[0]).addTo(map);
    }

    const startIdx = simStatus === 'Arrived' ? 0 : progressRef.current;
    const durationMs = 7000;
    const startTime = performance.now() - startIdx * durationMs;
    setSimStatus('Moving');

    const step = (now) => {
      const p = Math.min((now - startTime) / durationMs, 1);
      progressRef.current = p;
      const exactIdx = p * (coords.length - 1);
      const i = Math.min(Math.floor(exactIdx), coords.length - 2);
      const t = exactIdx - i;
      const lng = coords[i][0] + (coords[i + 1][0] - coords[i][0]) * t;
      const lat = coords[i][1] + (coords[i + 1][1] - coords[i][1]) * t;
      simMarkerRef.current?.setLngLat([lng, lat]);

      if (p < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        setSimStatus('Arrived');
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(step);
  };

  return (
    <div style={{ border: '1px solid #DED5DC', borderRadius: 10, overflow: 'hidden', background: '#fff' }}>
      {mapError && (
        <div style={{ padding: '8px 12px', background: '#fef2f2', color: '#b91c1c', fontSize: 12, borderBottom: '1px solid #fecaca' }}>
          {mapError}
        </div>
      )}
      <div style={{ position: 'relative', width: '100%', height }}>
        <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
        {hasRoute && (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'absolute',
              bottom: 12,
              right: 12,
              zIndex: 10,
              background: 'rgba(255,255,255,0.96)',
              border: '1px solid #DED5DC',
              borderRadius: 10,
              padding: '8px 10px',
              boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 12,
            }}
          >
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setVehicleMode('CAR');
                if (simMarkerRef.current) {
                  simMarkerRef.current.remove();
                  simMarkerRef.current = null;
                }
              }}
              style={{
                background: vehicleMode === 'CAR' ? '#714B67' : '#fff',
                color: vehicleMode === 'CAR' ? '#fff' : '#374151',
              }}
            >
              🚗
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setVehicleMode('BIKE');
                if (simMarkerRef.current) {
                  simMarkerRef.current.remove();
                  simMarkerRef.current = null;
                }
              }}
              style={{
                background: vehicleMode === 'BIKE' ? '#714B67' : '#fff',
                color: vehicleMode === 'BIKE' ? '#fff' : '#374151',
              }}
            >
              🏍️
            </button>
            <span style={{ color: '#5B3A52', fontWeight: 600 }}>
              {simStatus === 'Moving' ? '28 km/h' : simStatus}
            </span>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              style={{ background: '#714B67', borderColor: '#714B67' }}
              onClick={toggleSim}
            >
              {simStatus === 'Moving' ? 'Pause' : simStatus === 'Paused' ? 'Resume' : 'Start Journey'}
            </button>
            <button type="button" className="btn btn-sm" onClick={resetSim}>
              Reset
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
