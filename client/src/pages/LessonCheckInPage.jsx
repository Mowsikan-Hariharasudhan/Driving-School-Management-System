import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, AlertTriangle, ShieldCheck, CarFront, Clock, User } from 'lucide-react';
import { formatDateTime } from '../services/api';
import { SkeletonBlock } from '../components/SkeletonLoader';

export default function LessonCheckInPage() {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [lesson, setLesson] = useState(null);
  const [verified, setVerified] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let active = true;
    fetch(`/api/lessons/checkin/${encodeURIComponent(token)}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.message || 'Invalid QR check-in code.');
        return d.data;
      })
      .then((d) => {
        if (!active) return;
        setLesson(d);
        if (d.alreadyCheckedIn) setVerified(d);
      })
      .catch((e) => { if (active) setErr(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);

  async function confirmCheckIn() {
    setErr('');
    setConfirming(true);
    try {
      const r = await fetch(`/api/lessons/checkin/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || 'Check-in failed.');
      setVerified({ ...lesson, ...d.data, alreadyCheckedIn: d.alreadyCheckedIn });
    } catch (e) {
      setErr(e.message);
    } finally {
      setConfirming(false);
    }
  }

  return (
    <div className="public-help-shell">
      <header className="public-help-topbar">
        <span className="brand-wordmark" style={{ fontSize: 18 }}>
          first<span className="brand-gear">gear</span>
        </span>
        <span className="badge" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff' }}>
          Lesson Check-In
        </span>
      </header>

      <div style={{ maxWidth: 460, margin: '0 auto', padding: '28px 14px 48px' }}>
        {loading ? (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <SkeletonBlock width="55%" height={20} />
            <SkeletonBlock height={90} />
            <SkeletonBlock height={44} />
          </div>
        ) : err && !lesson ? (
          <div className="card" style={{ textAlign: 'center', padding: '32px 22px' }}>
            <div className="state-icon-badge danger"><AlertTriangle size={26} /></div>
            <h1 style={{ fontSize: 19, fontWeight: 700 }}>QR Code Unavailable</h1>
            <p style={{ color: '#4b5563', marginTop: 6 }}>{err}</p>
          </div>
        ) : verified ? (
          <div className="card" style={{ textAlign: 'center', padding: '32px 22px' }}>
            <div style={{ width: 62, height: 62, borderRadius: 99, background: '#e3f5ec', color: '#1d7e4e', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px' }}>
              <CheckCircle2 size={32} />
            </div>
            <h1 style={{ fontSize: 21, fontWeight: 700, color: '#166534' }}>Attendance Verified!</h1>
            <p style={{ color: '#4b5563', fontSize: 13.5, marginTop: 6 }}>
              Your presence for <strong>{verified.lessonCode}</strong> is confirmed and logged in FirstGear. Have a safe lesson!
            </p>
            <div style={{ marginTop: 18, padding: 14, borderRadius: 10, background: '#f9fafb', border: '1px solid #e5e7eb', textAlign: 'left', fontSize: 13 }}>
              <div className="summary-row"><span>Learner</span><strong>{verified.learnerName}</strong></div>
              <div className="summary-row"><span>Vehicle</span><strong>{verified.vehicleCode}</strong></div>
              <div className="summary-row"><span>Checked In At</span><strong>{formatDateTime(verified.actualStartTime)}</strong></div>
              <div className="summary-row"><span>Status</span><span className="badge badge-green">PRESENT · QR VERIFIED</span></div>
            </div>
          </div>
        ) : (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ textAlign: 'center' }}>
              <span className="badge badge-purple" style={{ marginBottom: 8 }}>{lesson.lessonCode}</span>
              <h1 style={{ fontSize: 20, fontWeight: 700, color: '#1f2937' }}>Verify Lesson Attendance</h1>
              <p style={{ fontSize: 12.5, color: '#6b7280', marginTop: 4 }}>
                Confirm you are present with your instructor to start the session clock.
              </p>
            </div>

            {err && <div className="alert alert-error" style={{ marginBottom: 0 }}>{err}</div>}

            <div style={{ padding: 14, borderRadius: 10, background: '#f9fafb', border: '1px solid #e5e7eb', display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <User size={15} color="#624461" />
                <span>Learner: <strong>{lesson.learnerName}</strong></span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <ShieldCheck size={15} color="#2fa86e" />
                <span>Instructor: <strong>{lesson.instructorName}</strong></span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <CarFront size={15} color="#3b76c2" />
                <span>Vehicle: <strong>{lesson.vehicleCode} · {lesson.vehicleName}</strong></span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <Clock size={15} color="#a16207" />
                <span>Slot: <strong>{formatDateTime(lesson.startTime)} ({lesson.durationMin} min)</strong></span>
              </div>
            </div>

            {lesson.status === 'CANCELLED' ? (
              <div className="alert alert-error" style={{ marginBottom: 0 }}>This lesson was cancelled.</div>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={confirming}
                onClick={confirmCheckIn}
                style={{ justifyContent: 'center', padding: '12px 16px', fontSize: 14.5 }}
              >
                <CheckCircle2 size={16} />
                {confirming ? 'Verifying Check-In...' : 'Confirm Presence & Start Lesson'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
