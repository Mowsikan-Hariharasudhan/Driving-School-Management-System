import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CarFront, CheckCircle2, AlertTriangle, Bike, Send } from 'lucide-react';
import { SkeletonBlock } from '../components/SkeletonLoader';

export default function CallerFormPage() {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState('');
  const [enquiry, setEnquiry] = useState(null);
  const [courses, setCourses] = useState([]);
  const [done, setDone] = useState(null);

  const [form, setForm] = useState({
    name: '',
    email: '',
    vehicleType: 'CAR',
    courseId: '',
    pickupAddress: '',
    hasLearnerLicence: false,
    prefersWomanInstructor: false,
    wantsTrialLesson: false,
    trialScheduledAt: '',
    notes: '',
  });

  useEffect(() => {
    let active = true;
    fetch(`/api/enquiries/public/${encodeURIComponent(token)}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.message || 'Unable to load form.');
        return d.data;
      })
      .then((d) => {
        if (!active) return;
        setEnquiry(d.enquiry);
        setCourses(d.courses || []);
        const defaultCourse =
          d.enquiry.courseId ||
          (d.courses || []).find((c) => c.vehicleType === d.enquiry.vehicleType)?.id ||
          d.courses?.[0]?.id ||
          '';
        setForm({
          name: d.enquiry.isIncomingPlaceholder ? '' : d.enquiry.name || '',
          email: d.enquiry.email || '',
          vehicleType: d.enquiry.vehicleType || 'CAR',
          courseId: defaultCourse,
          pickupAddress: d.enquiry.pickupAddress || '',
          hasLearnerLicence: Boolean(d.enquiry.hasLearnerLicence),
          prefersWomanInstructor: Boolean(d.enquiry.prefersWomanInstructor),
          wantsTrialLesson: Boolean(d.enquiry.wantsTrialLesson),
          trialScheduledAt: '',
          notes: '',
        });
      })
      .catch((e) => { if (active) setErr(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);

  async function handleSubmit(e) {
    e.preventDefault();
    setErr('');
    setSubmitting(true);
    try {
      const r = await fetch(`/api/enquiries/public/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || 'Could not save your preferences.');
      setDone(d.data);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="public-help-shell">
      <header className="public-help-topbar">
        <span className="brand-wordmark" style={{ fontSize: 18 }}>
          first<span className="brand-gear">gear</span>
        </span>
        <span className="badge" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff' }}>
          Quick Enquiry Form
        </span>
      </header>

      <div style={{ maxWidth: 560, margin: '0 auto', padding: '22px 14px 48px' }}>
        {loading ? (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <SkeletonBlock width="60%" height={22} />
            <SkeletonBlock width="85%" height={12} />
            <SkeletonBlock height={40} />
            <SkeletonBlock height={40} />
            <SkeletonBlock height={44} />
          </div>
        ) : done ? (
          <div className="card" style={{ textAlign: 'center', padding: '32px 22px' }}>
            <div style={{ width: 58, height: 58, borderRadius: 99, background: '#e3f5ec', color: '#1d7e4e', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px' }}>
              <CheckCircle2 size={30} />
            </div>
            <h1 style={{ fontSize: 21, fontWeight: 700, color: '#1f2937' }}>Thank you, {done.name}!</h1>
            <p style={{ color: '#4b5563', fontSize: 13.5, marginTop: 8, lineHeight: 1.5 }}>
              Your driving preferences have been received by <strong>FirstGear Driving School</strong>. Our team will confirm your schedule shortly.
            </p>
            <div style={{ marginTop: 18, padding: 14, borderRadius: 10, background: '#f9fafb', border: '1px solid #e5e7eb', textAlign: 'left', fontSize: 13 }}>
              <div className="summary-row"><span>Reference</span><strong>{done.referenceNo}</strong></div>
              <div className="summary-row"><span>Vehicle</span><strong>{done.vehicleType}</strong></div>
              <div className="summary-row"><span>Course</span><strong>{done.courseName}</strong></div>
            </div>
          </div>
        ) : err && !enquiry ? (
          <div className="card" style={{ textAlign: 'center', padding: '32px 22px' }}>
            <div className="state-icon-badge danger"><AlertTriangle size={26} /></div>
            <h1 style={{ fontSize: 19, fontWeight: 700 }}>Link unavailable</h1>
            <p style={{ color: '#4b5563', marginTop: 6 }}>{err}</p>
          </div>
        ) : (
          <form className="card" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <span className="badge badge-purple" style={{ marginBottom: 6 }}>Ref {enquiry.referenceNo}</span>
              <h1 style={{ fontSize: 20, fontWeight: 700, color: '#1f2937' }}>Complete Your Driving Enquiry</h1>
              <p style={{ fontSize: 12.5, color: '#6b7280', marginTop: 3 }}>
                Thanks for calling FirstGear! Confirm your details below in 15 seconds — phone <strong>{enquiry.phone}</strong>.
              </p>
            </div>

            {err && <div className="alert alert-error" style={{ marginBottom: 0 }}>{err}</div>}

            <div className="field">
              <label>Your Full Name *</label>
              <input
                required
                placeholder="Enter your name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>

            <div className="field">
              <label>What do you want to learn? *</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <button
                  type="button"
                  className={`btn${form.vehicleType === 'CAR' ? ' btn-primary' : ''}`}
                  style={{ justifyContent: 'center', padding: '10px 12px' }}
                  onClick={() => setForm({ ...form, vehicleType: 'CAR' })}
                >
                  <CarFront size={16} /> Car
                </button>
                <button
                  type="button"
                  className={`btn${form.vehicleType === 'SCOOTER' ? ' btn-primary' : ''}`}
                  style={{ justifyContent: 'center', padding: '10px 12px' }}
                  onClick={() => setForm({ ...form, vehicleType: 'SCOOTER' })}
                >
                  <Bike size={16} /> Scooter / 2W
                </button>
              </div>
            </div>

            <div className="field">
              <label>Select Course *</label>
              <select
                required
                value={form.courseId}
                onChange={(e) => setForm({ ...form, courseId: e.target.value })}
              >
                <option value="">Choose a course...</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — ₹{(Number(c.baseFee) + Number(c.govtFee)).toLocaleString('en-IN')} ({c.totalLessons} lessons)
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Pickup Address (Optional)</label>
              <input
                placeholder="Area / Landmark for home pickup"
                value={form.pickupAddress}
                onChange={(e) => setForm({ ...form, pickupAddress: e.target.value })}
              />
            </div>

            <div className="field">
              <label>Email (Optional, for receipts)</label>
              <input
                type="email"
                placeholder="you@example.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 9, fontSize: 13, padding: '10px 12px', background: '#f9fafb', borderRadius: 9, border: '1px solid #e5e7eb' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input type="checkbox" checked={form.hasLearnerLicence} onChange={(e) => setForm({ ...form, hasLearnerLicence: e.target.checked })} />
                I already have a Learner&apos;s Licence (LL)
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input type="checkbox" checked={form.prefersWomanInstructor} onChange={(e) => setForm({ ...form, prefersWomanInstructor: e.target.checked })} />
                I prefer a woman instructor
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input type="checkbox" checked={form.wantsTrialLesson} onChange={(e) => setForm({ ...form, wantsTrialLesson: e.target.checked })} />
                I would like a trial lesson first
              </label>
            </div>

            {form.wantsTrialLesson && (
              <div className="field">
                <label>Preferred Trial Date &amp; Time</label>
                <input
                  type="datetime-local"
                  value={form.trialScheduledAt}
                  onChange={(e) => setForm({ ...form, trialScheduledAt: e.target.value })}
                />
              </div>
            )}

            <div className="field">
              <label>Any Note (Optional)</label>
              <textarea
                rows={2}
                placeholder="Preferred morning/evening batch, questions..."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={submitting} style={{ justifyContent: 'center', padding: '11px 14px', fontSize: 14 }}>
              <Send size={14} /> {submitting ? 'Submitting...' : 'Submit My Preferences'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
