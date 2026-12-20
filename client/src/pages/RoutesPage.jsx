import { useEffect, useState } from 'react';
import { Map, Plus, Search, Eye } from 'lucide-react';
import { api } from '../services/api';
import Modal from '../components/Modal';
import RouteMapPreview from '../components/RouteMapPreview';
import { TableSkeleton } from '../components/SkeletonLoader';

export default function RoutesPage() {
  const [routes, setRoutes] = useState([]);
  const [configured, setConfigured] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [form, setForm] = useState({
    name: '',
    description: '',
    originName: '',
    originLat: '',
    originLng: '',
    destName: '',
    destLat: '',
    destLng: '',
  });

  async function load() {
    const [st, rt] = await Promise.all([api.get('/routes/status'), api.get('/routes')]);
    setConfigured(Boolean(st.data?.configured));
    setRoutes(rt.data || []);
  }

  useEffect(() => {
    load().catch((e) => setErr(e.message)).finally(() => setLoading(false));
  }, []);

  async function searchPlaces() {
    if (!searchQuery.trim()) return;
    setErr('');
    try {
      const res = await api.get(`/routes/places/autocomplete?input=${encodeURIComponent(searchQuery)}`);
      setSuggestions(res.data || []);
    } catch (e) { setErr(e.message); }
  }

  async function pickPlace(place, target) {
    setErr('');
    try {
      const res = await api.get(`/routes/places/details?place_id=${encodeURIComponent(place.place_id)}`);
      const d = res.data;
      if (target === 'origin') {
        setForm((f) => ({ ...f, originName: d.place_name, originLat: d.latitude, originLng: d.longitude }));
      } else {
        setForm((f) => ({ ...f, destName: d.place_name, destLat: d.latitude, destLng: d.longitude }));
      }
      setSuggestions([]);
      setSearchQuery('');
    } catch (e) { setErr(e.message); }
  }

  async function handleSave(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      let generated = { geometry: null, estimatedDistanceM: 0, estimatedDurationS: 0 };
      if (configured) {
        const gRes = await api.post('/routes/generate', {
          origin: { lat: form.originLat, lng: form.originLng },
          destination: { lat: form.destLat, lng: form.destLng },
        });
        generated = gRes.data;
      }
      await api.post('/routes', { ...form, ...generated });
      setMsg('Training route saved and ready for lesson allocation.');
      setShowCreate(false);
      setForm({ name: '', description: '', originName: '', originLat: '', originLng: '', destName: '', destLat: '', destLng: '' });
      load();
    } catch (e2) { setErr(e2.message); }
  }

  if (loading && !err) return <TableSkeleton rows={5} cols={5} titleWidth={200} />;

  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row">
          <h1 className="page-title">Training Routes &amp; Ola Maps</h1>
        </div>
        <div className="control-actions">
          
          <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
            <Plus size={14} /> New Route
          </button>
        </div>
      </div>

      {err && <div className="alert alert-error">{err}</div>}
      {msg && <div className="alert alert-success">{msg}</div>}

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Route Name</th>
                <th>Origin</th>
                <th>Destination</th>
                <th>Distance</th>
                <th>Est. Duration</th>
                <th>Assigned Lessons</th>
                <th>Preview</th>
              </tr>
            </thead>
            <tbody>
              {routes.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', color: '#7c8594', padding: 24 }}>
                    <Map size={20} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                    No training routes saved yet. Add <code>OLA_MAPS_API_KEY</code> in <code>server/.env</code> to generate road-following routes via Ola Maps.
                  </td>
                </tr>
              ) : (
                routes.map((r) => (
                  <tr key={r.id}>
                    <td><span className="ref-link">{r.routeCode}</span></td>
                    <td><strong>{r.name}</strong></td>
                    <td>{r.originName}</td>
                    <td>{r.destName}</td>
                    <td>{r.estimatedDistanceM ? `${(r.estimatedDistanceM / 1000).toFixed(1)} km` : '—'}</td>
                    <td>{r.estimatedDurationS ? `${Math.round(r.estimatedDurationS / 60)} min` : '—'}</td>
                    <td>{r._count?.lessons || 0}</td>
                    <td>
                      <button className="btn btn-sm" onClick={() => setSelectedRoute(r)} title="Preview Route Map">
                        <Eye size={13} /> Map
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedRoute && (
        <div style={{ marginTop: 14 }}>
          <RouteMapPreview route={selectedRoute} />
        </div>
      )}

      <Modal open={showCreate} title="Create Training Route" onClose={() => setShowCreate(false)}>
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            <div className="field"><label>Route Name</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g., Kothrud Hill-Start Loop" /></div>
            <div className="field"><label>Description</label><input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          </div>

          {configured && (
            <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 8, padding: 10 }}>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  style={{ flex: 1, padding: '6px 10px', border: '1px solid #e5e7eb', borderRadius: 6, fontSize: 12.5 }}
                  placeholder="Search place via Ola Maps..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <button type="button" className="btn btn-sm" onClick={searchPlaces}><Search size={13} /> Search</button>
              </div>
              {suggestions.length > 0 && (
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {suggestions.map((s) => (
                    <div key={s.place_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, padding: '4px 0', borderBottom: '1px solid #eef0f3' }}>
                      <span>{s.formatted_address}</span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button type="button" className="btn btn-sm" onClick={() => pickPlace(s, 'origin')}>Set Origin</button>
                        <button type="button" className="btn btn-sm" onClick={() => pickPlace(s, 'dest')}>Set Dest</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="form-grid">
            <div className="field"><label>Origin Name</label><input required value={form.originName} onChange={(e) => setForm({ ...form, originName: e.target.value })} /></div>
            <div className="field"><label>Destination Name</label><input required value={form.destName} onChange={(e) => setForm({ ...form, destName: e.target.value })} /></div>
            <div className="field"><label>Origin Lat</label><input type="number" step="any" required value={form.originLat} onChange={(e) => setForm({ ...form, originLat: e.target.value })} /></div>
            <div className="field"><label>Origin Lng</label><input type="number" step="any" required value={form.originLng} onChange={(e) => setForm({ ...form, originLng: e.target.value })} /></div>
            <div className="field"><label>Dest Lat</label><input type="number" step="any" required value={form.destLat} onChange={(e) => setForm({ ...form, destLat: e.target.value })} /></div>
            <div className="field"><label>Dest Lng</label><input type="number" step="any" required value={form.destLng} onChange={(e) => setForm({ ...form, destLng: e.target.value })} /></div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setShowCreate(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">{configured ? 'Generate & Save Route' : 'Save Route'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
