import { useEffect, useState } from 'react';
import { CalendarCheck, CheckCircle2, XCircle } from 'lucide-react';
import { api, formatDate } from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

export default function LicencePage() {
  const { user } = useAuth();
  const [records, setRecords] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [booking, setBooking] = useState(null);
  const [testForm, setTestForm] = useState({ rtoTestDate: '', rtoVehicleId: '' });
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  async function load() {
    const [licRes, flRes] = await Promise.all([api.get('/licences'), api.get('/fleet')]);
    setRecords(licRes.data);
    setVehicles(flRes.data);
  }

  useEffect(() => { load().catch((e) => setErr(e.message)); }, []);

  async function handleBookTest(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      await api.post(`/licences/${booking.id}/book-test`, testForm);
      setMsg('RTO test booked! School car reserved for test day.');
      setBooking(null);
      load();
    } catch (e2) { setErr(e2.message); }
  }

  async function handleResult(id, result) {
    setErr(''); setMsg('');
    try {
      await api.post(`/licences/${id}/result`, { result });
      setMsg(result === 'PASS'
        ? 'Marked PASS! Review request & next course offer sent to learner.'
        : 'Marked FAIL. Ready to schedule extra lessons & retest.');
      load();
    } catch (e2) { setErr(e2.message); }
  }

  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row"><h1 className="page-title">Licence & RTO Tracker</h1></div>
      </div>

      {err && <div className="alert alert-error">{err}</div>}
      {msg && <div className="alert alert-success">{msg}</div>}

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Learner</th>
                <th>LL Number</th>
                <th>LL Issued</th>
                <th>30-Day Eligibility</th>
                <th>6-Mo Expiry</th>
                <th>Stage</th>
                <th>RTO Test</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{r.learner.user.name}</div>
                    <div style={{ fontSize: 11.5, color: '#7c8594' }}>{r.enrollment?.course?.name || '—'}</div>
                  </td>
                  <td><span className="ref-link">{r.llNumber || 'Pending'}</span></td>
                  <td>{formatDate(r.llIssuedAt)}</td>
                  <td>
                    {r.computed?.isEligible ? (
                      <span className="badge badge-green">Eligible Now</span>
                    ) : r.computed?.daysUntilEligible > 0 ? (
                      <span className="badge badge-amber">Wait {r.computed.daysUntilEligible}d</span>
                    ) : '—'}
                  </td>
                  <td>
                    {r.llExpiresAt ? (
                      <span className={r.computed.daysToExpiry <= 30 ? 'badge badge-red' : 'badge badge-gray'}>
                        {formatDate(r.llExpiresAt)} ({r.computed.daysToExpiry}d)
                      </span>
                    ) : '—'}
                  </td>
                  <td><StatusBadge status={r.stage} /></td>
                  <td>{r.rtoTestDate ? `${formatDate(r.rtoTestDate)} (#${r.attemptNo})` : 'Not Booked'}</td>
                  <td>
                    {(user?.role === 'ADMIN' || user?.subRole === 'STAFF') && (
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          className="btn btn-sm"
                          title="Book RTO Test"
                          onClick={() => {
                            setBooking(r);
                            setTestForm({ rtoTestDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10), rtoVehicleId: r.rtoVehicleId || vehicles[0]?.id || '' });
                          }}
                        >
                          <CalendarCheck size={13} />
                        </button>
                        {r.stage === 'TEST_SCHEDULED' && (
                          <>
                            <button className="btn btn-success btn-sm" onClick={() => handleResult(r.id, 'PASS')} title="Mark Pass"><CheckCircle2 size={13} /></button>
                            <button className="btn btn-danger btn-sm" onClick={() => handleResult(r.id, 'FAIL')} title="Mark Fail"><XCircle size={13} /></button>
                          </>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={Boolean(booking)} title={`Book RTO Driving Test — ${booking?.learner?.user?.name}`} onClose={() => setBooking(null)}>
        <form onSubmit={handleBookTest} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 12.5, color: '#4b5563' }}>
            Backend enforces the <strong>30-day minimum wait</strong> after LL issuance and blocks expired Learner’s Licences.
          </p>
          <div className="form-grid">
            <div className="field"><label>RTO Test Date</label>
              <input type="date" required value={testForm.rtoTestDate} onChange={(e) => setTestForm({ ...testForm, rtoTestDate: e.target.value })} />
            </div>
            <div className="field"><label>Test-Day Vehicle</label>
              <select value={testForm.rtoVehicleId} onChange={(e) => setTestForm({ ...testForm, rtoVehicleId: e.target.value })}>
                {vehicles.map((v) => <option key={v.id} value={v.id}>{v.vehicleCode} · {v.name}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setBooking(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Confirm RTO Booking</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
