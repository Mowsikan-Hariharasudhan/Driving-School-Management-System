import { useEffect, useState } from 'react';
import {
  Plus,
  CheckCircle,
  XCircle,
  RefreshCw,
  BellRing,
  Calendar,
  List,
  ChevronLeft,
  ChevronRight,
  Clock,
  CarFront,
  UserCheck,
} from 'lucide-react';
import { api, formatDateTime } from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import { TableSkeleton } from '../components/SkeletonLoader';

const OPERATING_HOURS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];

function toDateInputValue(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatHourLabel(hour) {
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${suffix}`;
}

function buildIso(dateStr, hour, minute = 0) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d, hour, minute, 0, 0);
  return dt.toISOString();
}

function isSameDay(dt, dateStr) {
  const d = new Date(dt);
  return toDateInputValue(d) === dateStr;
}

export default function SchedulingPage() {
  const { user } = useAuth();
  const [viewMode, setViewMode] = useState('calendar'); // 'calendar' | 'list'
  const [selectedDate, setSelectedDate] = useState(() => toDateInputValue(new Date()));

  const [lessons, setLessons] = useState([]);
  const [learners, setLearners] = useState([]);
  const [instructors, setInstructors] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const [showBook, setShowBook] = useState(false);
  const [completing, setCompleting] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [rescheduling, setRescheduling] = useState(null);
  const [availability, setAvailability] = useState(null);
  const [availLoading, setAvailLoading] = useState(false);
  const [loading, setLoading] = useState(true);

  const [bookForm, setBookForm] = useState({
    learnerId: '',
    enrollmentId: '',
    instructorId: '',
    vehicleId: '',
    date: toDateInputValue(new Date(Date.now() + 86400000)),
    hour: 7,
    type: 'REGULAR',
    pickupRequested: true,
    vehicleType: 'CAR',
    routeId: '',
    instructions: '',
  });

  const [feedbackForm, setFeedbackForm] = useState({
    feedbackNote: '',
    skillName: 'Hill Start',
    rating: 3,
  });

  const [reschForm, setReschForm] = useState({
    startTime: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
    instructorId: '',
    vehicleId: '',
  });

  async function load() {
    const [ls, lr, ins, fl, rt] = await Promise.all([
      api.get('/lessons'),
      api.get('/learners'),
      api.get('/instructors'),
      api.get('/fleet'),
      api.get('/routes').catch(() => ({ data: [] })),
    ]);
    setLessons(ls.data);
    setLearners(lr.data);
    setInstructors(ins.data);
    setVehicles(fl.data);
    setRoutes(rt.data || []);
  }

  useEffect(() => {
    load().catch((e) => setErr(e.message)).finally(() => setLoading(false));
  }, []);

  // Automatically fetch live slot availability whenever modal date/hour/vehicleType changes
  useEffect(() => {
    if (!showBook) return;
    let active = true;
    setAvailLoading(true);
    const iso = buildIso(bookForm.date, bookForm.hour, 0);
    api.get(`/lessons/availability?startTime=${encodeURIComponent(iso)}&vehicleType=${bookForm.vehicleType}`)
      .then((res) => {
        if (active) setAvailability(res.data);
      })
      .catch(() => {
        if (active) setAvailability(null);
      })
      .finally(() => {
        if (active) setAvailLoading(false);
      });
    return () => { active = false; };
  }, [showBook, bookForm.date, bookForm.hour, bookForm.vehicleType]);

  function openBookModal(prefill = {}) {
    setErr('');
    setBookForm((prev) => ({
      ...prev,
      date: prefill.date || selectedDate,
      hour: prefill.hour ?? 7,
      instructorId: prefill.instructorId || '',
      vehicleId: '',
    }));
    setShowBook(true);
  }

  function shiftDate(days) {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const next = new Date(y, m - 1, d + days);
    setSelectedDate(toDateInputValue(next));
  }

  async function handleBook(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (!bookForm.instructorId) return setErr('Please pick an available instructor chip.');
    if (!bookForm.vehicleId) return setErr('Please pick an available vehicle chip.');
    try {
      const learner = learners.find((l) => l.id === bookForm.learnerId);
      const startTime = buildIso(bookForm.date, bookForm.hour, 0);
      const payload = {
        learnerId: bookForm.learnerId,
        enrollmentId: learner?.enrollments?.[0]?.id || null,
        instructorId: bookForm.instructorId,
        vehicleId: bookForm.vehicleId,
        startTime,
        type: bookForm.type,
        pickupRequested: bookForm.pickupRequested,
        routeId: bookForm.routeId || null,
        instructions: bookForm.instructions || null,
      };
      const res = await api.post('/lessons', payload);
      setMsg(`Lesson ${res.data.lessonCode} booked safely (no conflicts)!`);
      setSelectedDate(bookForm.date);
      setShowBook(false);
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  async function handleComplete(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const res = await api.post(`/lessons/${completing.id}/complete`, {
        feedbackNote: feedbackForm.feedbackNote,
        skills: [{ skillName: feedbackForm.skillName, rating: Number(feedbackForm.rating), note: feedbackForm.feedbackNote }],
      });
      setMsg(
        res.data.alreadyCompleted
          ? 'Lesson was already completed — no duplicate deduction.'
          : `Lesson completed! Remaining balance: ${res.data.enrollment?.remainingLessons ?? '—'}`
      );
      setCompleting(null);
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  async function handleCancelConfirm(e) {
    e.preventDefault();
    if (!cancelling) return;
    setErr('');
    setMsg('');
    try {
      const res = await api.post(`/lessons/${cancelling.id}/cancel`, { reason: cancelReason.trim() });
      setMsg(
        res.data.lessonDeducted
          ? 'Late cancellation (<3h): 1 lesson consumed from course balance.'
          : 'Lesson cancelled on time — no course lesson deducted.'
      );
      setCancelling(null);
      setCancelReason('');
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  async function handleSendReminders() {
    setErr('');
    setMsg('');
    try {
      const res = await api.post('/lessons/send-reminders', {});
      setMsg(
        res.data.sentCount > 0
          ? `Sent ${res.data.sentCount} day-before reminder(s): ${res.data.lessonCodes.join(', ')}`
          : res.data.message
      );
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  async function handleReschedule(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const res = await api.post(`/lessons/${rescheduling.id}/reschedule`, reschForm);
      setMsg(`Rescheduled! Original preserved; new booking: ${res.data.newLesson.lessonCode}`);
      setRescheduling(null);
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  const dayLessons = lessons.filter((l) => isSameDay(l.startTime, selectedDate));
  const formattedSelectedDate = new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  if (loading && !err) return <TableSkeleton rows={7} cols={6} titleWidth={230} />;

  return (
    <div>
      {/* Header & Controls */}
      <div className="control-bar">
        <div className="page-title-row">
          <h1 className="page-title">Scheduling &amp; Lessons</h1>
        </div>
        <div className="control-actions">
          <div style={{ display: 'inline-flex', border: '1px solid #e5e7eb', borderRadius: 6, overflow: 'hidden' }}>
            <button
              type="button"
              className={`btn btn-sm${viewMode === 'calendar' ? ' btn-primary' : ''}`}
              style={{ border: 'none', borderRadius: 0 }}
              onClick={() => setViewMode('calendar')}
            >
              <Calendar size={13} /> Calendar
            </button>
            <button
              type="button"
              className={`btn btn-sm${viewMode === 'list' ? ' btn-primary' : ''}`}
              style={{ border: 'none', borderRadius: 0 }}
              onClick={() => setViewMode('list')}
            >
              <List size={13} /> List
            </button>
          </div>

          {user?.role !== 'USER' && (
            <button className="btn" onClick={handleSendReminders}>
              <BellRing size={14} /> Send Reminders
            </button>
          )}
          <button className="btn btn-primary" onClick={() => openBookModal()}>
            <Plus size={14} /> Book Lesson
          </button>
        </div>
      </div>

      {err && <div className="alert alert-error">{err}</div>}
      {msg && <div className="alert alert-success">{msg}</div>}

      {/* CALENDAR VIEW — Time x Instructor Grid */}
      {viewMode === 'calendar' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 16px',
              borderBottom: '1px solid #e5e7eb',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button className="btn btn-sm" onClick={() => shiftDate(-1)} title="Previous Day">
                <ChevronLeft size={14} />
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                style={{ padding: '4px 8px', border: '1px solid #e5e7eb', borderRadius: 6, fontSize: 12.5 }}
              />
              <button className="btn btn-sm" onClick={() => shiftDate(1)} title="Next Day">
                <ChevronRight size={14} />
              </button>
              <button className="btn btn-sm" onClick={() => setSelectedDate(toDateInputValue(new Date()))}>
                Today
              </button>
              <span style={{ fontWeight: 600, marginLeft: 8, color: '#374151', fontSize: 13 }}>
                {formattedSelectedDate}
              </span>
            </div>

            <div style={{ display: 'flex', gap: 12, fontSize: 11.5, color: '#6b7280' }}>
              <span><span className="badge badge-blue" style={{ marginRight: 4 }}>●</span>Scheduled</span>
              <span><span className="badge badge-green" style={{ marginRight: 4 }}>●</span>Completed</span>
              <span><span className="badge badge-gray" style={{ marginRight: 4 }}>+</span>Click free slot to book</span>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style={{ width: 96, background: '#f9fafb', borderRight: '1px solid #e5e7eb' }}>Time</th>
                  {instructors.map((ins) => (
                    <th key={ins.id} style={{ background: '#f9fafb', minWidth: 165 }}>
                      <div style={{ color: '#1f2937', fontWeight: 700, fontSize: 12.5 }}>{ins.user.name}</div>
                      <div style={{ color: '#7c8594', fontWeight: 500, fontSize: 11 }}>
                        {ins.shift} · {formatHourLabel(ins.shiftStartHour)}–{formatHourLabel(ins.shiftEndHour)}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {OPERATING_HOURS.map((hour) => (
                  <tr key={hour}>
                    <td
                      style={{
                        fontWeight: 600,
                        fontSize: 11.5,
                        color: '#4b5563',
                        background: '#fafafa',
                        borderRight: '1px solid #e5e7eb',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {formatHourLabel(hour)}
                    </td>
                    {instructors.map((ins) => {
                      const inShift = hour >= ins.shiftStartHour && hour < ins.shiftEndHour;
                      const slotLesson = dayLessons.find(
                        (l) =>
                          l.instructorId === ins.id &&
                          new Date(l.startTime).getHours() === hour &&
                          l.status !== 'CANCELLED' &&
                          l.status !== 'RESCHEDULED'
                      );

                      if (slotLesson) {
                        const isDone = slotLesson.status === 'COMPLETED';
                        return (
                          <td key={ins.id} style={{ padding: 6 }}>
                            <div
                              style={{
                                background: isDone ? '#e3f5ec' : '#ece6f2',
                                borderLeft: `3px solid ${isDone ? '#2fa86e' : '#624461'}`,
                                borderRadius: 6,
                                padding: '6px 8px',
                                fontSize: 11.5,
                              }}
                            >
                              <div style={{ fontWeight: 700, color: '#1f2937', display: 'flex', justifyContent: 'space-between' }}>
                                <span>{slotLesson.learner.user.name}</span>
                                <span style={{ color: '#6b7280', fontWeight: 500 }}>{slotLesson.durationMin}m</span>
                              </div>
                              <div style={{ color: '#4b5563', marginTop: 2 }}>
                                {slotLesson.vehicle.vehicleCode} · {slotLesson.lessonCode}
                              </div>
                              {slotLesson.status === 'SCHEDULED' && user?.role !== 'USER' && (
                                <div style={{ display: 'flex', gap: 4, marginTop: 5 }}>
                                  <button
                                    className="btn btn-success btn-sm"
                                    style={{ padding: '2px 6px', fontSize: 10.5 }}
                                    onClick={() => setCompleting(slotLesson)}
                                  >
                                    Complete
                                  </button>
                                  <button
                                    className="btn btn-danger btn-sm"
                                    style={{ padding: '2px 6px', fontSize: 10.5 }}
                                    onClick={() => { setCancelling(slotLesson); setCancelReason(''); }}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                        );
                      }

                      if (!inShift) {
                        return (
                          <td key={ins.id} style={{ background: '#f5f6f8', color: '#9ca3af', fontSize: 11, textAlign: 'center' }}>
                            Off Shift
                          </td>
                        );
                      }

                      return (
                        <td key={ins.id} style={{ padding: 6 }}>
                          <button
                            type="button"
                            onClick={() => openBookModal({ date: selectedDate, hour, instructorId: ins.id })}
                            style={{
                              width: '100%',
                              padding: '7px 8px',
                              borderRadius: 6,
                              border: '1px dashed #d1d5db',
                              background: '#fff',
                              color: '#2fa86e',
                              fontSize: 11.5,
                              fontWeight: 500,
                              cursor: 'pointer',
                              transition: 'all 0.15s',
                            }}
                          >
                            + Free Slot
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LIST VIEW */}
      {viewMode === 'list' && (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Lesson ID</th>
                  <th>Learner</th>
                  <th>Instructor</th>
                  <th>Vehicle</th>
                  <th>Time &amp; Duration</th>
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
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {formatDateTime(l.startTime)} <small style={{ color: '#7c8594' }}>({l.durationMin}m)</small>
                    </td>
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
                                setReschForm({
                                  startTime: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
                                  instructorId: l.instructorId,
                                  vehicleId: l.vehicleId,
                                });
                              }}
                            >
                              <RefreshCw size={13} />
                            </button>
                          )}
                          <button className="btn btn-danger btn-sm" onClick={() => { setCancelling(l); setCancelReason(''); }} title="Cancel">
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
      )}

      {/* UPGRADED VISUAL BOOKING MODAL */}
      <Modal open={showBook} title="Book Lesson — Visual Slot Picker" onClose={() => setShowBook(false)}>
        <form onSubmit={handleBook} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-grid">
            <div className="field">
              <label>Learner</label>
              <select required value={bookForm.learnerId} onChange={(e) => setBookForm({ ...bookForm, learnerId: e.target.value })}>
                <option value="">Select learner...</option>
                {learners.map((l) => (
                  <option key={l.id} value={l.id}>{l.user.name} ({l.learnerCode})</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                required
                value={bookForm.date}
                onChange={(e) => setBookForm({ ...bookForm, date: e.target.value, instructorId: '', vehicleId: '' })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#4b5563' }}>Vehicle Type:</span>
            {['CAR', 'SCOOTER'].map((vt) => (
              <button
                key={vt}
                type="button"
                className={`btn btn-sm${bookForm.vehicleType === vt ? ' btn-primary' : ''}`}
                onClick={() => setBookForm({ ...bookForm, vehicleType: vt, vehicleId: '', instructorId: '' })}
              >
                {vt === 'CAR' ? 'Car (45 min)' : 'Scooter (30 min)'}
              </button>
            ))}
            <label style={{ fontSize: 12, marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 5 }}>
              <input
                type="checkbox"
                checked={bookForm.pickupRequested}
                onChange={(e) => setBookForm({ ...bookForm, pickupRequested: e.target.checked })}
              />
              Home Pickup
            </label>
          </div>

          {/* Time Slot Pills (6 AM – 7 PM) */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#4b5563', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Clock size={13} /> Select Time Slot
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {OPERATING_HOURS.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setBookForm({ ...bookForm, hour: h, instructorId: '', vehicleId: '' })}
                  className={`btn btn-sm${bookForm.hour === h ? ' btn-primary' : ''}`}
                  style={{ fontSize: 11.5, padding: '4px 8px' }}
                >
                  {formatHourLabel(h)}
                </button>
              ))}
            </div>
          </div>

          {/* Live Instructor Availability Chips */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#4b5563', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
              <UserCheck size={13} /> Choose Available Instructor {availLoading && <small style={{ color: '#9ca3af' }}>(checking...)</small>}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {(availability?.instructors || []).map((ins) => {
                const selected = bookForm.instructorId === ins.id;
                return (
                  <button
                    key={ins.id}
                    type="button"
                    disabled={!ins.available}
                    onClick={() => setBookForm({ ...bookForm, instructorId: ins.id })}
                    className="btn btn-sm"
                    style={{
                      opacity: ins.available ? 1 : 0.45,
                      cursor: ins.available ? 'pointer' : 'not-allowed',
                      borderColor: selected ? '#624461' : ins.available ? '#bce5cf' : '#e5e7eb',
                      background: selected ? '#624461' : ins.available ? '#e8f7ef' : '#f3f4f6',
                      color: selected ? '#fff' : ins.available ? '#166534' : '#6b7280',
                    }}
                  >
                    {ins.name} <small style={{ opacity: 0.85 }}>({ins.reason})</small>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Vehicle Availability Chips */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#4b5563', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
              <CarFront size={13} /> Choose Available Vehicle
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {(availability?.vehicles || []).map((v) => {
                const selected = bookForm.vehicleId === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={!v.available}
                    onClick={() => setBookForm({ ...bookForm, vehicleId: v.id })}
                    className="btn btn-sm"
                    style={{
                      opacity: v.available ? 1 : 0.45,
                      cursor: v.available ? 'pointer' : 'not-allowed',
                      borderColor: selected ? '#624461' : v.available ? '#bce5cf' : '#f7c7c7',
                      background: selected ? '#624461' : v.available ? '#e8f7ef' : '#fef2f2',
                      color: selected ? '#fff' : v.available ? '#166534' : '#991b1b',
                    }}
                  >
                    {v.vehicleCode} · {v.name} <small>({v.reason})</small>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label>Training Route (Optional)</label>
              <select value={bookForm.routeId} onChange={(e) => setBookForm({ ...bookForm, routeId: e.target.value })}>
                <option value="">No specific route</option>
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.routeCode} · {r.name} ({r.estimatedDistanceM ? `${(r.estimatedDistanceM / 1000).toFixed(1)} km` : 'custom'})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Office Instructions (Optional)</label>
              <input
                placeholder="e.g., Focus on hill-start clutch control"
                value={bookForm.instructions}
                onChange={(e) => setBookForm({ ...bookForm, instructions: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 6, borderTop: '1px solid #f0f1f4' }}>
            <button type="button" className="btn" onClick={() => setShowBook(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Confirm Booking</button>
          </div>
        </form>
      </Modal>

      {/* Complete Lesson + Skill Feedback Modal */}
      <Modal open={Boolean(completing)} title={`Complete Lesson — ${completing?.lessonCode}`} onClose={() => setCompleting(null)}>
        <form onSubmit={handleComplete} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            <div className="field">
              <label>Skill Practised</label>
              <select value={feedbackForm.skillName} onChange={(e) => setFeedbackForm({ ...feedbackForm, skillName: e.target.value })}>
                <option>Steering Control</option>
                <option>Reverse Parking</option>
                <option>Hill Start</option>
                <option>Lane Discipline</option>
                <option>Traffic Signs &amp; Signals</option>
                <option>Scooter Balance</option>
              </select>
            </div>
            <div className="field">
              <label>Rating (1–5)</label>
              <input type="number" min="1" max="5" value={feedbackForm.rating} onChange={(e) => setFeedbackForm({ ...feedbackForm, rating: e.target.value })} />
            </div>
          </div>
          <div className="field">
            <label>Instructor Feedback Note</label>
            <textarea rows={3} placeholder="What went well, what needs practice next..." value={feedbackForm.feedbackNote} onChange={(e) => setFeedbackForm({ ...feedbackForm, feedbackNote: e.target.value })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setCompleting(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Mark Completed &amp; Deduct 1 Lesson</button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal open={Boolean(rescheduling)} title={`Reschedule — ${rescheduling?.lessonCode}`} onClose={() => setRescheduling(null)}>
        <form onSubmit={handleReschedule} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            <div className="field">
              <label>New Date &amp; Time</label>
              <input type="datetime-local" required value={reschForm.startTime} onChange={(e) => setReschForm({ ...reschForm, startTime: e.target.value })} />
            </div>
            <div className="field">
              <label>Instructor</label>
              <select value={reschForm.instructorId} onChange={(e) => setReschForm({ ...reschForm, instructorId: e.target.value })}>
                {instructors.map((i) => <option key={i.id} value={i.id}>{i.user.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Vehicle</label>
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
      {/* Cancel Lesson Modal (warns about <3h late cancellation penalty!) */}
      <Modal open={Boolean(cancelling)} title={`Cancel Lesson — ${cancelling?.lessonCode}`} onClose={() => setCancelling(null)}>
        {cancelling && (() => {
          const hrsLeft = (new Date(cancelling.startTime).getTime() - Date.now()) / 3600000;
          const isLate = hrsLeft < 3;
          return (
            <form onSubmit={handleCancelConfirm} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className={isLate ? 'alert alert-error' : 'alert alert-success'} style={{ marginBottom: 0 }}>
                {isLate
                  ? '⚠ Less than 3 hours before start time — cancelling will consume 1 lesson from the learner’s course balance.'
                  : `On-time cancellation (${Math.max(0, Math.round(hrsLeft))}h remaining) — no lesson will be deducted.`}
              </div>
              <div className="field">
                <label>Cancellation Reason</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Enter reason for cancelling this lesson..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn" onClick={() => setCancelling(null)}>Keep Lesson</button>
                <button type="submit" className="btn btn-danger">Confirm Cancellation</button>
              </div>
            </form>
          );
        })()}
      </Modal>
    </div>
  );
}
