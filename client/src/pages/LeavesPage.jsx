import { useEffect, useState } from 'react';
import { Plus, Check, X } from 'lucide-react';
import { api, formatDate } from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

export default function LeavesPage() {
  const { user } = useAuth();
  const [leaves, setLeaves] = useState([]);
  const [instructors, setInstructors] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ instructorId: '', startDate: '', endDate: '', reason: '' });
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  async function load() {
    const [lv, ins] = await Promise.all([api.get('/leaves'), api.get('/instructors')]);
    setLeaves(lv.data);
    setInstructors(ins.data);
  }

  useEffect(() => { load().catch((e) => setErr(e.message)); }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      await api.post('/leaves', form);
      setMsg('Leave request submitted as PENDING (does not block bookings until approved).');
      setShowCreate(false);
      load();
    } catch (e2) { setErr(e2.message); }
  }

  async function handleReview(id, status) {
    setErr(''); setMsg('');
    try {
      const res = await api.post(`/leaves/${id}/review`, { status, reviewNote: `${status} via HR portal` });
      setMsg(status === 'APPROVED'
        ? `Leave APPROVED. ${res.data.affectedLessons.length} scheduled lesson(s) flagged for staff rescheduling (not deleted).`
        : 'Leave request REJECTED.');
      load();
    } catch (e2) { setErr(e2.message); }
  }

  const canReview = user?.role === 'ADMIN' || user?.subRole === 'HR';

  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row"><h1 className="page-title">Trainer Leave Management</h1></div>
        <button className="btn btn-primary" onClick={() => setShowCreate(true)}><Plus size={14} /> Submit Leave Request</button>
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
                <th>Reviewed By</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {leaves.map((lv) => (
                <tr key={lv.id}>
                  <td><strong>{lv.instructor.user.name}</strong></td>
                  <td>{formatDate(lv.startDate)} → {formatDate(lv.endDate)}</td>
                  <td>{lv.reason}</td>
                  <td>
                    {lv.affectedLessons?.length > 0 ? (
                      <span className="badge badge-amber">{lv.affectedLessons.length} lesson(s) impacted</span>
                    ) : <span style={{ color: '#7c8594' }}>None</span>}
                  </td>
                  <td><StatusBadge status={lv.status} /></td>
                  <td>{lv.reviewedBy?.name || '—'}</td>
                  <td>
                    {canReview && lv.status === 'PENDING' && (
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button className="btn btn-success btn-sm" onClick={() => handleReview(lv.id, 'APPROVED')}><Check size={13} /></button>
                        <button className="btn btn-danger btn-sm" onClick={() => handleReview(lv.id, 'REJECTED')}><X size={13} /></button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={showCreate} title="Submit Trainer Leave Request" onClose={() => setShowCreate(false)}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            {user?.subRole !== 'INSTRUCTOR' && (
              <div className="field"><label>Instructor</label>
                <select required value={form.instructorId} onChange={(e) => setForm({ ...form, instructorId: e.target.value })}>
                  <option value="">Select instructor...</option>
                  {instructors.map((i) => <option key={i.id} value={i.id}>{i.user.name}</option>)}
                </select>
              </div>
            )}
            <div className="field"><label>Start Date</label><input type="datetime-local" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></div>
            <div className="field"><label>End Date</label><input type="datetime-local" required value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></div>
          </div>
          <div className="field"><label>Reason</label><textarea rows={2} required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setShowCreate(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Submit Request</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
