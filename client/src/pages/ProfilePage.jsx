import { useEffect, useState } from 'react';
import {
  UserCircle2,
  Save,
  Lock,
  ShieldCheck,
  CarFront,
  GraduationCap,
  Users,
} from 'lucide-react';
import { api, formatDate, formatINR } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import ProgressBar from '../components/ProgressBar';
import { ProfileSkeleton } from '../components/SkeletonLoader';

function formatHour(h) {
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:00 ${suffix}`;
}

export default function ProfilePage() {
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ name: '', phone: '', pickupAddress: '', prefersWomanInstructor: false });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [changingPw, setChangingPw] = useState(false);

  async function load() {
    const res = await api.get('/auth/profile');
    const p = res.data;
    setProfile(p);
    setForm({
      name: p.name || '',
      phone: p.phone || '',
      pickupAddress: p.learnerProfile?.pickupAddress || '',
      prefersWomanInstructor: Boolean(p.learnerProfile?.prefersWomanInstructor),
    });
  }

  useEffect(() => {
    load().catch((e) => setErr(e.message));
  }, []);

  async function handleSaveProfile(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        phone: form.phone,
        ...(profile?.learnerProfile
          ? { pickupAddress: form.pickupAddress, prefersWomanInstructor: form.prefersWomanInstructor }
          : {}),
      };
      const res = await api.put('/auth/profile', payload);
      setProfile(res.data);
      setMsg('Profile updated successfully.');
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setPwErr('');
    setPwMsg('');
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwErr('New password and confirm password do not match.');
      return;
    }
    setChangingPw(true);
    try {
      const res = await api.post('/auth/change-password', {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      setPwMsg(res.message || 'Password changed successfully.');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (e2) {
      setPwErr(e2.message);
    } finally {
      setChangingPw(false);
    }
  }

  if (!profile && !err) return <ProfileSkeleton />;
  if (!profile) return <div className="alert alert-error">{err}</div>;

  const initials = (profile.name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const lp = profile.learnerProfile;
  const ip = profile.instructorProfile;
  const linked = profile.linkedLearners || [];
  const activeEnr = lp?.enrollments?.[0];
  const latestLic = lp?.licenceRecords?.[0];

  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row">
          <UserCircle2 size={20} color="#624461" />
          <h1 className="page-title">My Profile</h1>
        </div>
        <span className="badge badge-purple">{profile.role} · {profile.subRole}</span>
      </div>

      {/* Hero Banner Card */}
      <div
        className="card"
        style={{
          marginBottom: 14,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 58,
              height: 58,
              borderRadius: '99px',
              background: '#624461',
              color: '#fff',
              fontWeight: 700,
              fontSize: 20,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {initials}
          </div>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#1f2937' }}>{profile.name}</div>
            <div style={{ fontSize: 12.5, color: '#6b7280', marginTop: 2 }}>
              {profile.email} · {profile.phone}
            </div>
            <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
              <span className="badge badge-purple">{profile.role} · {profile.subRole}</span>
              <span className={profile.isActive ? 'badge badge-green' : 'badge badge-red'}>
                {profile.isActive ? 'ACTIVE' : 'INACTIVE'}
              </span>
              {lp && <span className="badge badge-blue">{lp.learnerCode}</span>}
              {ip && <span className="badge badge-blue">{ip.employeeCode}</span>}
            </div>
          </div>
        </div>
        <div style={{ textAlign: 'right', fontSize: 12, color: '#7c8594' }}>
          <div>Member Since</div>
          <strong style={{ color: '#374151' }}>{formatDate(profile.createdAt)}</strong>
        </div>
      </div>

      <div className="grid-2">
        {/* Left Column: Editable Personal Info + Role Details */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Personal Information</h2>
            </div>

            {err && <div className="alert alert-error">{err}</div>}
            {msg && <div className="alert alert-success">{msg}</div>}

            <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-grid">
                <div className="field">
                  <label>Full Name</label>
                  <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div className="field">
                  <label>Phone Number</label>
                  <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div className="field">
                  <label>Email Address (Read-only)</label>
                  <input value={profile.email} disabled style={{ background: '#f4f5f7', color: '#6b7280' }} />
                </div>
                <div className="field">
                  <label>Account Category</label>
                  <input value={`${profile.role} · ${profile.subRole}`} disabled style={{ background: '#f4f5f7', color: '#6b7280' }} />
                </div>
              </div>

              {lp && (
                <>
                  <div className="field">
                    <label>Pickup Address</label>
                    <input
                      placeholder="Area, Pune"
                      value={form.pickupAddress}
                      onChange={(e) => setForm({ ...form, pickupAddress: e.target.value })}
                    />
                  </div>
                  <label style={{ fontSize: 12.5, color: '#4b5563', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="checkbox"
                      checked={form.prefersWomanInstructor}
                      onChange={(e) => setForm({ ...form, prefersWomanInstructor: e.target.checked })}
                    />
                    Prefer a woman instructor
                  </label>
                </>
              )}

              <div>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  <Save size={14} /> {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>

          {/* Role-Specific Profile Details */}
          {lp && (
            <div className="card">
              <div className="card-header">
                <h2 className="card-title"><GraduationCap size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />Learner Details</h2>
                {latestLic && <StatusBadge status={latestLic.stage} />}
              </div>
              <div className="summary-row"><span>Learner Code</span><strong>{lp.learnerCode}</strong></div>
              {activeEnr && (
                <>
                  <div className="summary-row"><span>Active Course</span><strong>{activeEnr.course.name}</strong></div>
                  <div className="summary-row">
                    <span>Lesson Balance</span>
                    <strong>{activeEnr.remainingLessons} left of {activeEnr.totalLessons}</strong>
                  </div>
                  <div style={{ padding: '8px 0', borderBottom: '1px solid #f0f1f4' }}>
                    <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 4 }}>Course Progress</div>
                    <ProgressBar value={Math.round(((activeEnr.totalLessons - activeEnr.remainingLessons) / Math.max(1, activeEnr.totalLessons)) * 100)} />
                  </div>
                </>
              )}
              <div className="summary-row"><span>LL Readiness Score</span><strong>{lp.testReadinessScore}%</strong></div>
              <div className="summary-row"><span>Documents Verified</span><strong>{lp.documentsVerified ? 'Yes' : 'Pending'}</strong></div>
              {lp.bloodGroup && <div className="summary-row"><span>Blood Group</span><strong>{lp.bloodGroup}</strong></div>}
              {lp.dob && <div className="summary-row"><span>Date of Birth</span><strong>{formatDate(lp.dob)} ({lp.age} yrs)</strong></div>}
              {lp.aadharMasked && <div className="summary-row"><span>Aadhaar (Masked)</span><strong>{lp.aadharMasked}</strong></div>}
              {lp.district && <div className="summary-row"><span>Location</span><strong>{[lp.villageTown, lp.district, lp.state, lp.pinCode].filter(Boolean).join(', ')}</strong></div>}
            </div>
          )}

          {ip && (
            <div className="card">
              <div className="card-header">
                <h2 className="card-title"><CarFront size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />Instructor Details</h2>
                <StatusBadge status={ip.isActive ? 'ACTIVE' : 'CANCELLED'} />
              </div>
              <div className="summary-row"><span>Employee Code</span><strong>{ip.employeeCode}</strong></div>
              <div className="summary-row"><span>Shift</span><strong>{ip.shift} ({formatHour(ip.shiftStartHour)} – {formatHour(ip.shiftEndHour)})</strong></div>
              <div className="summary-row"><span>Specializations</span><strong>{[ip.canTeachCar ? 'Car' : null, ip.canTeachScooter ? 'Scooter' : null].filter(Boolean).join(' & ') || '—'}</strong></div>
              <div className="summary-row"><span>Hourly Pay Rate</span><strong>{formatINR(ip.hourlyRate)} / hr</strong></div>
              <div className="summary-row"><span>Assigned Lessons</span><strong>{ip._count?.lessons ?? 0}</strong></div>
              <div className="summary-row"><span>Leave Requests</span><strong>{ip._count?.leaveRequests ?? 0}</strong></div>
            </div>
          )}

          {profile.subRole === 'PARENT' && (
            <div className="card">
              <div className="card-header">
                <h2 className="card-title"><Users size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />Linked Learner(s)</h2>
              </div>
              {linked.length === 0 ? (
                <div style={{ fontSize: 12.5, color: '#7c8594' }}>No learners linked to this parent account yet.</div>
              ) : (
                linked.map((child) => {
                  const ce = child.enrollments?.[0];
                  return (
                    <div key={child.id} className="summary-row">
                      <span>
                        <strong>{child.user.name}</strong> ({child.learnerCode})
                        {ce && <div style={{ fontSize: 11.5, color: '#7c8594' }}>{ce.course.name} · {ce.remainingLessons}/{ce.totalLessons} left</div>}
                      </span>
                      <span className="badge badge-green">Readiness {child.testReadinessScore}%</span>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {!lp && !ip && profile.subRole !== 'PARENT' && (
            <div className="card">
              <div className="card-header">
                <h2 className="card-title"><ShieldCheck size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />Access &amp; Permissions</h2>
              </div>
              <div className="summary-row"><span>Role Category</span><strong>{profile.role}</strong></div>
              <div className="summary-row"><span>Sub-Role</span><strong>{profile.subRole}</strong></div>
              <div className="summary-row">
                <span>Access Scope</span>
                <strong>
                  {profile.role === 'ADMIN'
                    ? 'Full ERP Administration'
                    : profile.subRole === 'HR'
                      ? 'Leave Approval & Staff Management'
                      : 'Operations, Scheduling, Fleet & Billing'}
                </strong>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Security / Change Password */}
        <div>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title"><Lock size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />Change Password</h2>
            </div>

            {pwErr && <div className="alert alert-error">{pwErr}</div>}
            {pwMsg && <div className="alert alert-success">{pwMsg}</div>}

            <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="field">
                <label>Current Password</label>
                <input
                  type="password"
                  required
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                />
              </div>
              <div className="field">
                <label>New Password</label>
                <input
                  type="password"
                  minLength={6}
                  required
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Confirm New Password</label>
                <input
                  type="password"
                  minLength={6}
                  required
                  value={pwForm.confirmPassword}
                  onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                />
              </div>
              <div>
                <button type="submit" className="btn btn-primary" disabled={changingPw}>
                  <Lock size={14} /> {changingPw ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
