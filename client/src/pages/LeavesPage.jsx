import { useEffect, useState } from 'react';
import { Plus, Check, X } from 'lucide-react';
import { api, formatDate, formatDateTime } from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import { TableSkeleton } from '../components/SkeletonLoader';
import Pagination from '../components/Pagination';

export default function LeavesPage() {
  const { user } = useAuth();
  const [leaves, setLeaves] = useState([]);
  const [instructors, setInstructors] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [reviewing, setReviewing] = useState(null); // { leave, decision: 'APPROVED' | 'REJECTED' }
  const [reviewNote, setReviewNote] = useState('');
  const [form, setForm] = useState({ instructorId: '', startDate: '', endDate: '', reason: '' });
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);

  async function load() {
    const [lv, ins] = await Promise.all([api.get('/leaves'), api.get('/instructors')]);
    setLeaves(lv.data);
    setInstructors(ins.data);
  }

  useEffect(() => {
    load().catch((e) => setErr(e.message)).finally(() => setLoading(false));
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await api.post('/leaves', form);
      setMsg('Leave request submitted as PENDING (does not block bookings until approved).');
      setShowCreate(false);
      setForm({ instructorId: '', startDate: '', endDate: '', reason: '' });
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  async function handleReviewConfirm(e) {
    e.preventDefault();
    if (!reviewing) return;
    setErr('');
    setMsg('');
    try {
      const res = await api.post(`/leaves/${reviewing.leave.id}/review`, {
        status: reviewing.decision,
        reviewNote: reviewNote.trim() || undefined,
      });
      setMsg(
        reviewing.decision === 'APPROVED'
          ? `Leave APPROVED. ${res.data.affectedLessons.length} scheduled lesson(s) flagged for staff rescheduling (not deleted).`
          : 'Leave request REJECTED.'
      );
      setReviewing(null);
      setReviewNote('');
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  const canReview = user?.role === 'ADMIN' || user?.subRole === 'HR';

  if (loading && !err) return <TableSkeleton rows={5} cols={6} titleWidth={200} />;

  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row">
          <h1 className="page-title">Trainer Leave Management</h1>
        </div>
        <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
          <Plus size={14} /> Submit Leave Request
        </button>
      </div>

      {err && <div className="alert alert-error">{err}</div>}
      {msg && <div className="alert alert-success">{msg}</div>}

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Instructor</th>
                <th>Dates</th>
                <th>Reason</th>
                <th>Affected Lessons</th>
                <th>Status</th>
                <th>Reviewed By / Note</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {leaves.slice((page - 1) * pageSize, page * pageSize).map((lv) => (
                <tr key={lv.id}>
                  <td><strong>{lv.instructor.user.name}</strong></td>
                  <td>{formatDate(lv.startDate)} → {formatDate(lv.endDate)}</td>
                  <td>{lv.reason}</td>
                  <td>
                    {lv.affectedLessons?.length > 0 ? (
                      <span className="badge badge-amber">{lv.affectedLessons.length} lesson(s) impacted</span>
                    ) : (
                      <span style={{ color: '#7c8594' }}>None</span>
                    )}
                  </td>
                  <td><StatusBadge status={lv.status} /></td>
                  <td>
                    <div>{lv.reviewedBy?.name || '—'}</div>
                    {lv.reviewNote && <div style={{ fontSize: 11, color: '#6b7280' }}>{lv.reviewNote}</div>}
                  </td>
                  <td>
                    {canReview && lv.status === 'PENDING' && (
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          className="btn btn-success btn-sm"
                          title="Approve Leave"
                          onClick={() => { setReviewing({ leave: lv, decision: 'APPROVED' }); setReviewNote(''); }}
                        >
                          <Check size={13} />
                        </button>
                        <button
                          className="btn btn-danger btn-sm"
                          title="Reject Leave"
                          onClick={() => { setReviewing({ leave: lv, decision: 'REJECTED' }); setReviewNote(''); }}
                        >
                          <X size={13} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination
          totalItems={leaves.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* Create Leave Request Modal */}
      <Modal open={showCreate} title="Submit Trainer Leave Request" onClose={() => setShowCreate(false)}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            {user?.subRole !== 'INSTRUCTOR' && (
              <div className="field">
                <label>Instructor</label>
                <select required value={form.instructorId} onChange={(e) => setForm({ ...form, instructorId: e.target.value })}>
                  <option value="">Select instructor...</option>
                  {instructors.map((i) => <option key={i.id} value={i.id}>{i.user.name}</option>)}
                </select>
              </div>
            )}
            <div className="field"><label>Start Date &amp; Time</label><input type="datetime-local" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></div>
            <div className="field"><label>End Date &amp; Time</label><input type="datetime-local" required value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></div>
          </div>
          <div className="field"><label>Reason</label><textarea rows={2} required placeholder="Enter reason for leave..." value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setShowCreate(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Submit Request</button>
          </div>
        </form>
      </Modal>

      {/* Review Leave Modal (shows affected lessons + decision note!) */}
      <Modal
        open={Boolean(reviewing)}
        title={`${reviewing?.decision === 'APPROVED' ? 'Approve' : 'Reject'} Leave — ${reviewing?.leave?.instructor?.user?.name}`}
        onClose={() => setReviewing(null)}
      >
        {reviewing && (
          <form onSubmit={handleReviewConfirm} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 12.5, color: '#4b5563' }}>
              <strong>Dates:</strong> {formatDate(reviewing.leave.startDate)} → {formatDate(reviewing.leave.endDate)}
              <br />
              <strong>Reason:</strong> {reviewing.leave.reason}
            </div>

            {reviewing.decision === 'APPROVED' && (reviewing.leave.affectedLessons?.length || 0) > 0 && (
              <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#92400e', marginBottom: 4 }}>
                  ⚠ {reviewing.leave.affectedLessons.length} scheduled lesson(s) will be flagged for rescheduling (not deleted):
                </div>
                {reviewing.leave.affectedLessons.map((ls) => (
                  <div key={ls.id} style={{ fontSize: 12, color: '#4b5563', padding: '2px 0' }}>
                    • <strong>{ls.lessonCode}</strong> — {ls.learner?.user?.name} ({formatDateTime(ls.startTime)})
                  </div>
                ))}
              </div>
            )}

            <div className="field">
              <label>Decision Note (Optional)</label>
              <textarea
                rows={2}
                placeholder="e.g., Approved; coordinate shift coverage with Rajesh"
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn" onClick={() => setReviewing(null)}>Cancel</button>
              <button type="submit" className={reviewing.decision === 'APPROVED' ? 'btn btn-primary' : 'btn btn-danger'}>
                Confirm {reviewing.decision === 'APPROVED' ? 'Approval' : 'Rejection'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
