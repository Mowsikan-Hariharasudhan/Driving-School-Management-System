import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle, Fuel, Receipt } from 'lucide-react';
import { api, formatDate, formatINR } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

export default function FleetPage() {
  const [vehicles, setVehicles] = useState([]);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [breakdownModal, setBreakdownModal] = useState(null);
  const [breakdownDesc, setBreakdownDesc] = useState('');
  const [affected, setAffected] = useState([]);
  const [fineModal, setFineModal] = useState(null);
  const [fineForm, setFineForm] = useState({ challanNo: '', reason: '', amount: 1000, occurredAt: new Date().toISOString().slice(0, 16) });

  async function load() {
    const res = await api.get('/fleet');
    setVehicles(res.data);
  }

  useEffect(() => { load().catch((e) => setErr(e.message)); }, []);

  async function handleBreakdown(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      const res = await api.post(`/fleet/${breakdownModal.id}/breakdown`, { description: breakdownDesc });
      setAffected(res.data.affectedLessons || []);
      setMsg(`Breakdown logged for ${breakdownModal.vehicleCode}! ${res.data.affectedLessons.length} upcoming lesson(s) flagged & learners notified.`);
      setBreakdownModal(null);
      setBreakdownDesc('');
      load();
    } catch (e2) { setErr(e2.message); }
  }

  async function handleRestore(v) {
    try {
      await api.post(`/fleet/${v.id}/restore`, {});
      setMsg(`${v.vehicleCode} restored to AVAILABLE.`);
      load();
    } catch (e2) { setErr(e2.message); }
  }

  async function handleLogFine(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      const res = await api.post(`/fleet/${fineModal.id}/fines`, fineForm);
      const tracer = res.data.fine.instructor?.user?.name || 'No overlapping lesson found';
      setMsg(`Fine logged! Traced responsible instructor: ${tracer}`);
      setFineModal(null);
      load();
    } catch (e2) { setErr(e2.message); }
  }

  async function handleQuickFuel(v) {
    try {
      await api.post(`/fleet/${v.id}/fuel`, { litres: 10, amount: 1060 });
      setMsg(`Logged 10L fuel (₹1,060) for ${v.vehicleCode}.`);
      load();
    } catch (e2) { setErr(e2.message); }
  }

  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row"><h1 className="page-title">Fleet, Maintenance & Breakdowns</h1></div>
      </div>

      {err && <div className="alert alert-error">{err}</div>}
      {msg && <div className="alert alert-success">{msg}</div>}

      {affected.length > 0 && (
        <div className="card" style={{ marginBottom: 14, borderColor: '#f7c7c7', background: '#fff8f8' }}>
          <h3 className="card-title" style={{ color: '#b42318', marginBottom: 8 }}>Affected Lessons Requiring Replacement Vehicle</h3>
          {affected.map((ls) => (
            <div className="summary-row" key={ls.id}>
              <span><strong>{ls.lessonCode}</strong> · {ls.learner.user.name} · Instructor: {ls.instructor.user.name}</span>
              <span className="badge badge-red">Learner Notified</span>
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
                    <div style={{ fontSize: 11.5, color: '#7c8594' }}>{v.registrationNo}{v.isDualControl ? ' · Dual-Control' : ''}</div>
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
                  <td><strong>{formatINR(v.runningCost)}</strong></td>
                  <td>{v._count.breakdowns}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {v.status === 'AVAILABLE' ? (
                        <button className="btn btn-danger btn-sm" onClick={() => setBreakdownModal(v)} title="Report Breakdown">
                          <AlertTriangle size={13} />
                        </button>
                      ) : (
                        <button className="btn btn-success btn-sm" onClick={() => handleRestore(v)} title="Restore Available">
                          <CheckCircle size={13} />
                        </button>
                      )}
                      <button className="btn btn-sm" onClick={() => handleQuickFuel(v)} title="Log Fuel"><Fuel size={13} /></button>
                      <button className="btn btn-sm" onClick={() => setFineModal(v)} title="Log Traffic Fine"><Receipt size={13} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Traffic Fines & Instructor Accountability Table */}
      {(() => {
        const allFines = vehicles.flatMap((v) =>
          (v.trafficFines || []).map((f) => ({ ...f, vehicleCode: v.vehicleCode, vehicleName: v.name }))
        );
        return (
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
                        <td>{formatDate(f.occurredAt)}</td>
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
        );
      })()}

      <Modal open={Boolean(breakdownModal)} title={`Report Breakdown — ${breakdownModal?.vehicleCode}`} onClose={() => setBreakdownModal(null)}>
        <form onSubmit={handleBreakdown} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field">
            <label>Issue Description</label>
            <textarea rows={3} required placeholder="e.g., Car 7 won't start — battery dead" value={breakdownDesc} onChange={(e) => setBreakdownDesc(e.target.value)} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setBreakdownModal(null)}>Cancel</button>
            <button type="submit" className="btn btn-danger">Mark Breakdown & Flag Lessons</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(fineModal)} title={`Log Traffic Fine — ${fineModal?.vehicleCode}`} onClose={() => setFineModal(null)}>
        <form onSubmit={handleLogFine} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 12, color: '#4b5563' }}>Automatically traces the instructor who had a lesson at the fine's timestamp.</p>
          <div className="form-grid">
            <div className="field"><label>Challan No</label><input required value={fineForm.challanNo} onChange={(e) => setFineForm({ ...fineForm, challanNo: e.target.value })} /></div>
            <div className="field"><label>Amount (₹)</label><input type="number" required value={fineForm.amount} onChange={(e) => setFineForm({ ...fineForm, amount: e.target.value })} /></div>
            <div className="field"><label>Reason</label><input required value={fineForm.reason} onChange={(e) => setFineForm({ ...fineForm, reason: e.target.value })} /></div>
            <div className="field"><label>Date & Time</label><input type="datetime-local" required value={fineForm.occurredAt} onChange={(e) => setFineForm({ ...fineForm, occurredAt: e.target.value })} /></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setFineModal(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Fine & Trace Instructor</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
