import { useEffect, useState } from 'react';
import { Plus, CheckCircle, XCircle, RefreshCw, BellRing } from 'lucide-react';
import { api, formatDateTime } from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

export default function SchedulingPage() {
  const { user } = useAuth();
  const [lessons, setLessons] = useState([]);
  const [learners, setLearners] = useState([]);
  const [instructors, setInstructors] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [showBook, setShowBook] = useState(false);
  const [completing, setCompleting] = useState(null);
  const [rescheduling, setRescheduling] = useState(null);
  const [availability, setAvailability] = useState(null);

  const defaultTime = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(8, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  };

  const [bookForm, setBookForm] = useState({
    learnerId: '', enrollmentId: '', instructorId: '', vehicleId: '',
    startTime: defaultTime(), type: 'REGULAR', pickupRequested: true,
  });
  const [feedbackForm, setFeedbackForm] = useState({
    feedbackNote: '', skillName: 'Hill Start', rating: 3,
  });
  const [reschForm, setReschForm] = useState({ startTime: defaultTime(), instructorId: '', vehicleId: '' });

  async function load() {
    const [ls, lr, ins, fl] = await Promise.all([
      api.get('/lessons'),
      api.get('/learners'),
      api.get('/instructors'),
      api.get('/fleet'),
    ]);
    setLessons(ls.data);
    setLearners(lr.data);
    setInstructors(ins.data);
    setVehicles(fl.data);
  }

  useEffect(() => { load().catch((e) => setErr(e.message)); }, []);

  async function checkAvail() {
    try {
      const selectedVehicle = vehicles.find((v) => v.id === bookForm.vehicleId);
      const vType = selectedVehicle?.type || 'CAR';
      const res = await api.get(`/lessons/availability?startTime=${encodeURIComponent(bookForm.startTime)}&vehicleType=${vType}`);
      setAvailability(res.data);
    } catch (e) { setErr(e.message); }
  }

  async function handleBook(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      const learner = learners.find((l) => l.id === bookForm.learnerId);
      const payload = { ...bookForm, enrollmentId: learner?.enrollments?.[0]?.id || null };
      const res = await api.post('/lessons', payload);
      setMsg(`Lesson ${res.data.lessonCode} booked safely (no conflicts)!`);
      setShowBook(false);
      load();
    } catch (e2) { setErr(e2.message); }
  }

  async function handleComplete(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      const res = await api.post(`/lessons/${completing.id}/complete`, {
        feedbackNote: feedbackForm.feedbackNote,
        skills: [{ skillName: feedbackForm.skillName, rating: Number(feedbackForm.rating), note: feedbackForm.feedbackNote }],
      });
      setMsg(res.data.alreadyCompleted
        ? 'Lesson was already completed — no duplicate deduction.'
        : `Lesson completed! Remaining balance: ${res.data.enrollment?.remainingLessons ?? '—'}`);
      setCompleting(null);
      load();
    } catch (e2) { setErr(e2.message); }
  }

  async function handleCancel(lesson) {
    setErr(''); setMsg('');
    try {
      const res = await api.post(`/lessons/${lesson.id}/cancel`, { reason: 'Cancelled from schedule view' });
      setMsg(res.data.lessonDeducted
        ? `Late cancellation (<3h): 1 lesson consumed from course balance.`
        : `Lesson cancelled on time — no course lesson deducted.`);
      load();
    } catch (e2) { setErr(e2.message); }
  }

  async function handleSendReminders() {
    setErr(''); setMsg('');
    try {
      const res = await api.post('/lessons/send-reminders', {});
      setMsg(res.data.sentCount > 0
        ? `Sent ${res.data.sentCount} day-before reminder(s): ${res.data.lessonCodes.join(', ')}`
        : res.data.message);
      load();
    } catch (e2) { setErr(e2.message); }
  }

  async function handleReschedule(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      const res = await api.post(`/lessons/${rescheduling.id}/reschedule`, reschForm);
      setMsg(`Rescheduled! Original preserved; new booking: ${res.data.newLesson.lessonCode}`);
      setRescheduling(null);
      load();
    } catch (e2) { setErr(e2.message); }
  }

  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row"><h1 className="page-title">Scheduling & Lessons</h1></div>
        <div className="control-actions">
          {user?.role !== 'USER' && (
            <button className="btn" onClick={handleSendReminders}>
              <BellRing size={14} /> Send Reminders
            </button>
          )}
          <button className="btn btn-primary" onClick={() => { setShowBook(true); setAvailability(null); }}>
            <Plus size={14} /> Book Lesson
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
                <th>Lesson ID</th>
                <th>Learner</th>
                <th>Instructor</th>
                <th>Vehicle</th>
                <th>Time & Duration</th>
                <th>Consumed?</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {lessons.map((l) => (
                <tr key={l.id}>
                  <td><span className="ref-link">{l.lessonCode}</span></td>
                  <td>{l.learner.user.name}</td>
                  <td>{l.instructor.user.name}</td>
                  <td>{l.vehicle.vehicleCode} · {l.vehicle.name}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatDateTime(l.startTime)} <small style={{ color: '#7c8594' }}>({l.durationMin}m)</small></td>
                  <td>{l.lessonConsumed ? <span className="badge badge-purple">Yes</span> : <span className="badge badge-gray">No</span>}</td>
                  <td><StatusBadge status={l.status} /></td>
                  <td>
                    {l.status === 'SCHEDULED' && (
                      <div style={{ display: 'flex', gap: 4 }}>
                        {user?.role !== 'USER' && (
                          <button className="btn btn-success btn-sm" onClick={() => setCompleting(l)} title="Complete">
                            <CheckCircle size={13} />
                          </button>
                        )}
                        {user?.role !== 'USER' && (
                          <button
                            className="btn btn-sm"
                            title="Reschedule"
                            onClick={() => {
                              setRescheduling(l);
                              setReschForm({ startTime: defaultTime(), instructorId: l.instructorId, vehicleId: l.vehicleId });
                            }}
                          >
                            <RefreshCw size={13} />
                          </button>
                        )}
                        <button className="btn btn-danger btn-sm" onClick={() => handleCancel(l)} title="Cancel">
                          <XCircle size={13} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Book Lesson Modal */}
      <Modal open={showBook} title="Book Lesson (Conflict-Safe)" onClose={() => setShowBook(false)}>
        <form onSubmit={handleBook} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            <div className="field"><label>Learner</label>
              <select required value={bookForm.learnerId} onChange={(e) => setBookForm({ ...bookForm, learnerId: e.target.value })}>
                <option value="">Select learner...</option>
                {learners.map((l) => <option key={l.id} value={l.id}>{l.user.name} ({l.learnerCode})</option>)}
              </select>
            </div>
            <div className="field"><label>Date & Time (6 AM – 8 PM)</label>
              <input type="datetime-local" required value={bookForm.startTime} onChange={(e) => setBookForm({ ...bookForm, startTime: e.target.value })} />
            </div>
            <div className="field"><label>Instructor</label>
              <select required value={bookForm.instructorId} onChange={(e) => setBookForm({ ...bookForm, instructorId: e.target.value })}>
                <option value="">Select instructor...</option>
                {instructors.map((i) => <option key={i.id} value={i.id}>{i.user.name} ({i.shift}, {i.gender})</option>)}
              </select>
            </div>
            <div className="field"><label>Vehicle</label>
              <select required value={bookForm.vehicleId} onChange={(e) => setBookForm({ ...bookForm, vehicleId: e.target.value })}>
                <option value="">Select vehicle...</option>
                {vehicles.map((v) => <option key={v.id} value={v.id}>{v.vehicleCode} · {v.name} [{v.status}]</option>)}
              </select>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button type="button" className="btn btn-sm" onClick={checkAvail}>Check Slot Availability</button>
            <label style={{ fontSize: 12.5 }}>
              <input type="checkbox" checked={bookForm.pickupRequested} onChange={(e) => setBookForm({ ...bookForm, pickupRequested: e.target.checked })} /> Home Pickup
            </label>
          </div>
          {availability && (
            <div style={{ background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 8, padding: 10, fontSize: 12 }}>
              <strong>Instructors:</strong> {availability.instructors.map((i) => `${i.name} (${i.reason})`).join(' · ')}
              <br />
              <strong>Vehicles:</strong> {availability.vehicles.map((v) => `${v.vehicleCode} (${v.reason})`).join(' · ')}
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setShowBook(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Confirm Booking</button>
          </div>
        </form>
      </Modal>

      {/* Complete Lesson + Skill Feedback Modal */}
      <Modal open={Boolean(completing)} title={`Complete Lesson — ${completing?.lessonCode}`} onClose={() => setCompleting(null)}>
        <form onSubmit={handleComplete} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            <div className="field"><label>Skill Practised</label>
              <select value={feedbackForm.skillName} onChange={(e) => setFeedbackForm({ ...feedbackForm, skillName: e.target.value })}>
                <option>Steering Control</option>
                <option>Reverse Parking</option>
                <option>Hill Start</option>
                <option>Lane Discipline</option>
                <option>Traffic Signs & Signals</option>
                <option>Scooter Balance</option>
              </select>
            </div>
            <div className="field"><label>Rating (1–5)</label>
              <input type="number" min="1" max="5" value={feedbackForm.rating} onChange={(e) => setFeedbackForm({ ...feedbackForm, rating: e.target.value })} />
            </div>
          </div>
          <div className="field"><label>Instructor Feedback Note</label>
            <textarea rows={3} placeholder="What went well, what needs practice next..." value={feedbackForm.feedbackNote} onChange={(e) => setFeedbackForm({ ...feedbackForm, feedbackNote: e.target.value })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setCompleting(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Mark Completed & Deduct 1 Lesson</button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal open={Boolean(rescheduling)} title={`Reschedule — ${rescheduling?.lessonCode}`} onClose={() => setRescheduling(null)}>
        <form onSubmit={handleReschedule} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            <div className="field"><label>New Date & Time</label>
              <input type="datetime-local" required value={reschForm.startTime} onChange={(e) => setReschForm({ ...reschForm, startTime: e.target.value })} />
            </div>
            <div className="field"><label>Instructor</label>
              <select value={reschForm.instructorId} onChange={(e) => setReschForm({ ...reschForm, instructorId: e.target.value })}>
                {instructors.map((i) => <option key={i.id} value={i.id}>{i.user.name}</option>)}
              </select>
            </div>
            <div className="field"><label>Vehicle</label>
              <select value={reschForm.vehicleId} onChange={(e) => setReschForm({ ...reschForm, vehicleId: e.target.value })}>
                {vehicles.map((v) => <option key={v.id} value={v.id}>{v.vehicleCode} · {v.name}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setRescheduling(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Reschedule</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
