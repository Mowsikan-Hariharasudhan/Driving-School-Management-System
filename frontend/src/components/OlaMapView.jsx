import { useEffect, useRef, useState } from 'react';
import { OlaMaps } from 'olamaps-web-sdk';

const POLLACHI_CENTER = [77.0085, 10.6589];
const OLA_STYLE_URL =
  'https://api.olamaps.io/tiles/vector/v1/styles/default-light-standard/style.json';

export default function OlaMapView({
  route,
  gpsLocation = null,
  onResolveRoute = null,
  resolving = false,
  resolveError = null,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const olaRef = useRef(null);
  const markersRef = useRef([]);
  const gpsMarkerRef = useRef(null);

  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapError, setMapError] = useState(null);

  const apiKey = import.meta.env.VITE_OLA_MAPS_API_KEY?.trim();

  // Initialize Ola Maps Web SDK once
  useEffect(() => {
    if (!containerRef.current) return;
    if (!apiKey) {
      setMapError(
        'VITE_OLA_MAPS_API_KEY is not configured in frontend/.env. Add your Ola Maps browser API key and restart Vite.'
      );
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
          center: POLLACHI_CENTER,
          zoom: 13,
        })
      );

      if (!map) {
        setMapError('Ola Maps SDK did not return a map instance.');
        return;
      }

      mapRef.current = map;

      if (typeof map.on === 'function') {
        map.on('load', () => {
          setMapLoaded(true);
          setMapError(null);
        });

        map.on('error', (e) => {
          const status = e?.error?.status;
          if (status === 401) {
            setMapError(
              'Ola Maps authentication rejected (401). Verify VITE_OLA_MAPS_API_KEY in frontend/.env is a valid browser API key with Maps/Tiles enabled and allows http://localhost:5173.'
            );
          } else if (status === 403) {
            setMapError(
              'Ola Maps service unauthorized (403). Enable Vector Tiles / Maps permissions for this API key in the Ola Maps console.'
            );
          } else {
            setMapError(e?.error?.message || 'Failed to load Ola Maps tiles.');
          }
        });
      } else {
        setMapLoaded(true);
      }

      if (typeof ResizeObserver !== 'undefined' && typeof map.resize === 'function') {
        resizeObserver = new ResizeObserver(() => {
          map.resize();
        });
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
      if (resizeObserver) resizeObserver.disconnect();
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      if (gpsMarkerRef.current) {
        gpsMarkerRef.current.remove();
        gpsMarkerRef.current = null;
      }
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      setMapLoaded(false);
    };
  }, [apiKey]);

  // Update route geometry & markers without recreating the map
  useEffect(() => {
    const map = mapRef.current;
    const ola = olaRef.current;
    if (!map || !ola || !mapLoaded) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const coords = route?.route_geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) {
      if (map.getLayer('dsms-route-layer')) map.removeLayer('dsms-route-layer');
      if (map.getSource('dsms-route-source')) map.removeSource('dsms-route-source');
      return;
    }

    const geojson = {
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: coords,
      },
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
        paint: { 'line-color': '#1e3a8a', 'line-width': 5 },
      });
    }

    const startMarker = ola
      .addMarker({ color: '#16a34a' })
      .setLngLat(coords[0])
      .addTo(map);
    const endMarker = ola
      .addMarker({ color: '#dc2626' })
      .setLngLat(coords[coords.length - 1])
      .addTo(map);
    markersRef.current.push(startMarker, endMarker);

    if (Array.isArray(route?.waypoints)) {
      route.waypoints.forEach((wp) => {
        if (wp?.lng != null && wp?.lat != null) {
          const wpMarker = ola
            .addMarker({ color: '#f59e0b' })
            .setLngLat([wp.lng, wp.lat])
            .addTo(map);
          markersRef.current.push(wpMarker);
        }
      });
    }

    const lngs = coords.map((c) => c[0]);
    const lats = coords.map((c) => c[1]);
    map.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: 48, duration: 600 }
    );
  }, [route, mapLoaded]);

  // Update live GPS marker
  useEffect(() => {
    const map = mapRef.current;
    const ola = olaRef.current;
    if (!map || !ola || !mapLoaded || !gpsLocation) return;

    const lngLat = [gpsLocation.longitude, gpsLocation.latitude];
    if (!gpsMarkerRef.current) {
      gpsMarkerRef.current = ola.addMarker({ color: '#2563eb' }).setLngLat(lngLat).addTo(map);
    } else {
      gpsMarkerRef.current.setLngLat(lngLat);
    }
  }, [gpsLocation, mapLoaded]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="px-4 py-3 bg-[#1e3a8a] text-white flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-wider text-blue-200">Ola Maps</p>
          <h3 className="text-sm font-semibold">
            {route ? route.route_name : 'Pollachi, Tamil Nadu'}
          </h3>
        </div>
        {onResolveRoute && route && (
          <button
            type="button"
            onClick={() => onResolveRoute(route.id)}
            disabled={resolving}
            className="px-3 py-1.5 rounded-lg bg-white text-[#1e3a8a] text-xs font-semibold hover:bg-blue-50 disabled:opacity-50"
          >
            {resolving ? 'Resolving...' : 'Resolve via Ola Maps'}
          </button>
        )}
      </div>

      {(mapError || resolveError) && (
        <div className="px-4 py-2.5 bg-rose-50 border-b border-rose-200 text-xs text-rose-800">
          {mapError || resolveError}
        </div>
      )}

      <div className="relative w-full h-[420px] bg-slate-100">
        <div ref={containerRef} className="w-full h-full" />
      </div>

      {route && (
        <div className="p-3 bg-slate-50 border-t border-slate-200 grid grid-cols-2 gap-3 text-xs text-slate-600">
          <div className="bg-white p-2.5 rounded-lg border border-slate-200">
            <span className="font-semibold text-slate-800">Start:</span> {route.starting_location}
          </div>
          <div className="bg-white p-2.5 rounded-lg border border-slate-200">
            <span className="font-semibold text-slate-800">Destination:</span> {route.destination}
          </div>
        </div>
      )}
    </div>
  );
}
