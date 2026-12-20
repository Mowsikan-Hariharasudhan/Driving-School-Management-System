import { useEffect, useRef, useState } from 'react';
import {
  Play,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  Navigation,
  MapPin,
  Send,
  QrCode,
} from 'lucide-react';
import { api, formatDateTime } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { KpiCard } from '../components/KpiCard';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import OlaMapView from '../components/OlaMapView';
import { PageSkeleton } from '../components/SkeletonLoader';
import LessonQrModal from '../components/LessonQrModal';

export default function InstructorDashboardPage() {
  const { user } = useAuth();
  const isInstructor = user?.subRole === 'INSTRUCTOR';
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [detail, setDetail] = useState(null);
  const [viewingRoute, setViewingRoute] = useState(null);
  const [qrLessonId, setQrLessonId] = useState(null);
  const [copiedGps, setCopiedGps] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMsg, setNewMsg] = useState('');
  const [msgType, setMsgType] = useState('UPDATE');
  const [incidentModal, setIncidentModal] = useState(null);
  const [incidentForm, setIncidentForm] = useState({ type: 'BREAKDOWN', description: '' });
  const [gpsStatus, setGpsStatus] = useState('');
  const watchIdRef = useRef(null);

  async function load() {
    const res = await api.get('/operations/instructor-dashboard');
    setData(res.data);
  }

  useEffect(() => {
    load().catch((e) => setErr(e.message));
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  function startGpsTracking(lessonId) {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation not supported in this browser.');
      return;
    }
    setGpsStatus('Requesting GPS permission...');
    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const { latitude, longitude, accuracy, speed, heading } = pos.coords;
        setGpsStatus(`Live GPS active (${latitude.toFixed(5)}, ${longitude.toFixed(5)} ±${Math.round(accuracy)}m)`);
        try {
          await api.post(`/operations/lessons/${lessonId}/gps`, { latitude, longitude, accuracy, speed, heading });
        } catch {
          // Ignore transient network errors during background GPS tick
        }
      },
      () => setGpsStatus('GPS permission denied or unavailable.'),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
  }

  function stopGpsTracking() {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGpsStatus('');
  }

  async function handleAcknowledge(lessonId) {
    setErr(''); setMsg('');
    try {
      await api.post(`/operations/lessons/${lessonId}/acknowledge`, {});
      setMsg('Assignment acknowledged. Office staff notified.');
      load();
    } catch (e) { setErr(e.message); }
  }

  async function handleStart(lessonId) {
    setErr(''); setMsg('');
    try {
      await api.post(`/operations/lessons/${lessonId}/start`, {});
      setMsg('Training session started! Authorized GPS tracking enabled.');
      startGpsTracking(lessonId);
      load();
    } catch (e) { setErr(e.message); }
  }

  async function handleComplete(lessonId) {
    setErr(''); setMsg('');
    try {
      await api.post(`/lessons/${lessonId}/complete`, { feedbackNote: 'Completed via Instructor Dashboard' });
      stopGpsTracking();
      setMsg('Session completed! Lesson balance updated exactly once and Office Staff notified.');
      load();
    } catch (e) { setErr(e.message); }
  }

  async function openDetail(lesson) {
    setErr('');
    try {
      const res = await api.get(`/operations/lessons/${lesson.id}`);
      setDetail(res.data);
      setMessages(res.data.messages || []);
    } catch (e) { setErr(e.message); }
  }

  async function sendMessage(e) {
    e.preventDefault();
    if (!newMsg.trim() || !detail) return;
    try {
      const res = await api.post(`/operations/lessons/${detail.id}/messages`, { messageType: msgType, body: newMsg });
      setMessages((prev) => [...prev, res.data]);
      setNewMsg('');
    } catch (e2) { setErr(e2.message); }
  }

  async function submitIncident(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      await api.post('/operations/incidents', {
        lessonId: incidentModal?.id || null,
        vehicleId: incidentModal?.vehicleId || null,
        type: incidentForm.type,
        description: incidentForm.description,
      });
      setMsg('Incident reported! Office staff alerted immediately.');
      setIncidentModal(null);
      setIncidentForm({ type: 'BREAKDOWN', description: '' });
      load();
    } catch (e2) { setErr(e2.message); }
  }

  if (err && !data) return <div className="alert alert-error">{err}</div>;
  if (!data) return <PageSkeleton />;

  const { counts, activeSession, assignments } = data;

  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row">
          <h1 className="page-title">{isInstructor ? 'My Instructor Workspace' : 'Instructor Sessions Monitor'}</h1>
          {!isInstructor && <span className="badge badge-purple">Monitoring Mode (Read-only Actions)</span>}
          <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        {gpsStatus && <span className="badge badge-green"><MapPin size={12} style={{ marginRight: 4 }} />{gpsStatus}</span>}
        <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>

      {err && <div className="alert alert-error">{err}</div>}
      {msg && <div className="alert alert-success">{msg}</div>}

      <div className="kpi-grid">
        <KpiCard label="Today's Lessons" value={counts.today} sub="Assigned today" variant="sparkGreen" />
        <KpiCard label="Upcoming" value={counts.upcoming} sub="Scheduled ahead" variant="sparkPurple" />
        <KpiCard label="Completed" value={counts.completed} sub="Finished sessions" variant="ringGreen" percent={counts.completed ? 100 : 0} />
        <KpiCard label="Pending Ack" value={counts.pendingAck} sub="Awaiting confirmation" variant="ringBlue" percent={counts.pendingAck ? 50 : 0} />
        <KpiCard label="Unread Alerts" value={counts.unreadNotifications} sub="Office updates" variant="icon" icon={<Navigation size={18} />} />
        <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>

      {activeSession && (
        <div className="card" style={{ marginBottom: 14, borderColor: '#bce5cf', background: '#f0fbf5' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div style={{ fontSize: 12, color: '#166534', fontWeight: 700 }}>ACTIVE TRAINING SESSION</div>
              <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>
                {activeSession.lessonCode} · {activeSession.learner.user.name} ({activeSession.vehicle.vehicleCode})
                <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
              <div style={{ fontSize: 12, color: '#4b5563' }}>
                Started: {formatDateTime(activeSession.actualStartTime)}
                <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
              <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn btn-sm"
                onClick={() => {
                  const copyCoords = (lat, lng) => {
                    const text = `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)}`;
                    navigator.clipboard?.writeText(text).catch(() => {});
                    setCopiedGps({ lat: Number(lat).toFixed(6), lng: Number(lng).toFixed(6) });
                  };
                  const m = gpsStatus.match(/\(([-\d.]+),\s*([-\d.]+)/);
                  if (m) {
                    copyCoords(m[1], m[2]);
                  } else if (navigator.geolocation) {
                    navigator.geolocation.getCurrentPosition(
                      (pos) => copyCoords(pos.coords.latitude, pos.coords.longitude),
                      () => setErr('Unable to get current GPS coordinates.')
                    );
                  }
                }}
              >
                <MapPin size={13} /> Share Live GPS
              </button>
              <button className="btn btn-primary btn-sm" onClick={() => handleComplete(activeSession.id)}>
                <CheckCircle2 size={13} /> Complete Session
              </button>
              <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
            <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
          <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">{isInstructor ? 'My Assigned Sessions' : 'All Instructor Sessions'}</h2>
          <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Assignment</th>
                {!isInstructor && <th>Instructor</th>}
                <th>Learner &amp; Course</th>
                <th>Vehicle</th>
                <th>Route</th>
                <th>Time</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {assignments.map((ls) => (
                <tr key={ls.id}>
                  <td><span className="ref-link">{ls.lessonCode}</span></td>
                  {!isInstructor && <td><strong>{ls.instructor?.user?.name || '—'}</strong></td>}
                  <td>
                    <div style={{ fontWeight: 600 }}>{ls.learner.user.name}</div>
                    <div style={{ fontSize: 11.5, color: '#7c8594' }}>{ls.enrollment?.course?.name || ls.type}</div>
                  </td>
                  <td>{ls.vehicle.vehicleCode} · {ls.vehicle.name}</td>
                  <td>
                    {ls.route ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span>{ls.route.name}</span>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: '2px 8px', fontSize: 11, color: '#714B67', borderColor: '#DED5DC' }}
                          onClick={() => setViewingRoute(ls.route)}
                        >
                          View Route
                        </button>
                        <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
                    ) : (
                      <span style={{ color: '#9ca3af' }}>Not set</span>
                    )}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatDateTime(ls.startTime)}</td>
                  <td>
                    <StatusBadge status={ls.status} />
                    {ls.attendanceStatus === 'PRESENT' && <div style={{ fontSize: 10.5, color: '#166534', fontWeight: 600, marginTop: 2 }}>QR Verified</div>}
                    {ls.acknowledgedAt && <div style={{ fontSize: 10.5, color: '#1d7e4e', marginTop: 2 }}>Acknowledged</div>}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {ls.status === 'SCHEDULED' && (
                        <button type="button" className="btn btn-sm" onClick={() => setQrLessonId(ls.id)} title="Show QR Check-In Code">
                          <QrCode size={12} /> QR
                        </button>
                      )}
                      {isInstructor && ls.status === 'SCHEDULED' && !ls.acknowledgedAt && (
                        <button className="btn btn-sm" onClick={() => handleAcknowledge(ls.id)}>Ack</button>
                      )}
                      {isInstructor && ls.status === 'SCHEDULED' && !ls.actualStartTime && (
                        <button className="btn btn-success btn-sm" onClick={() => handleStart(ls.id)} title="Start Session">
                          <Play size={12} /> Start
                        </button>
                      )}
                      {isInstructor && ls.status === 'SCHEDULED' && ls.actualStartTime && (
                        <button className="btn btn-primary btn-sm" onClick={() => handleComplete(ls.id)}>
                          <CheckCircle2 size={12} /> Done
                        </button>
                      )}
                      <button className="btn btn-sm" onClick={() => openDetail(ls)} title="Messages & Details">
                        <MessageSquare size={12} /> {ls._count?.messages || 0}
                      </button>
                      {isInstructor && ls.status === 'SCHEDULED' && (
                        <button className="btn btn-danger btn-sm" onClick={() => setIncidentModal(ls)} title="Report Incident">
                          <AlertTriangle size={12} />
                        </button>
                      )}
                      <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>

      {/* Assignment Detail & Communication Modal */}
      <Modal open={Boolean(detail)} title={`Assignment ${detail?.lessonCode} — Details & Messages`} onClose={() => setDetail(null)}>
        {detail && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 12.5, color: '#4b5563' }}>
              <strong>Learner:</strong> {detail.learner.user.name} · <strong>Vehicle:</strong> {detail.vehicle.vehicleCode} ·{' '}
              <strong>Route:</strong> {detail.route?.name || 'Standard'}
              {detail.instructions && <div style={{ marginTop: 4 }}><strong>Instructions:</strong> {detail.instructions}</div>}
              <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>

            <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: 10, maxHeight: 220, overflowY: 'auto', background: '#f9fafb' }}>
              {messages.length === 0 ? (
                <div style={{ fontSize: 12, color: '#7c8594' }}>No messages yet. Start an update with Office Staff.</div>
              ) : (
                messages.map((m) => (
                  <div key={m.id} style={{ marginBottom: 8, paddingBottom: 6, borderBottom: '1px solid #eef0f3' }}>
                    <div style={{ fontSize: 11, color: '#6b7280' }}>
                      <strong>{m.senderName}</strong> ({m.senderRole}) · <span className="badge badge-purple">{m.messageType}</span>
                      <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
                    <div style={{ fontSize: 12.5, marginTop: 2 }}>{m.body}</div>
                    <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
                ))
              )}
              <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>

            <form onSubmit={sendMessage} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <select value={msgType} onChange={(e) => setMsgType(e.target.value)} style={{ padding: '6px 8px', border: '1px solid #e5e7eb', borderRadius: 6, fontSize: 12 }}>
                <option value="UPDATE">Update</option>
                <option value="INSTRUCTION">Instruction</option>
                <option value="RESCHEDULE_REQUEST">Reschedule Request</option>
                <option value="VEHICLE_ISSUE">Vehicle Issue</option>
                <option value="ATTENDANCE">Attendance</option>
              </select>
              <input
                style={{ flex: 1, minWidth: 180, padding: '6px 10px', border: '1px solid #e5e7eb', borderRadius: 6, fontSize: 12.5 }}
                placeholder="Write message to Office Staff / Instructor..."
                value={newMsg}
                onChange={(e) => setNewMsg(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-sm"><Send size={13} /> Send</button>
            </form>
            <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>

      {/* Report Incident / Breakdown Modal */}
      <Modal open={Boolean(incidentModal)} title={`Report Incident — ${incidentModal?.lessonCode}`} onClose={() => setIncidentModal(null)}>
        <form onSubmit={submitIncident} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field">
            <label>Issue Type</label>
            <select value={incidentForm.type} onChange={(e) => setIncidentForm({ ...incidentForm, type: e.target.value })}>
              <option value="BREAKDOWN">Vehicle Breakdown</option>
              <option value="DELAY">Delay</option>
              <option value="LEARNER_ABSENT">Learner Absent</option>
              <option value="ROUTE_ISSUE">Route Issue</option>
              <option value="OTHER">Other</option>
            </select>
            <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
          <div className="field">
            <label>Description</label>
            <textarea rows={3} required value={incidentForm.description} onChange={(e) => setIncidentForm({ ...incidentForm, description: e.target.value })} placeholder="Describe the issue for Office Staff..." />
            <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setIncidentModal(null)}>Cancel</button>
            <button type="submit" className="btn btn-danger">Submit Incident Alert</button>
            <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        </form>
      </Modal>
      <Modal
        open={Boolean(viewingRoute)}
        title={`Assigned Route — ${viewingRoute?.name || ''}`}
        onClose={() => setViewingRoute(null)}
      >
        {viewingRoute && (
          <div style={{ width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
            <OlaMapView route={viewingRoute} height={440} />
            <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
        )}
      </Modal>
      <LessonQrModal
        open={Boolean(qrLessonId)}
        lessonId={qrLessonId}
        onClose={() => setQrLessonId(null)}
        onVerified={() => load().catch(() => {})}
      />
      <Modal
        open={Boolean(copiedGps)}
        title="Live GPS Coordinates Copied"
        onClose={() => setCopiedGps(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ padding: '10px 12px', borderRadius: 8, background: '#F3EDF2', color: '#5B3A52', fontWeight: 600 }}>
            Copied to clipboard: {copiedGps?.lat}, {copiedGps?.lng}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" style={{ background: '#714B67', borderColor: '#714B67' }} onClick={() => setCopiedGps(null)}>
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
