import { useEffect, useState } from 'react';
import { ClipboardCheck, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { api, formatDateTime } from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';

const CHECKLIST_ITEMS = [
  { key: 'brakes', label: 'Brakes', options: ['Good', 'Defective'] },
  { key: 'tyres', label: 'Tyres', options: ['Good', 'Defective'] },
  { key: 'headlights', label: 'Headlights', options: ['Good', 'Defective'] },
  { key: 'indicators', label: 'Indicators', options: ['Good', 'Defective'] },
  { key: 'horn', label: 'Horn', options: ['Good', 'Defective'] },
  { key: 'mirrors', label: 'Mirrors', options: ['Good', 'Defective'] },
  { key: 'clutch', label: 'Clutch', options: ['Good', 'Defective'] },
  { key: 'steering', label: 'Steering', options: ['Good', 'Defective'] },
  { key: 'engine', label: 'Engine', options: ['Good', 'Defective'] },
  { key: 'battery', label: 'Battery', options: ['Good', 'Defective'] },
  { key: 'fuelLevel', label: 'Fuel Level', options: ['Adequate', 'Low'] },
  { key: 'exterior', label: 'Exterior Condition', options: ['Good', 'Damaged'] },
  { key: 'documents', label: 'Documents', options: ['Available', 'Missing'] },
];

const CATEGORIES = [
  'Brake Issue',
  'Tyre Issue',
  'Engine Problem',
  'Electrical Issue',
  'Clutch Problem',
  'Steering Problem',
  'Body Damage',
  'Missing Documents',
  'Fuel Issue',
  'Other',
];

export default function VehicleInspectionPage() {
  const { user } = useAuth();
  const isInstructor = user?.subRole === 'INSTRUCTOR';
  const [lessons, setLessons] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [selectedLessonId, setSelectedLessonId] = useState('');
  const [checklist, setChecklist] = useState(() =>
    Object.fromEntries(CHECKLIST_ITEMS.map((i) => [i.key, i.options[0]]))
  );
  const [category, setCategory] = useState('Brake Issue');
  const [severity, setSeverity] = useState('LOW');
  const [isEmergency, setIsEmergency] = useState(false);
  const [description, setDescription] = useState('');
  const [remarks, setRemarks] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  async function loadAdminQueue() {
    const res = await api.get('/inspections');
    setComplaints(res.data || []);
  }

  useEffect(() => {
    setErr('');
    if (isInstructor) {
      api
        .get('/inspections/upcoming')
        .then((res) => {
          const list = res.data || [];
          setLessons(list);
          if (list.length) setSelectedLessonId(list[0].id);
        })
        .catch((e) => setErr(e.message));
    } else {
      loadAdminQueue().catch((e) => setErr(e.message));
    }
  }, [isInstructor]);

  async function resolveComplaint(id, markVehicleAvailable) {
    setErr('');
    setMsg('');
    try {
      await api.put(`/inspections/${id}/status`, {
        status: 'RESOLVED',
        resolutionNotes: markVehicleAvailable ? 'Inspected & cleared for lessons.' : 'Reviewed by staff.',
        markVehicleAvailable,
      });
      setMsg(markVehicleAvailable ? 'Complaint resolved and vehicle marked AVAILABLE.' : 'Complaint marked as RESOLVED.');
      loadAdminQueue();
    } catch (e) {
      setErr(e.message);
    }
  }

  if (!isInstructor) {
    return (
      <div className="page">
        <div className="control-bar">
          <div className="page-title-row">
            <ClipboardCheck size={20} color="#624461" />
            <h1 className="page-title">Vehicle Inspection Reports</h1>
            <span className="badge badge-purple">Admin / Staff Review Queue</span>
          </div>
        </div>

        {err && <div className="alert alert-error">{err}</div>}
        {msg && <div className="alert alert-success">{msg}</div>}

        <div className="card">
          {complaints.length === 0 ? (
            <div style={{ textAlign: 'center', color: '#6b7280', padding: 28, fontSize: 13 }}>
              No vehicle inspection complaints submitted yet. Instructors submit pre-lesson safety checklists from their own login.
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Vehicle</th>
                    <th>Instructor</th>
                    <th>Category</th>
                    <th>Severity</th>
                    <th>Description</th>
                    <th>Status</th>
                    <th>Submitted</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {complaints.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{c.vehicle?.vehicleCode}</div>
                        <div style={{ fontSize: 11, color: '#7c8594' }}>{c.vehicle?.name}</div>
                      </td>
                      <td>{c.instructor?.user?.name || '—'}</td>
                      <td>{c.category}</td>
                      <td>
                        <span className={`badge ${c.severity === 'CRITICAL' ? 'badge-red' : c.severity === 'HIGH' ? 'badge-amber' : 'badge-gray'}`}>
                          {c.severity}
                        </span>
                      </td>
                      <td style={{ maxWidth: 240, fontSize: 12.5 }}>{c.description}</td>
                      <td><StatusBadge status={c.status} /></td>
                      <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>{formatDateTime(c.submittedAt)}</td>
                      <td>
                        {c.status !== 'RESOLVED' ? (
                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                            <button type="button" className="btn btn-success btn-sm" onClick={() => resolveComplaint(c.id, true)}>
                              <CheckCircle2 size={12} /> Resolve &amp; Clear
                            </button>
                          </div>
                        ) : (
                          <span style={{ fontSize: 11.5, color: '#1d7e4e', fontWeight: 600 }}>Resolved</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  const selectedLesson = lessons.find((l) => l.id === selectedLessonId);

  async function handleSubmit(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await api.post('/inspections', {
        lessonId: selectedLessonId,
        checklist,
        category,
        severity,
        isEmergency,
        description,
        remarks,
      });
      setMsg('Vehicle inspection & complaint submitted.');
      setDescription('');
      setRemarks('');
    } catch (e2) {
      setErr(e2.message);
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Vehicle Inspection &amp; Complaint</h1>
          <p className="page-subtitle">
            Pre-lesson vehicle safety checklist (30-minute complaint deadline before lesson start)
          </p>
        </div>
      </div>

      {err && <div className="alert-error">{err}</div>}
      {msg && <div className="alert-success">{msg}</div>}

      {lessons.length === 0 ? (
        <div className="card" style={{ padding: 24, color: '#6b7280', fontSize: 13 }}>
          No upcoming scheduled lessons found for your account.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="form-grid">
            <div className="field">
              <label>Upcoming Lesson</label>
              <select value={selectedLessonId} onChange={(e) => setSelectedLessonId(e.target.value)}>
                {lessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.lessonCode} — {l.learner?.user?.name} ({formatDateTime(l.startTime)})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Allocated Vehicle</label>
              <input
                readOnly
                value={
                  selectedLesson?.vehicle
                    ? `${selectedLesson.vehicle.registrationNo} — ${selectedLesson.vehicle.name} (${selectedLesson.vehicle.type})`
                    : ''
                }
              />
            </div>
          </div>

          {selectedLesson && (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 8,
                background: selectedLesson.isPastDeadline ? '#fef2f2' : '#F3EDF2',
                color: selectedLesson.isPastDeadline ? '#b91c1c' : '#5B3A52',
                fontSize: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertTriangle size={14} />
              <span>
                Complaint Deadline: <strong>{formatDateTime(selectedLesson.complaintDeadline)}</strong>
                {selectedLesson.isPastDeadline
                  ? ' (Deadline passed — only Emergency Safety Complaints are accepted)'
                  : ' (Open)'}
              </span>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
            {CHECKLIST_ITEMS.map((item) => (
              <div key={item.key} className="field">
                <label>{item.label}</label>
                <select
                  value={checklist[item.key]}
                  onChange={(e) => setChecklist({ ...checklist, [item.key]: e.target.value })}
                >
                  {item.options.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="form-grid">
            <div className="field">
              <label>Complaint Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Severity</label>
              <select value={severity} onChange={(e) => setSeverity(e.target.value)}>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical (Marks Vehicle Unavailable)</option>
              </select>
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={isEmergency}
              onChange={(e) => setIsEmergency(e.target.checked)}
            />
            Emergency Safety Complaint (allowed after 30-minute cutoff)
          </label>

          <div className="field">
            <label>Defect Description</label>
            <textarea
              required
              rows={3}
              placeholder="Describe any defects or safety concerns..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="field">
            <label>General Remarks (Optional)</label>
            <input
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional remarks"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }}>
              <ClipboardCheck size={15} /> Submit Inspection
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
