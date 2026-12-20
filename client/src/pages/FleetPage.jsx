import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle,
  Fuel,
  Receipt,
  Wrench,
  Eye,
  ShieldAlert,
} from 'lucide-react';
import { api, formatDate, formatDateTime, formatINR } from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import { TableSkeleton } from '../components/SkeletonLoader';

const emptyFine = () => ({
  challanNo: '',
  reason: '',
  amount: '',
  occurredAt: new Date().toISOString().slice(0, 16),
});

export default function FleetPage() {
  const { user } = useAuth();
  const isStaff = user?.role === 'ADMIN' || user?.subRole === 'STAFF';
  const [vehicles, setVehicles] = useState([]);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);

  // Modals
  const [detailVehicle, setDetailVehicle] = useState(null);
  const [fuelModal, setFuelModal] = useState(null);
  const [fuelForm, setFuelForm] = useState({ litres: '', amount: '', odometer: '' });

  const [maintModal, setMaintModal] = useState(null);
  const [maintForm, setMaintForm] = useState({ description: '', cost: '' });

  const [breakdownModal, setBreakdownModal] = useState(null);
  const [breakdownDesc, setBreakdownDesc] = useState('');
  const [affected, setAffected] = useState([]);
  const [replacementMap, setReplacementMap] = useState({});

  const [fineModal, setFineModal] = useState(null);
  const [fineForm, setFineForm] = useState(emptyFine());

  async function load() {
    const res = await api.get('/fleet');
    setVehicles(res.data);
  }

  useEffect(() => {
    load().catch((e) => setErr(e.message)).finally(() => setLoading(false));
  }, []);

  async function handleFuelSubmit(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await api.post(`/fleet/${fuelModal.id}/fuel`, {
        litres: Number(fuelForm.litres),
        amount: Number(fuelForm.amount),
        ...(fuelForm.odometer ? { odometer: Number(fuelForm.odometer) } : {}),
      });
      setMsg(`Logged ${fuelForm.litres} L fuel (${formatINR(fuelForm.amount)}) for ${fuelModal.vehicleCode}.`);
      setFuelModal(null);
      setFuelForm({ litres: '', amount: '', odometer: '' });
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  async function handleMaintSubmit(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await api.post(`/fleet/${maintModal.id}/maintenance`, {
        description: maintForm.description,
        cost: Number(maintForm.cost || 0),
      });
      setMsg(`${maintModal.vehicleCode} marked under MAINTENANCE and service log saved.`);
      setMaintModal(null);
      setMaintForm({ description: '', cost: '' });
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  async function handleBreakdown(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const res = await api.post(`/fleet/${breakdownModal.id}/breakdown`, { description: breakdownDesc });
      setAffected(res.data.affectedLessons || []);
      setMsg(
        `Breakdown logged for ${breakdownModal.vehicleCode}! ${res.data.affectedLessons.length} upcoming lesson(s) flagged & learners notified.`
      );
      setBreakdownModal(null);
      setBreakdownDesc('');
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  async function handleReassign(lessonId) {
    const replacementVehicleId = replacementMap[lessonId];
    if (!replacementVehicleId) {
      setErr('Please choose a replacement available vehicle first.');
      return;
    }
    setErr('');
    setMsg('');
    try {
      const res = await api.post(`/fleet/reassign-lesson/${lessonId}`, { replacementVehicleId });
      setMsg(`Lesson ${res.data.lessonCode} moved to ${res.data.vehicle.vehicleCode} (${res.data.vehicle.name}). Learner notified!`);
      setAffected((prev) => prev.filter((l) => l.id !== lessonId));
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  async function handleRestore(v) {
    setErr('');
    setMsg('');
    try {
      await api.post(`/fleet/${v.id}/restore`, {});
      setMsg(`${v.vehicleCode} restored to AVAILABLE.`);
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  async function handleLogFine(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const res = await api.post(`/fleet/${fineModal.id}/fines`, {
        ...fineForm,
        amount: Number(fineForm.amount),
      });
      const tracer = res.data.fine.instructor?.user?.name || 'No overlapping lesson found';
      setMsg(`Fine logged for ${fineModal.vehicleCode}! Traced instructor: ${tracer}`);
      setFineModal(null);
      setFineForm(emptyFine());
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  const expiringSoon = vehicles.filter((v) => v.daysToInsurance <= 14 || v.daysToService <= 7);
  const availableVehicles = vehicles.filter((v) => v.status === 'AVAILABLE');
  const allFines = vehicles.flatMap((v) =>
    (v.trafficFines || []).map((f) => ({ ...f, vehicleCode: v.vehicleCode, vehicleName: v.name }))
  );

  if (loading && !err) return <TableSkeleton rows={6} cols={7} titleWidth={210} />;

  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row">
          <h1 className="page-title">Fleet, Maintenance &amp; Breakdowns</h1>
        </div>
        <div className="control-actions">
          <span className="badge badge-green">{availableVehicles.length}/{vehicles.length} Available</span>
        </div>
      </div>

      {err && <div className="alert alert-error">{err}</div>}
      {msg && <div className="alert alert-success">{msg}</div>}

      {/* Expiry & Service Alert Strip */}
      {expiringSoon.length > 0 && (
        <div className="card" style={{ marginBottom: 14, borderColor: '#fde68a', background: '#fffbeb', padding: '10px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 600, color: '#92400e', marginBottom: 4 }}>
            <ShieldAlert size={15} /> Upcoming Alerts ({expiringSoon.length})
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 12 }}>
            {expiringSoon.map((v) => (
              <span key={v.id} className={v.daysToInsurance <= 14 ? 'badge badge-red' : 'badge badge-amber'}>
                {v.vehicleCode}:{' '}
                {v.daysToInsurance <= 14 ? `Insurance expires in ${v.daysToInsurance}d` : `Service due ${formatDate(v.nextServiceDate)}`}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Affected Lessons Breakdown Reassignment Panel */}
      {affected.length > 0 && (
        <div className="card" style={{ marginBottom: 14, borderColor: '#f7c7c7', background: '#fff8f8' }}>
          <h3 className="card-title" style={{ color: '#b42318', marginBottom: 8 }}>
            Affected Lessons — Reassign Replacement Vehicle
          </h3>
          {affected.map((ls) => (
            <div className="summary-row" key={ls.id} style={{ gap: 10, flexWrap: 'wrap' }}>
              <span>
                <strong>{ls.lessonCode}</strong> · {ls.learner.user.name} · {formatDateTime(ls.startTime)} · Instructor: {ls.instructor.user.name}
              </span>
              {isStaff && (
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <select
                    value={replacementMap[ls.id] || ''}
                    onChange={(e) => setReplacementMap((m) => ({ ...m, [ls.id]: e.target.value }))}
                    style={{ padding: '4px 8px', border: '1px solid #e5e7eb', borderRadius: 6, fontSize: 12 }}
                  >
                    <option value="">Select replacement...</option>
                    {availableVehicles.map((av) => (
                      <option key={av.id} value={av.id}>{av.vehicleCode} · {av.name}</option>
                    ))}
                  </select>
                  <button className="btn btn-primary btn-sm" onClick={() => handleReassign(ls.id)}>
                    Reassign
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Vehicle</th>
                <th>Type</th>
                <th>Status</th>
                <th>Insurance Expiry</th>
                <th>Next Service</th>
                <th>Running Cost</th>
                <th>Breakdowns</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {vehicles.map((v) => (
                <tr key={v.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{v.vehicleCode} · {v.name}</div>
                    <div style={{ fontSize: 11.5, color: '#7c8594' }}>
                      {v.registrationNo}{v.isDualControl ? ' · Dual-Control' : ''} · {v.odometerKm.toLocaleString('en-IN')} km
                    </div>
                  </td>
                  <td>{v.type}</td>
                  <td><StatusBadge status={v.status} /></td>
                  <td>
                    <span className={v.daysToInsurance <= 14 ? 'badge badge-red' : 'badge badge-gray'}>
                      {formatDate(v.insuranceExpiry)} ({v.daysToInsurance}d)
                    </span>
                  </td>
                  <td>
                    <span className={v.daysToService <= 7 ? 'badge badge-amber' : 'badge badge-gray'}>
                      {formatDate(v.nextServiceDate)}
                    </span>
                  </td>
                  <td>
                    <strong>{formatINR(v.runningCost)}</strong>
                    <div style={{ fontSize: 10.5, color: '#7c8594' }}>
                      Fuel {formatINR(v.fuelCost)} · Svc {formatINR(v.serviceCost)}
                    </div>
                  </td>
                  <td>{v._count.breakdowns}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      <button className="btn btn-sm" onClick={() => setDetailVehicle(v)} title="View Vehicle Logs">
                        <Eye size={13} />
                      </button>
                      <button
                        className="btn btn-sm"
                        onClick={() => {
                          setFuelModal(v);
                          setFuelForm({ litres: '', amount: '', odometer: String(v.odometerKm || '') });
                        }}
                        title="Log Fuel Expense"
                      >
                        <Fuel size={13} />
                      </button>
                      {isStaff && (
                        <>
                          <button
                            className="btn btn-sm"
                            onClick={() => {
                              setMaintModal(v);
                              setMaintForm({ description: '', cost: '' });
                            }}
                            title="Log Maintenance / Service"
                          >
                            <Wrench size={13} />
                          </button>
                          <button
                            className="btn btn-sm"
                            onClick={() => {
                              setFineModal(v);
                              setFineForm(emptyFine());
                            }}
                            title="Log Traffic Fine"
                          >
                            <Receipt size={13} />
                          </button>
                        </>
                      )}
                      {v.status === 'AVAILABLE' ? (
                        <button className="btn btn-danger btn-sm" onClick={() => setBreakdownModal(v)} title="Report Breakdown">
                          <AlertTriangle size={13} />
                        </button>
                      ) : isStaff ? (
                        <button className="btn btn-success btn-sm" onClick={() => handleRestore(v)} title="Restore Available">
                          <CheckCircle size={13} />
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Traffic Fines & Instructor Accountability Table */}
      <div className="card" style={{ marginTop: 14 }}>
        <div className="card-header">
          <h2 className="card-title">Traffic Fines &amp; Responsible Instructor Trace</h2>
          <span className="badge badge-gray">{allFines.length} record(s)</span>
        </div>
        {allFines.length === 0 ? (
          <div style={{ color: '#7c8594', fontSize: 12.5 }}>No traffic fines recorded.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Challan No</th>
                  <th>Vehicle</th>
                  <th>Reason</th>
                  <th>Occurred</th>
                  <th>Traced Instructor</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {allFines.map((f) => (
                  <tr key={f.id}>
                    <td><span className="ref-link">{f.challanNo}</span></td>
                    <td>{f.vehicleCode} · {f.vehicleName}</td>
                    <td>{f.reason}</td>
                    <td>{formatDateTime(f.occurredAt)}</td>
                    <td>
                      {f.instructor?.user?.name ? (
                        <strong>{f.instructor.user.name}</strong>
                      ) : (
                        <span style={{ color: '#7c8594' }}>Unmatched</span>
                      )}
                    </td>
                    <td><strong>{formatINR(f.amount)}</strong></td>
                    <td><StatusBadge status={f.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Vehicle Details & Logs Modal */}
      <Modal open={Boolean(detailVehicle)} title={`Vehicle Logs — ${detailVehicle?.vehicleCode} · ${detailVehicle?.name}`} onClose={() => setDetailVehicle(null)}>
        {detailVehicle && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 12.5, color: '#4b5563' }}>
              <strong>Reg:</strong> {detailVehicle.registrationNo} · <strong>Odometer:</strong> {detailVehicle.odometerKm.toLocaleString('en-IN')} km ·{' '}
              <strong>PUC Expiry:</strong> {formatDate(detailVehicle.pucExpiry)}
            </div>

            <div>
              <h4 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Fuel Logs ({detailVehicle.fuelLogs?.length || 0})</h4>
              {detailVehicle.fuelLogs?.length ? detailVehicle.fuelLogs.map((f) => (
                <div className="summary-row" key={f.id}>
                  <span>{formatDate(f.filledAt)} · {Number(f.litres)} L {f.odometer ? `(${f.odometer} km)` : ''}</span>
                  <strong>{formatINR(f.amount)}</strong>
                </div>
              )) : <div style={{ fontSize: 12, color: '#7c8594' }}>No fuel entries yet.</div>}
            </div>

            <div>
              <h4 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Service &amp; Maintenance Logs ({detailVehicle.serviceLogs?.length || 0})</h4>
              {detailVehicle.serviceLogs?.length ? detailVehicle.serviceLogs.map((s) => (
                <div className="summary-row" key={s.id}>
                  <span>{formatDate(s.servicedAt)} · {s.description}</span>
                  <strong>{formatINR(s.cost)}</strong>
                </div>
              )) : <div style={{ fontSize: 12, color: '#7c8594' }}>No service records yet.</div>}
            </div>

            <div>
              <h4 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Breakdown History ({detailVehicle.breakdowns?.length || 0})</h4>
              {detailVehicle.breakdowns?.length ? detailVehicle.breakdowns.map((b) => (
                <div className="summary-row" key={b.id}>
                  <span>{formatDate(b.reportedAt)} · {b.description}</span>
                  <StatusBadge status={b.isResolved ? 'COMPLETED' : 'BREAKDOWN'} />
                </div>
              )) : <div style={{ fontSize: 12, color: '#7c8594' }}>No breakdowns recorded.</div>}
            </div>
          </div>
        )}
      </Modal>

      {/* Log Fuel Expense Modal (NO hardcoded defaults!) */}
      <Modal open={Boolean(fuelModal)} title={`Log Fuel Expense — ${fuelModal?.vehicleCode}`} onClose={() => setFuelModal(null)}>
        <form onSubmit={handleFuelSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            <div className="field">
              <label>Fuel Quantity (Litres)</label>
              <input type="number" step="0.01" min="0.1" required placeholder="e.g., 15.5" value={fuelForm.litres} onChange={(e) => setFuelForm({ ...fuelForm, litres: e.target.value })} />
            </div>
            <div className="field">
              <label>Total Amount (₹)</label>
              <input type="number" step="0.01" min="1" required placeholder="e.g., 1640" value={fuelForm.amount} onChange={(e) => setFuelForm({ ...fuelForm, amount: e.target.value })} />
            </div>
            <div className="field">
              <label>Current Odometer (km)</label>
              <input type="number" min="0" placeholder="Optional" value={fuelForm.odometer} onChange={(e) => setFuelForm({ ...fuelForm, odometer: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setFuelModal(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Fuel Log</button>
          </div>
        </form>
      </Modal>

      {/* Log Maintenance / Service Modal */}
      <Modal open={Boolean(maintModal)} title={`Log Service / Maintenance — ${maintModal?.vehicleCode}`} onClose={() => setMaintModal(null)}>
        <form onSubmit={handleMaintSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 12, color: '#4b5563' }}>
            Marks this vehicle as <strong>MAINTENANCE</strong> so it cannot be booked for lessons until restored.
          </p>
          <div className="field">
            <label>Service Description</label>
            <textarea rows={2} required placeholder="e.g., Brake pad replacement & oil change" value={maintForm.description} onChange={(e) => setMaintForm({ ...maintForm, description: e.target.value })} />
          </div>
          <div className="field">
            <label>Estimated / Actual Cost (₹)</label>
            <input type="number" step="0.01" min="0" required placeholder="e.g., 3200" value={maintForm.cost} onChange={(e) => setMaintForm({ ...maintForm, cost: e.target.value })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setMaintModal(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Mark Maintenance &amp; Save</button>
          </div>
        </form>
      </Modal>

      {/* Report Breakdown Modal */}
      <Modal open={Boolean(breakdownModal)} title={`Report Breakdown — ${breakdownModal?.vehicleCode}`} onClose={() => setBreakdownModal(null)}>
        <form onSubmit={handleBreakdown} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field">
            <label>Issue Description</label>
            <textarea rows={3} required placeholder="e.g., Car 7 won't start — battery dead" value={breakdownDesc} onChange={(e) => setBreakdownDesc(e.target.value)} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setBreakdownModal(null)}>Cancel</button>
            <button type="submit" className="btn btn-danger">Mark Breakdown &amp; Flag Lessons</button>
          </div>
        </form>
      </Modal>

      {/* Log Traffic Fine Modal */}
      <Modal open={Boolean(fineModal)} title={`Log Traffic Fine — ${fineModal?.vehicleCode}`} onClose={() => setFineModal(null)}>
        <form onSubmit={handleLogFine} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 12, color: '#4b5563' }}>Automatically traces the instructor who had a lesson at the fine's timestamp.</p>
          <div className="form-grid">
            <div className="field"><label>Challan No</label><input required placeholder="e.g., MH12CH202600999" value={fineForm.challanNo} onChange={(e) => setFineForm({ ...fineForm, challanNo: e.target.value })} /></div>
            <div className="field"><label>Amount (₹)</label><input type="number" min="1" required placeholder="e.g., 1000" value={fineForm.amount} onChange={(e) => setFineForm({ ...fineForm, amount: e.target.value })} /></div>
            <div className="field"><label>Reason</label><input required placeholder="e.g., Signal jump / Overspeeding" value={fineForm.reason} onChange={(e) => setFineForm({ ...fineForm, reason: e.target.value })} /></div>
            <div className="field"><label>Date &amp; Time</label><input type="datetime-local" required value={fineForm.occurredAt} onChange={(e) => setFineForm({ ...fineForm, occurredAt: e.target.value })} /></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setFineModal(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Fine &amp; Trace Instructor</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
