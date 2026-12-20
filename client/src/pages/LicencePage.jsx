import { useEffect, useState } from 'react';
import { CalendarCheck, CheckCircle2, XCircle, FilePlus2 } from 'lucide-react';
import { api, formatDate } from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import { TableSkeleton } from '../components/SkeletonLoader';
import Pagination from '../components/Pagination';

export default function LicencePage() {
  const { user } = useAuth();
  const isStaff = user?.role === 'ADMIN' || user?.subRole === 'STAFF';
  const [records, setRecords] = useState([]);
  const [vehicles, setVehicles] = useState([]);

  const [llModal, setLlModal] = useState(null);
  const [llForm, setLlForm] = useState({ llNumber: '', llIssuedAt: new Date().toISOString().slice(0, 10) });

  const [booking, setBooking] = useState(null);
  const [testForm, setTestForm] = useState({ rtoTestDate: '', rtoVehicleId: '' });

  const [resultModal, setResultModal] = useState(null); // { record, result: 'PASS' | 'FAIL' }
  const [resultForm, setResultForm] = useState({ notes: '', nextCourseOffered: 'Car Refresher / Highway Confidence' });

  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);

  async function load() {
    const [licRes, flRes] = await Promise.all([api.get('/licences'), api.get('/fleet')]);
    setRecords(licRes.data);
    setVehicles(flRes.data);
  }

  useEffect(() => {
    load().catch((e) => setErr(e.message)).finally(() => setLoading(false));
  }, []);

  async function handleIssueLl(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await api.post(`/licences/${llModal.id}/issue-ll`, llForm);
      setMsg(`Learner's Licence ${llForm.llNumber} recorded! 30-day eligibility & 6-month expiry calculated automatically.`);
      setLlModal(null);
      setLlForm({ llNumber: '', llIssuedAt: new Date().toISOString().slice(0, 10) });
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  async function handleBookTest(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await api.post(`/licences/${booking.id}/book-test`, testForm);
      setMsg('RTO test booked! School car reserved for test day.');
      setBooking(null);
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  async function handleResultConfirm(e) {
    e.preventDefault();
    if (!resultModal) return;
    setErr('');
    setMsg('');
    try {
      await api.post(`/licences/${resultModal.record.id}/result`, {
        result: resultModal.result,
        notes: resultForm.notes || undefined,
        nextCourseOffered: resultModal.result === 'PASS' ? resultForm.nextCourseOffered : undefined,
      });
      setMsg(
        resultModal.result === 'PASS'
          ? 'Marked PASS! Review request & next course offer sent to learner.'
          : 'Marked FAIL. Ready to schedule extra lessons & retest.'
      );
      setResultModal(null);
      setResultForm({ notes: '', nextCourseOffered: 'Car Refresher / Highway Confidence' });
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  if (loading && !err) return <TableSkeleton rows={5} cols={7} titleWidth={210} />;

  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row">
          <h1 className="page-title">Licence &amp; RTO Tracker</h1>
        </div>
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
              {records.slice((page - 1) * pageSize, page * pageSize).map((r) => (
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
                    {isStaff && (
                      <div style={{ display: 'flex', gap: 4 }}>
                        {!r.llIssuedAt && (
                          <button
                            className="btn btn-primary btn-sm"
                            title="Issue Learner's Licence"
                            onClick={() => {
                              setLlModal(r);
                              setLlForm({ llNumber: '', llIssuedAt: new Date().toISOString().slice(0, 10) });
                            }}
                          >
                            <FilePlus2 size={13} /> Issue LL
                          </button>
                        )}
                        {r.llIssuedAt && r.stage !== 'TEST_PASSED' && (
                          <button
                            className="btn btn-sm"
                            title="Book RTO Test"
                            onClick={() => {
                              setBooking(r);
                              setTestForm({
                                rtoTestDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
                                rtoVehicleId: r.rtoVehicleId || vehicles[0]?.id || '',
                              });
                            }}
                          >
                            <CalendarCheck size={13} />
                          </button>
                        )}
                        {r.stage === 'TEST_SCHEDULED' && (
                          <>
                            <button
                              className="btn btn-success btn-sm"
                              title="Record PASS"
                              onClick={() => setResultModal({ record: r, result: 'PASS' })}
                            >
                              <CheckCircle2 size={13} />
                            </button>
                            <button
                              className="btn btn-danger btn-sm"
                              title="Record FAIL"
                              onClick={() => setResultModal({ record: r, result: 'FAIL' })}
                            >
                              <XCircle size={13} />
                            </button>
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
        <Pagination
          totalItems={records.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* Issue Learner's Licence Modal */}
      <Modal open={Boolean(llModal)} title={`Issue Learner’s Licence — ${llModal?.learner?.user?.name}`} onClose={() => setLlModal(null)}>
        <form onSubmit={handleIssueLl} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 12.5, color: '#4b5563' }}>
            Automatically computes the <strong>30-day RTO waiting period</strong> and <strong>6-month expiry date</strong>.
          </p>
          <div className="form-grid">
            <div className="field">
              <label>LL Number</label>
              <input required placeholder="e.g., MH12/2026/LL00621" value={llForm.llNumber} onChange={(e) => setLlForm({ ...llForm, llNumber: e.target.value })} />
            </div>
            <div className="field">
              <label>LL Issue Date</label>
              <input type="date" required value={llForm.llIssuedAt} onChange={(e) => setLlForm({ ...llForm, llIssuedAt: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setLlModal(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Learner’s Licence</button>
          </div>
        </form>
      </Modal>

      {/* Book RTO Test Modal */}
      <Modal open={Boolean(booking)} title={`Book RTO Driving Test — ${booking?.learner?.user?.name}`} onClose={() => setBooking(null)}>
        <form onSubmit={handleBookTest} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 12.5, color: '#4b5563' }}>
            Backend enforces the <strong>30-day minimum wait</strong> after LL issuance and blocks expired Learner’s Licences.
          </p>
          <div className="form-grid">
            <div className="field">
              <label>RTO Test Date</label>
              <input type="date" required value={testForm.rtoTestDate} onChange={(e) => setTestForm({ ...testForm, rtoTestDate: e.target.value })} />
            </div>
            <div className="field">
              <label>Test-Day Vehicle</label>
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

      {/* Record Test Result Modal */}
      <Modal
        open={Boolean(resultModal)}
        title={`Record Test ${resultModal?.result} — ${resultModal?.record?.learner?.user?.name}`}
        onClose={() => setResultModal(null)}
      >
        {resultModal && (
          <form onSubmit={handleResultConfirm} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {resultModal.result === 'PASS' && (
              <div className="field">
                <label>Next Course Offer (sent with congratulations)</label>
                <input
                  value={resultForm.nextCourseOffered}
                  onChange={(e) => setResultForm({ ...resultForm, nextCourseOffered: e.target.value })}
                />
              </div>
            )}
            <div className="field">
              <label>Examiner / Staff Notes</label>
              <textarea
                rows={2}
                placeholder={resultModal.result === 'PASS' ? 'Passed on first attempt cleanly' : 'Failed hill start — schedule 2 extra lessons'}
                value={resultForm.notes}
                onChange={(e) => setResultForm({ ...resultForm, notes: e.target.value })}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn" onClick={() => setResultModal(null)}>Cancel</button>
              <button type="submit" className={resultModal.result === 'PASS' ? 'btn btn-primary' : 'btn btn-danger'}>
                Confirm {resultModal.result}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
