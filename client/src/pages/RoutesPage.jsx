import { useEffect, useState } from 'react';
import { Map, Plus, Search, Eye, Trash2, ArrowUp, ArrowDown, X } from 'lucide-react';
import { api } from '../services/api';
import Modal from '../components/Modal';
import RouteMapPreview from '../components/RouteMapPreview';
import OlaMapView from '../components/OlaMapView';

export default function RoutesPage() {
  const [routes, setRoutes] = useState([]);
  const [instructors, setInstructors] = useState([]);
  const [learners, setLearners] = useState([]);
  const [allocatingRoute, setAllocatingRoute] = useState(null);
  const [allocForm, setAllocForm] = useState({
    instructorId: '',
    learnerId: '',
    date: new Date().toISOString().slice(0, 10),
    time: '09:00',
    type: 'REGULAR',
    instructions: '',
  });
  const [configured, setConfigured] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [deletingRoute, setDeletingRoute] = useState(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const [originQuery, setOriginQuery] = useState('');
  const [destQuery, setDestQuery] = useState('');
  const [stopQuery, setStopQuery] = useState('');
  const [activeSearchTarget, setActiveSearchTarget] = useState(null); // 'origin' | 'dest' | 'stop'
  const [suggestions, setSuggestions] = useState([]);
  const [generating, setGenerating] = useState(false);

  const [form, setForm] = useState({
    name: '',
    description: '',
    originName: '',
    originLat: null,
    originLng: null,
    destName: '',
    destLat: null,
    destLng: null,
    waypoints: [],
    geometry: null,
    estimatedDistanceM: 0,
    estimatedDurationS: 0,
  });

  async function load() {
    const [st, rt, ins, lrn] = await Promise.all([
      api.get('/routes/status'),
      api.get('/routes'),
      api.get('/instructors').catch(() => ({ data: [] })),
      api.get('/learners').catch(() => ({ data: [] })),
    ]);
    setConfigured(Boolean(st.data?.configured));
    setRoutes(rt.data || []);
    setInstructors(ins.data || []);
    setLearners(lrn.data || []);
  }

  useEffect(() => {
    load().catch((e) => setErr(e.message));
  }, []);

  // Instant debounced autocomplete for Origin
  useEffect(() => {
    if (!showCreate) return;
    const q = originQuery.trim();
    if (q.length < 3 || q === form.originName) return;
    const t = setTimeout(() => searchPlaces('origin', q), 300);
    return () => clearTimeout(t);
  }, [originQuery, showCreate]);

  // Instant debounced autocomplete for Intermediate Stop
  useEffect(() => {
    if (!showCreate) return;
    const q = stopQuery.trim();
    if (q.length < 3) return;
    const t = setTimeout(() => searchPlaces('stop', q), 300);
    return () => clearTimeout(t);
  }, [stopQuery, showCreate]);

  // Instant debounced autocomplete for Destination
  useEffect(() => {
    if (!showCreate) return;
    const q = destQuery.trim();
    if (q.length < 3 || q === form.destName) return;
    const t = setTimeout(() => searchPlaces('dest', q), 300);
    return () => clearTimeout(t);
  }, [destQuery, showCreate]);

  // Automatic road route generation when Origin, Destination, or Stops change
  useEffect(() => {
    if (!showCreate || !configured || !form.originLat || !form.destLat) return;
    const t = setTimeout(() => {
      handleGenerateRoute(form);
    }, 250);
    return () => clearTimeout(t);
  }, [showCreate, configured, form.originLat, form.originLng, form.destLat, form.destLng, form.waypoints]);

  async function searchPlaces(target, query) {
    if (!query.trim()) return;
    setErr('');
    setActiveSearchTarget(target);
    try {
      const res = await api.get(`/routes/places/autocomplete?input=${encodeURIComponent(query.trim())}`);
      setSuggestions(res.data || []);
    } catch (e) {
      setErr(e.message);
    }
  }

  async function pickPlace(place) {
    setErr('');
    try {
      const res = await api.get(`/routes/places/details?place_id=${encodeURIComponent(place.place_id)}`);
      const d = res.data;
      if (activeSearchTarget === 'origin') {
        setForm((f) => ({
          ...f,
          originName: d.place_name,
          originLat: d.latitude,
          originLng: d.longitude,
          geometry: null,
        }));
        setOriginQuery(d.place_name);
      } else if (activeSearchTarget === 'dest') {
        setForm((f) => ({
          ...f,
          destName: d.place_name,
          destLat: d.latitude,
          destLng: d.longitude,
          geometry: null,
        }));
        setDestQuery(d.place_name);
      } else if (activeSearchTarget === 'stop') {
        setForm((f) => ({
          ...f,
          waypoints: [
            ...f.waypoints,
            { name: d.place_name, lat: d.latitude, lng: d.longitude },
          ],
          geometry: null,
        }));
        setStopQuery('');
      }
      setSuggestions([]);
      setActiveSearchTarget(null);
    } catch (e) {
      setErr(e.message);
    }
  }

  function removeStop(idx) {
    setForm((f) => ({
      ...f,
      waypoints: f.waypoints.filter((_, i) => i !== idx),
      geometry: null,
    }));
  }

  function moveStop(idx, dir) {
    setForm((f) => {
      const next = [...f.waypoints];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return f;
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...f, waypoints: next, geometry: null };
    });
  }

  async function handleGenerateRoute(overrideForm = null) {
    const f = overrideForm || form;
    if (!f.originLat || !f.destLat) {
      setErr('Please search and select both Origin and Destination.');
      return;
    }
    setErr('');
    setGenerating(true);
    try {
      const res = await api.post('/routes/generate', {
        origin: { lat: f.originLat, lng: f.originLng },
        destination: { lat: f.destLat, lng: f.destLng },
        waypoints: f.waypoints.map((w) => ({ lat: w.lat, lng: w.lng })),
      });
      setForm((prev) => ({
        ...prev,
        geometry: res.data.geometry,
        estimatedDistanceM: res.data.estimatedDistanceM || 0,
        estimatedDurationS: res.data.estimatedDurationS || 0,
      }));
    } catch (e) {
      setErr(e.message || 'Directions API failed. Please retry.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleAllocateRoute(e) {
    e.preventDefault();
    if (!allocatingRoute) return;
    setErr('');
    setMsg('');
    try {
      const startTime = new Date(`${allocForm.date}T${allocForm.time}:00`).toISOString();
      await api.post(`/routes/${allocatingRoute.id}/allocate`, {
        instructorId: allocForm.instructorId,
        startTime,
        type: allocForm.type,
        instructions: allocForm.instructions || null,
      });
      setMsg(`Route "${allocatingRoute.name}" allocated successfully.`);
      setAllocatingRoute(null);
      load();
    } catch (e2) {
      setErr(e2.message || 'Failed to allocate route');
    }
  }

  async function confirmDeleteRoute() {
    if (!deletingRoute) return;
    setErr('');
    setMsg('');
    try {
      await api.delete(`/routes/${deletingRoute.id}`);
      setMsg(`Deleted route "${deletingRoute.name}".`);
      setDeletingRoute(null);
      load();
    } catch (e) {
      setErr(e.message || 'Failed to delete route');
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (!form.originLat || !form.destLat) {
      return setErr('Please select Origin and Destination from Ola Maps search.');
    }
    if (configured && !form.geometry) {
      return setErr('Please generate the road route before saving.');
    }
    try {
      await api.post('/routes', form);
      setMsg('Training route saved and ready for lesson allocation.');
      setShowCreate(false);
      setOriginQuery('');
      setDestQuery('');
      setStopQuery('');
      setForm({
        name: '',
        description: '',
        originName: '',
        originLat: null,
        originLng: null,
        destName: '',
        destLat: null,
        destLng: null,
        waypoints: [],
        geometry: null,
        estimatedDistanceM: 0,
        estimatedDurationS: 0,
      });
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Training Routes &amp; Ola Maps</h1>
          <p className="page-subtitle">
            Create road-following training routes with intermediate stops and preview vehicle movement
          </p>
          {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
        <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
          <Plus size={15} /> New Route
        </button>
        {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>

      {!configured && (
        <div className="alert-error" style={{ background: '#fffbeb', borderColor: '#fde68a', color: '#92400e' }}>
          <strong>OLA_MAPS_API_KEY</strong> is not configured in <code>server/.env</code>. Add your key to enable live place search and road-following route generation.
          {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
      )}

      {err && <div className="alert-error">{err}</div>}
      {msg && <div className="alert-success">{msg}</div>}

      <div className="card">
        <table className="data-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Route Name</th>
              <th>Origin</th>
              <th>Destination</th>
              <th>Stops</th>
              <th>Distance</th>
              <th>Duration</th>
              <th>Assigned Lessons</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {routes.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: 28, color: '#6b7280' }}>
                  <Map size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  No training routes saved yet. Click <strong>+ New Route</strong> to create one.
                </td>
              </tr>
            ) : (
              routes.map((r) => (
                <tr key={r.id}>
                  <td><span className="badge badge-gray">{r.routeCode}</span></td>
                  <td style={{ fontWeight: 600 }}>{r.name}</td>
                  <td>{r.originName}</td>
                  <td>{r.destName}</td>
                  <td>{Array.isArray(r.waypoints) ? r.waypoints.length : 0}</td>
                  <td>{r.estimatedDistanceM ? `${(r.estimatedDistanceM / 1000).toFixed(1)} km` : '—'}</td>
                  <td>{r.estimatedDurationS ? `${Math.round(r.estimatedDurationS / 60)} min` : '—'}</td>
                  <td>{r._count?.lessons ?? 0}</td>
                  <td style={{ display: 'flex', gap: 6 }}>
                    <button className="btn btn-sm" onClick={() => setSelectedRoute(r)}>
                      <Eye size={13} /> View Map
                    </button>
                    <button
                      className="btn btn-sm btn-primary"
                      style={{ background: '#714B67', borderColor: '#714B67' }}
                      onClick={() => setAllocatingRoute(r)}
                    >
                      Allocate
                    </button>
                    <button
                      className="btn btn-sm"
                      style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                      onClick={() => setDeletingRoute(r)}
                    >
                      <Trash2 size={13} /> Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>

      {/* Enlarged 2-Column Create Training Route Modal */}
      {showCreate && (
        <div className="modal-backdrop" onClick={() => setShowCreate(false)}>
          <div
            className="modal-box"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '92vw',
              maxWidth: '1450px',
              height: '88vh',
              padding: 0,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              borderRadius: 12,
              background: '#fff',
            }}
          >
            {/* Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 20px',
                borderBottom: '1px solid #DED5DC',
              }}
            >
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: '#1f2937' }}>
                  Create Training Route
                </h3>
                <p style={{ fontSize: 12, color: '#6b7280', margin: '2px 0 0' }}>
                  Search locations via Ola Maps, add intermediate stops, and generate a road-following route.
                </p>
                {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setShowCreate(false)}
                style={{ border: 'none', padding: 4 }}
              >
                <X size={16} />
              </button>
              {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>

            {/* Two-column Body */}
            <form
              onSubmit={handleSave}
              style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
            >
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(320px, 38%) 1fr',
                  flex: 1,
                  minHeight: 0,
                }}
              >
                {/* LEFT PANEL: Route Configuration */}
                <div
                  style={{
                    padding: 18,
                    borderRight: '1px solid #DED5DC',
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                  }}
                >
                  <div className="field">
                    <label>Route Name</label>
                    <input
                      required
                      placeholder="e.g. Pollachi Town Practice"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                    {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
                  <div className="field">
                    <label>Description</label>
                    <input
                      placeholder="Optional notes"
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                    />
                    {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>

                  {/* Origin */}
                  <div className="field">
                    <label>Origin (Start Location)</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        placeholder="Search starting location..."
                        value={originQuery}
                        onChange={(e) => setOriginQuery(e.target.value)}
                        style={{ flex: 1 }}
                      />
                      <button type="button" className="btn btn-sm" onClick={() => searchPlaces('origin', originQuery)}>
                        <Search size={13} /> Search
                      </button>
                      {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
                    {form.originName && (
                      <div style={{ fontSize: 11, color: '#15803d', marginTop: 3 }}>
                        Selected: {form.originName}
                        {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
                    )}
                    {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>

                  {/* Intermediate Stops */}
                  <div className="field">
                    <label>Intermediate Stops ({form.waypoints.length})</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        placeholder="Search intermediate stop..."
                        value={stopQuery}
                        onChange={(e) => setStopQuery(e.target.value)}
                        style={{ flex: 1 }}
                      />
                      <button type="button" className="btn btn-sm" onClick={() => searchPlaces('stop', stopQuery)}>
                        <Plus size={13} /> Add Stop
                      </button>
                      {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
                    {form.waypoints.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
                        {form.waypoints.map((wp, idx) => (
                          <div
                            key={`${wp.name}-${idx}`}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '4px 8px',
                              background: '#F3EDF2',
                              borderRadius: 6,
                              fontSize: 12,
                            }}
                          >
                            <span><strong>Stop {idx + 1}:</strong> {wp.name}</span>
                            <div style={{ display: 'flex', gap: 4 }}>
                              <button type="button" className="btn btn-sm" onClick={() => moveStop(idx, -1)}><ArrowUp size={12} /></button>
                              <button type="button" className="btn btn-sm" onClick={() => moveStop(idx, 1)}><ArrowDown size={12} /></button>
                              <button type="button" className="btn btn-sm" onClick={() => removeStop(idx)}><Trash2 size={12} /></button>
                              {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
                            {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
                        ))}
                        {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
                    )}
                    {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>

                  {/* Destination */}
                  <div className="field">
                    <label>Destination</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        placeholder="Search destination..."
                        value={destQuery}
                        onChange={(e) => setDestQuery(e.target.value)}
                        style={{ flex: 1 }}
                      />
                      <button type="button" className="btn btn-sm" onClick={() => searchPlaces('dest', destQuery)}>
                        <Search size={13} /> Search
                      </button>
                      {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
                    {form.destName && (
                      <div style={{ fontSize: 11, color: '#b91c1c', marginTop: 3 }}>
                        Selected: {form.destName}
                        {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
                    )}
                    {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>

                  {/* Autocomplete Suggestions */}
                  {suggestions.length > 0 && (
                    <div style={{ border: '1px solid #DED5DC', borderRadius: 8, maxHeight: 150, overflowY: 'auto' }}>
                      {suggestions.map((s) => (
                        <button
                          key={s.place_id}
                          type="button"
                          onClick={() => pickPlace(s)}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '7px 10px',
                            border: 'none',
                            borderBottom: '1px solid #f3f4f6',
                            background: '#fff',
                            cursor: 'pointer',
                            fontSize: 12,
                          }}
                        >
                          <div style={{ fontWeight: 600 }}>{s.place_name}</div>
                          <div style={{ fontSize: 11, color: '#6b7280' }}>{s.formatted_address}</div>
                        </button>
                      ))}
                      {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
                  )}

                  {/* Ordered Route Sequence */}
                  {(form.originName || form.destName) && (
                    <div
                      style={{
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: '#F3EDF2',
                        border: '1px solid #DED5DC',
                        fontSize: 11,
                        color: '#5B3A52',
                        fontWeight: 600,
                      }}
                    >
                      START ({form.originName || '—'})
                      {form.waypoints.map((w, i) => ` → STOP ${i + 1} (${w.name})`).join('')}
                      {` → DESTINATION (${form.destName || '—'})`}
                      {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
                  )}
                  {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>

                {/* RIGHT PANEL: Interactive Map Preview */}
                <div
                  style={{
                    padding: 18,
                    background: '#f8fafc',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                    overflowY: 'auto',
                  }}
                >
                  <OlaMapView route={form} height={420} />

                  <div
                    style={{
                      display: 'flex',
                      gap: 16,
                      padding: '10px 14px',
                      background: '#fff',
                      border: '1px solid #DED5DC',
                      borderRadius: 8,
                      fontSize: 12,
                      color: '#374151',
                    }}
                  >
                    <span><strong>Distance:</strong> {form.estimatedDistanceM ? `${(form.estimatedDistanceM / 1000).toFixed(1)} km` : '—'}</span>
                    <span><strong>Duration:</strong> {form.estimatedDurationS ? `${Math.round(form.estimatedDurationS / 60)} min` : '—'}</span>
                    <span><strong>Stops:</strong> {form.waypoints.length}</span>
                    {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
                  {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
                {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>

              {/* Footer */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '12px 20px',
                  borderTop: '1px solid #DED5DC',
                  background: '#fff',
                }}
              >
                <span style={{ fontSize: 12, color: form.geometry ? '#15803d' : '#6b7280' }}>
                  {generating
                    ? 'Generating road-following route...'
                    : form.geometry
                    ? 'Road route generated and ready to save.'
                    : 'Generate road route before saving.'}
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn" onClick={() => setShowCreate(false)}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={generating || !form.originLat || !form.destLat}
                    onClick={() => handleGenerateRoute()}
                  >
                    {generating ? 'Generating...' : 'Generate Road Route'}
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={configured && !form.geometry}
                    style={{ background: '#714B67', borderColor: '#714B67' }}
                  >
                    Save Route
                  </button>
                  {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
                {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
            </form>
            {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
          {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
      )}

      {/* Large 85-90% View Map Popup */}
      {selectedRoute && (
        <div className="modal-backdrop" onClick={() => setSelectedRoute(null)}>
          <div
            className="modal-box"
            onClick={(e) => e.stopPropagation()}
            style={{ width: '88vw', maxWidth: '1160px', padding: 0, overflow: 'hidden', borderRadius: 12 }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 18px',
                borderBottom: '1px solid #DED5DC',
                background: '#fff',
              }}
            >
              <div>
                <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>
                  {selectedRoute.routeCode} · {selectedRoute.name}
                </h3>
                <div style={{ fontSize: 12, color: '#6b7280' }}>
                  {selectedRoute.originName} → {selectedRoute.destName}
                  {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
                {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
              <button type="button" className="btn btn-sm" onClick={() => setSelectedRoute(null)} style={{ border: 'none', padding: 4 }}>
                <X size={16} />
              </button>
              {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>

            <div style={{ padding: 16 }}>
              <OlaMapView route={selectedRoute} height={460} />
              {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
            {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
          {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
      )}
      {/* Allocate Route Modal */}
      <Modal
        open={Boolean(allocatingRoute)}
        title={`Allocate Route — ${allocatingRoute?.name || ''}`}
        onClose={() => { setErr(''); setAllocatingRoute(null); }}
      >
        <form onSubmit={handleAllocateRoute} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {err && <div className="alert-error">{err}</div>}
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={allocForm.instructorId}
              onChange={(e) => setAllocForm({ ...allocForm, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {instructors.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>

          {allocForm.instructorId && (() => {
            const ins = instructors.find((i) => i.id === allocForm.instructorId);
            const v = ins?.assignedVehicle;
            return v ? (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F3EDF2', fontSize: 12, color: '#5B3A52' }}>
                <strong>Assigned Vehicle:</strong> {v.registrationNo} ({v.name}) · {v.status}
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#fef2f2', fontSize: 12, color: '#b91c1c' }}>
                No vehicle assigned to this instructor.
              </div>
            );
          })()}

          <div className="form-grid">
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={allocForm.date}
                onChange={(e) => setAllocForm({ ...allocForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Start Time</label>
              <input
                type="time"
                required
                value={allocForm.time}
                onChange={(e) => setAllocForm({ ...allocForm, time: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setAllocatingRoute(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Confirm Allocation
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingRoute)}
        title="Delete Training Route"
        onClose={() => setDeletingRoute(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: '#374151', margin: 0 }}>
            Are you sure you want to delete <strong>{deletingRoute?.name}</strong> (
            {deletingRoute?.routeCode})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingRoute(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={confirmDeleteRoute}
            >
              Delete Route
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
