import { useEffect, useMemo, useState } from 'react';
import { Car, Plus, Eye, RefreshCw, Trash2, Search, CheckCircle2, Users } from 'lucide-react';
import { api, formatDate } from '../services/api';
import Modal from '../components/Modal';
import { KpiCard } from '../components/KpiCard';

export default function VehicleAllotmentPage() {
  const [data, setData] = useState({ instructors: [], vehicles: [], history: [], summary: {} });
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showAllocate, setShowAllocate] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [releasing, setReleasing] = useState(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({
    instructorId: '',
    vehicleId: '',
    assignedAt: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  async function load() {
    const res = await api.get('/vehicle-allotments');
    setData(res.data || { instructors: [], vehicles: [], history: [], summary: {} });
  }

  useEffect(() => {
    load().catch((e) => setErr(e.message));
  }, []);

  const filteredInstructors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data.instructors || []).filter((ins) => {
      const v = ins.assignedVehicle;
      const status = !v ? 'Not Assigned' : v.status === 'AVAILABLE' ? 'Assigned' : 'Vehicle Unavailable';
      if (typeFilter !== 'ALL' && v?.type !== typeFilter) return false;
      if (statusFilter !== 'ALL' && status !== statusFilter) return false;
      if (!q) return true;
      return (
        ins.user?.name?.toLowerCase().includes(q) ||
        ins.employeeCode?.toLowerCase().includes(q) ||
        v?.registrationNo?.toLowerCase().includes(q)
      );
    });
  }, [data.instructors, search, typeFilter, statusFilter]);

  async function handleAllocate(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await api.post('/vehicle-allotments', form);
      setMsg('Vehicle allocated to instructor.');
      setShowAllocate(false);
      setForm({ instructorId: '', vehicleId: '', assignedAt: new Date().toISOString().slice(0, 10), notes: '' });
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  async function handleRelease() {
    if (!releasing) return;
    setErr('');
    setMsg('');
    try {
      await api.delete(`/vehicle-allotments/${releasing.id}`);
      setMsg(`Released vehicle assignment for ${releasing.user?.name}.`);
      setReleasing(null);
      load();
    } catch (e) {
      setErr(e.message);
    }
  }

  const assignedVehicleIds = new Set(
    (data.instructors || []).map((i) => i.assignedVehicleId).filter(Boolean)
  );
  const eligibleVehicles = (data.vehicles || []).filter(
    (v) => v.status === 'AVAILABLE' && (!assignedVehicleIds.has(v.id) || v.id === form.vehicleId)
  );

  return (
    <div>
      <div className="control-bar">
        <div>
          <h1 className="page-title">Vehicle Allotment</h1>
          <p style={{ fontSize: 12.5, color: '#6b7280', marginTop: 2 }}>
            Manage vehicle assignments across driving instructors
          </p>
        </div>
        <div className="control-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowAllocate(true)}
          >
            <Plus size={15} /> Allocate Vehicle
          </button>
        </div>
      </div>

      {err && <div className="alert alert-error">{err}</div>}
      {msg && <div className="alert alert-success">{msg}</div>}

      <div className="payroll-kpi-grid" style={{ marginBottom: 14 }}>
        <KpiCard
          label="Total Vehicles"
          value={data.summary?.totalVehicles ?? 0}
          sub="Active fleet"
          variant="icon"
          icon={<Car size={18} />}
        />
        <KpiCard
          label="Assigned Vehicles"
          value={data.summary?.assignedVehicles ?? 0}
          sub="Allocated to trainers"
          variant="icon"
          icon={<CheckCircle2 size={18} />}
        />
        <KpiCard
          label="Available Vehicles"
          value={data.summary?.availableVehicles ?? 0}
          sub="Ready to assign"
          variant="icon"
          icon={<Car size={18} />}
        />
        <KpiCard
          label="Unassigned Instructors"
          value={data.summary?.unassignedInstructors ?? 0}
          sub="Awaiting vehicle"
          variant="icon"
          icon={<Users size={18} />}
        />
      </div>

      <div className="card" style={{ padding: 12, marginBottom: 14, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="search-box" style={{ flex: '1 1 240px' }}>
          <Search size={14} color="#9ca3af" />
          <input
            placeholder="Search instructor or registration..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          style={{ padding: '7px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, background: '#fff' }}
        >
          <option value="ALL">All Types</option>
          <option value="CAR">CAR</option>
          <option value="SCOOTER">SCOOTER</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{ padding: '7px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, background: '#fff' }}
        >
          <option value="ALL">All Statuses</option>
          <option value="Assigned">Assigned</option>
          <option value="Not Assigned">Not Assigned</option>
          <option value="Vehicle Unavailable">Vehicle Unavailable</option>
        </select>
      </div>

      <div className="card">
        <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Instructor</th>
              <th>Employee ID</th>
              <th>Assigned Vehicle</th>
              <th>Registration Number</th>
              <th>Vehicle Type</th>
              <th>Assignment Date</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredInstructors.map((ins) => {
              const v = ins.assignedVehicle;
              const activeAssign = ins.vehicleAssignments?.find((a) => a.status === 'ACTIVE');
              const status = !v ? 'Not Assigned' : v.status === 'AVAILABLE' ? 'Assigned' : 'Vehicle Unavailable';
              return (
                <tr key={ins.id}>
                  <td style={{ fontWeight: 600 }}>{ins.user?.name}</td>
                  <td><span className="badge badge-gray">{ins.employeeCode}</span></td>
                  <td>{v ? v.name : '—'}</td>
                  <td>{v ? v.registrationNo : '—'}</td>
                  <td>{v ? v.type : '—'}</td>
                  <td>{activeAssign ? formatDate(activeAssign.assignedAt) : '—'}</td>
                  <td>
                    <span className={`badge ${status === 'Assigned' ? 'badge-green' : status === 'Not Assigned' ? 'badge-gray' : 'badge-red'}`}>
                      {status}
                    </span>
                  </td>
                  <td style={{ display: 'flex', gap: 6 }}>
                    <button className="btn btn-sm" onClick={() => setViewing(ins)}>
                      <Eye size={13} /> View
                    </button>
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        setForm({
                          instructorId: ins.id,
                          vehicleId: v?.id || '',
                          assignedAt: new Date().toISOString().slice(0, 10),
                          notes: '',
                        });
                        setShowAllocate(true);
                      }}
                    >
                      <RefreshCw size={13} /> {v ? 'Change' : 'Assign'}
                    </button>
                    {v && (
                      <button
                        className="btn btn-sm"
                        style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                        onClick={() => setReleasing(ins)}
                      >
                        <Trash2 size={13} /> Remove
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      </div>

      {/* Allocate / Change Vehicle Modal */}
      <Modal open={showAllocate} title="Allocate Vehicle to Instructor" onClose={() => setShowAllocate(false)}>
        <form onSubmit={handleAllocate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field">
            <label>Instructor</label>
            <select
              required
              value={form.instructorId}
              onChange={(e) => setForm({ ...form, instructorId: e.target.value })}
            >
              <option value="">Select instructor...</option>
              {(data.instructors || []).map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.user?.name} ({ins.employeeCode})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Available Vehicle</label>
            <select
              required
              value={form.vehicleId}
              onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
            >
              <option value="">Select vehicle...</option>
              {eligibleVehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.registrationNo} — {v.name} ({v.type})
                </option>
              ))}
            </select>
          </div>
          <div className="form-grid">
            <div className="field">
              <label>Assignment Date</label>
              <input
                type="date"
                value={form.assignedAt}
                onChange={(e) => setForm({ ...form, assignedAt: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Notes</label>
              <input
                placeholder="Optional notes"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setShowAllocate(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              Save Allotment
            </button>
          </div>
        </form>
      </Modal>

      {/* View Assignment & History Modal */}
      <Modal open={Boolean(viewing)} title={`Assignment Details — ${viewing?.user?.name || ''}`} onClose={() => setViewing(null)}>
        {viewing && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
            <div><strong>Employee ID:</strong> {viewing.employeeCode}</div>
            <div><strong>Current Vehicle:</strong> {viewing.assignedVehicle ? `${viewing.assignedVehicle.registrationNo} (${viewing.assignedVehicle.name})` : 'None'}</div>
            <div style={{ fontWeight: 700, marginTop: 6 }}>Assignment History</div>
            {(viewing.vehicleAssignments || []).length === 0 ? (
              <div style={{ color: '#6b7280' }}>No historical assignments.</div>
            ) : (
              viewing.vehicleAssignments.map((a) => (
                <div key={a.id} style={{ padding: '6px 10px', borderRadius: 6, background: '#F3EDF2', fontSize: 12 }}>
                  <strong>{a.vehicle?.registrationNo}</strong> ({a.status}) · {formatDate(a.assignedAt)}
                  {a.releasedAt ? ` → ${formatDate(a.releasedAt)}` : ''}
                </div>
              ))
            )}
          </div>
        )}
      </Modal>

      {/* Release Confirmation Modal */}
      <Modal open={Boolean(releasing)} title="Remove Vehicle Assignment" onClose={() => setReleasing(null)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 13, margin: 0 }}>
            Release <strong>{releasing?.assignedVehicle?.registrationNo}</strong> from <strong>{releasing?.user?.name}</strong>? Historical records will be preserved.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button className="btn" onClick={() => setReleasing(null)}>Cancel</button>
            <button className="btn btn-primary" style={{ background: '#dc2626', borderColor: '#dc2626' }} onClick={handleRelease}>
              Remove Assignment
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
