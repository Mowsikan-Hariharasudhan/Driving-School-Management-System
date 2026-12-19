import { useEffect, useRef, useState } from 'react';
import { UserPlus, RotateCcw } from 'lucide-react';
import { api, apiRequest } from '../services/api';

const COV_OPTIONS = [
  { code: 'MCWOG', label: 'MCWOG (Two-Wheeler Without Gear)' },
  { code: 'MCWG', label: 'MCWG (Two-Wheeler With Gear)' },
  { code: 'LMV', label: 'LMV (Light Motor Vehicle / Car)' },
  { code: 'LMV-TR', label: 'LMV-TR (Light Transport Vehicle)' },
  { code: 'HMV', label: 'HMV (Heavy Motor Vehicle)' },
];

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const QUALIFICATIONS = [
  'Below 10th',
  '10th / SSLC',
  '12th / HSC',
  'Diploma / ITI',
  'Graduate',
  'Post Graduate',
  'Other',
];

const INITIAL_FORM = {
  firstName: '',
  middleName: '',
  lastName: '',
  dob: '',
  age: '',
  guardianName: '',
  mobileNumber: '',
  email: '',
  password: '',
  classOfVehicles: [],
  aadharNumber: '',
  gender: 'MALE',
  educationalQualification: '12th / HSC',
  bloodGroup: 'O+',
  houseDoorFlatNo: '',
  streetLocalityPoliceStation: '',
  locationLandmark: '',
  villageTown: '',
  subDistTalukMandal: '',
  district: '',
  state: '',
  pinCode: '',
  isActive: true,
};

function calculateAge(dobString) {
  if (!dobString) return '';
  const dob = new Date(dobString);
  if (Number.isNaN(dob.getTime())) return '';
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age >= 0 ? String(age) : '';
}

export default function CreateLearnerPage() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createdLearner, setCreatedLearner] = useState(null);
  const [pinStatus, setPinStatus] = useState({ state: 'idle', message: '' });
  const [villageOptions, setVillageOptions] = useState([]);
  const [blockOptions, setBlockOptions] = useState([]);
  const [postOffices, setPostOffices] = useState([]);
  const [customVillage, setCustomVillage] = useState(false);
  const pinCacheRef = useRef(new Map());

  function applyPinData(pin, info) {
    const villages = info.villages || [];
    const blocks = info.blocks || (info.subDistTalukMandal ? [info.subDistTalukMandal] : []);
    setVillageOptions(villages);
    setBlockOptions(blocks);
    setPostOffices(info.postOffices || []);
    setCustomVillage(false);
    setForm((prev) => ({
      ...prev,
      district: info.district || '',
      state: info.state || '',
      subDistTalukMandal: blocks[0] || '',
      villageTown: villages[0] || '',
    }));
    setPinStatus({
      state: 'success',
      message: `${info.district}, ${info.state} (${villages.length} area${villages.length === 1 ? '' : 's'})`,
    });
  }

  useEffect(() => {
    if (!/^\d{6}$/.test(form.pinCode)) {
      setPinStatus({ state: 'idle', message: '' });
      setVillageOptions([]);
      setBlockOptions([]);
      setPostOffices([]);
      setCustomVillage(false);
      return;
    }

    const cached = pinCacheRef.current.get(form.pinCode);
    if (cached) {
      applyPinData(form.pinCode, cached);
      return;
    }

    const controller = new AbortController();
    setPinStatus({ state: 'loading', message: 'Fetching address...' });

    apiRequest(`/address/pincode/${form.pinCode}`, { signal: controller.signal })
      .then((res) => {
        pinCacheRef.current.set(form.pinCode, res.data);
        applyPinData(form.pinCode, res.data);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setVillageOptions([]);
        setBlockOptions([]);
        setPostOffices([]);
        setPinStatus({ state: 'error', message: err.message || 'PIN code lookup failed' });
      });

    return () => controller.abort();
  }, [form.pinCode]);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function handleDobChange(value) {
    setForm((prev) => ({
      ...prev,
      dob: value,
      age: calculateAge(value),
    }));
  }

  function toggleCov(code) {
    setForm((prev) => {
      const exists = prev.classOfVehicles.includes(code);
      return {
        ...prev,
        classOfVehicles: exists
          ? prev.classOfVehicles.filter((c) => c !== code)
          : [...prev.classOfVehicles, code],
      };
    });
  }

  function handleVillageSelect(value) {
    if (value === '__custom__') {
      setCustomVillage(true);
      updateField('villageTown', '');
      return;
    }
    const matched = postOffices.find((po) => po.name === value);
    setForm((prev) => ({
      ...prev,
      villageTown: value,
      ...(matched
        ? {
            subDistTalukMandal: matched.block || prev.subDistTalukMandal,
            district: matched.district || prev.district,
            state: matched.state || prev.state,
          }
        : {}),
    }));
  }

  function handleReset() {
    setForm(INITIAL_FORM);
    setError('');
    setCreatedLearner(null);
    setPinStatus({ state: 'idle', message: '' });
    setVillageOptions([]);
    setBlockOptions([]);
    setPostOffices([]);
    setCustomVillage(false);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setCreatedLearner(null);

    if (form.classOfVehicles.length === 0) {
      setError('Please select at least one Class of Vehicle (COV).');
      return;
    }

    setBusy(true);
    try {
      const payload = {
        ...form,
        age: Number(form.age),
        middleName: form.middleName.trim() || null,
        locationLandmark: form.locationLandmark.trim() || null,
      };
      const res = await api.post('/learners', payload);
      setCreatedLearner(res.data);
      setForm(INITIAL_FORM);
    } catch (err) {
      setError(err.message || 'Failed to create learner.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ maxWidth: 920, margin: '0 auto' }}>
      <div className="control-bar">
        <div className="page-title-row">
          <UserPlus size={20} color="#624461" />
          <h1 className="page-title">Create Learner</h1>
        </div>
        <div className="control-actions">
          <button type="button" className="btn" onClick={handleReset} disabled={busy}>
            <RotateCcw size={14} /> Reset
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {busy && (
        <div className="user-card" style={{ marginBottom: 14 }} aria-busy="true" aria-label="Creating learner">
          <div className="user-card-header">
            <div className="user-card-identity">
              <div className="skeleton skeleton-avatar" />
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 160 }}>
                <div className="skeleton skeleton-title" />
                <div className="skeleton skeleton-line" style={{ width: '40%' }} />
              </div>
            </div>
            <div className="skeleton skeleton-badge" />
          </div>
          <div className="user-card-meta" style={{ gap: 8 }}>
            <div className="skeleton skeleton-line" style={{ width: '75%' }} />
            <div className="skeleton skeleton-line" style={{ width: '58%' }} />
          </div>
        </div>
      )}

      {!busy && createdLearner && (
        <div className="user-card user-card-highlight" style={{ marginBottom: 14 }}>
          <div className="user-card-header">
            <div className="user-card-identity">
              <span className="user-card-avatar">
                {(createdLearner.name || 'L').split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()}
              </span>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14.5, color: '#1f2937' }}>{createdLearner.name}</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>
                  {createdLearner.learnerProfile?.learnerCode} · ID: <code>{createdLearner.learnerProfile?.id}</code>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span className="badge badge-purple">{createdLearner.role}</span>
              <span className="badge badge-green">CREATED</span>
            </div>
          </div>
          <div className="user-card-meta">
            <div>
              <strong>Contact:</strong> {createdLearner.learnerProfile?.mobileNumber} · {createdLearner.email}
            </div>
            <div>
              <strong>COV:</strong> {(createdLearner.learnerProfile?.classOfVehicles || []).join(', ')} ·{' '}
              <strong>Age:</strong> {createdLearner.learnerProfile?.age} ·{' '}
              <strong>Blood Group:</strong> {createdLearner.learnerProfile?.bloodGroup}
            </div>
            <div>
              <strong>Address:</strong>{' '}
              {createdLearner.learnerProfile?.villageTown}, {createdLearner.learnerProfile?.district},{' '}
              {createdLearner.learnerProfile?.state} - {createdLearner.learnerProfile?.pinCode}
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} autoComplete="off" className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 22 }}>
        {/* Personal Details */}
        <section>
          <h2 style={{ fontSize: 14, fontWeight: 700, color: '#1f2937', marginBottom: 12, paddingBottom: 8, borderBottom: '1px solid #f0f1f4' }}>
            Personal Details
          </h2>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="firstName">First Name *</label>
              <input
                id="firstName"
                value={form.firstName}
                onChange={(e) => updateField('firstName', e.target.value)}
                required
                placeholder="First name"
              />
            </div>

            <div className="field">
              <label htmlFor="middleName">Middle Name</label>
              <input
                id="middleName"
                value={form.middleName}
                onChange={(e) => updateField('middleName', e.target.value)}
                placeholder="Middle name (optional)"
              />
            </div>

            <div className="field">
              <label htmlFor="lastName">Last Name *</label>
              <input
                id="lastName"
                value={form.lastName}
                onChange={(e) => updateField('lastName', e.target.value)}
                required
                placeholder="Last name"
              />
            </div>

            <div className="field">
              <label htmlFor="guardianName">Son / Wife / Daughter of *</label>
              <input
                id="guardianName"
                value={form.guardianName}
                onChange={(e) => updateField('guardianName', e.target.value)}
                required
                placeholder="Father / Husband / Guardian name"
              />
            </div>

            <div className="field">
              <label htmlFor="dob">Date of Birth (DOB) *</label>
              <input
                id="dob"
                type="date"
                value={form.dob}
                onChange={(e) => handleDobChange(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="age">Age *</label>
              <input
                id="age"
                type="number"
                min={1}
                max={120}
                value={form.age}
                onChange={(e) => updateField('age', e.target.value)}
                required
                placeholder="Auto-calculated from DOB"
              />
            </div>

            <div className="field">
              <label htmlFor="gender">Gender *</label>
              <select id="gender" value={form.gender} onChange={(e) => updateField('gender', e.target.value)} required>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="bloodGroup">Blood Group *</label>
              <select id="bloodGroup" value={form.bloodGroup} onChange={(e) => updateField('bloodGroup', e.target.value)} required>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="educationalQualification">Educational Qualification *</label>
              <select
                id="educationalQualification"
                value={form.educationalQualification}
                onChange={(e) => updateField('educationalQualification', e.target.value)}
                required
              >
                {QUALIFICATIONS.map((q) => (
                  <option key={q} value={q}>{q}</option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="aadharNumber">Aadhar Card Number *</label>
              <input
                id="aadharNumber"
                value={form.aadharNumber}
                onChange={(e) => updateField('aadharNumber', e.target.value.replace(/\D/g, '').slice(0, 12))}
                required
                pattern="\d{12}"
                title="Enter 12-digit Aadhar Card number"
                placeholder="12-digit Aadhar number"
              />
            </div>

            <div className="field">
              <label htmlFor="mobileNumber">Mobile Number *</label>
              <input
                id="mobileNumber"
                value={form.mobileNumber}
                onChange={(e) => updateField('mobileNumber', e.target.value.replace(/\D/g, '').slice(0, 10))}
                required
                pattern="\d{10}"
                title="Enter 10-digit mobile number"
                placeholder="10-digit mobile number"
              />
            </div>
          </div>

          <div className="field" style={{ marginTop: 14 }}>
            <label>Class of Vehicles (COV) *</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, paddingTop: 4 }}>
              {COV_OPTIONS.map((cov) => (
                <label
                  key={cov.code}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12.5,
                    fontWeight: 500,
                    color: '#374151',
                    background: '#f9fafb',
                    border: '1px solid #e5e7eb',
                    borderRadius: 6,
                    padding: '6px 10px',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={form.classOfVehicles.includes(cov.code)}
                    onChange={() => toggleCov(cov.code)}
                  />
                  <span>{cov.label}</span>
                </label>
              ))}
            </div>
          </div>
        </section>

        {/* Address Details */}
        <section>
          <h2 style={{ fontSize: 14, fontWeight: 700, color: '#1f2937', marginBottom: 12, paddingBottom: 8, borderBottom: '1px solid #f0f1f4' }}>
            Address Details
          </h2>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="pinCode">Pin Code * (Auto-fills Address)</label>
              <input
                id="pinCode"
                name="pinCode"
                autoComplete="off"
                inputMode="numeric"
                value={form.pinCode}
                onChange={(e) => updateField('pinCode', e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
                pattern="\d{6}"
                title="Enter 6-digit Pin Code"
                placeholder="Enter 6-digit Pin Code (e.g. 411038)"
              />
              {pinStatus.state === 'loading' ? (
                <div className="skeleton skeleton-line" style={{ width: '65%', height: 10, marginTop: 4 }} />
              ) : pinStatus.message ? (
                <small
                  style={{
                    fontSize: 11.5,
                    color:
                      pinStatus.state === 'error'
                        ? '#b91c1c'
                        : pinStatus.state === 'success'
                          ? '#166534'
                          : '#6b7280',
                  }}
                >
                  {pinStatus.message}
                </small>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor="houseDoorFlatNo">House / Door / Flat No *</label>
              <input
                id="houseDoorFlatNo"
                name="houseDoorFlatNo"
                autoComplete="off"
                value={form.houseDoorFlatNo}
                onChange={(e) => updateField('houseDoorFlatNo', e.target.value)}
                required
                placeholder="e.g. Flat 302, Sai Residency"
              />
            </div>

            <div className="field">
              <label htmlFor="streetLocalityPoliceStation">Street / Locality / Police Station *</label>
              <input
                id="streetLocalityPoliceStation"
                name="streetLocalityPoliceStation"
                autoComplete="off"
                value={form.streetLocalityPoliceStation}
                onChange={(e) => updateField('streetLocalityPoliceStation', e.target.value)}
                required
                placeholder="e.g. MG Road, Camp PS"
              />
            </div>

            <div className="field">
              <label htmlFor="locationLandmark">Location / Landmark</label>
              <input
                id="locationLandmark"
                name="locationLandmark"
                autoComplete="off"
                value={form.locationLandmark}
                onChange={(e) => updateField('locationLandmark', e.target.value)}
                placeholder="e.g. Near City Mall"
              />
            </div>

            <div className="field">
              <label htmlFor="villageTown">Village / Town *</label>
              {villageOptions.length > 0 && !customVillage ? (
                <select
                  id="villageTown"
                  value={form.villageTown}
                  onChange={(e) => handleVillageSelect(e.target.value)}
                  required
                >
                  {villageOptions.map((v) => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                  <option value="__custom__">Other (Enter manually)</option>
                </select>
              ) : (
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    id="villageTown"
                    name="villageTown"
                    autoComplete="off"
                    value={form.villageTown}
                    onChange={(e) => updateField('villageTown', e.target.value)}
                    required
                    placeholder="Enter Village / Town"
                    style={{ flex: 1 }}
                  />
                  {villageOptions.length > 0 && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        setCustomVillage(false);
                        handleVillageSelect(villageOptions[0]);
                      }}
                    >
                      List
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="field">
              <label htmlFor="subDistTalukMandal">SubDist / Taluk / Mandal *</label>
              {blockOptions.length > 1 ? (
                <select
                  id="subDistTalukMandal"
                  value={form.subDistTalukMandal}
                  onChange={(e) => updateField('subDistTalukMandal', e.target.value)}
                  required
                >
                  {blockOptions.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              ) : (
                <input
                  id="subDistTalukMandal"
                  name="subDistTalukMandal"
                  autoComplete="off"
                  value={form.subDistTalukMandal}
                  onChange={(e) => updateField('subDistTalukMandal', e.target.value)}
                  required
                  placeholder="e.g. Haveli"
                />
              )}
            </div>

            <div className="field">
              <label htmlFor="district">District *</label>
              <input
                id="district"
                name="district"
                autoComplete="off"
                value={form.district}
                onChange={(e) => updateField('district', e.target.value)}
                required
                placeholder="e.g. Pune"
              />
            </div>

            <div className="field">
              <label htmlFor="state">State *</label>
              <input
                id="state"
                name="state"
                autoComplete="off"
                value={form.state}
                onChange={(e) => updateField('state', e.target.value)}
                required
                placeholder="e.g. Maharashtra"
              />
            </div>
          </div>
        </section>

        {/* Account Details */}
        <section>
          <h2 style={{ fontSize: 14, fontWeight: 700, color: '#1f2937', marginBottom: 12, paddingBottom: 8, borderBottom: '1px solid #f0f1f4' }}>
            Account Credentials
          </h2>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="email">Email *</label>
              <input
                id="email"
                type="email"
                value={form.email}
                onChange={(e) => updateField('email', e.target.value)}
                required
                placeholder="learner@example.com"
              />
            </div>

            <div className="field">
              <label htmlFor="password">Password *</label>
              <input
                id="password"
                type="password"
                value={form.password}
                onChange={(e) => updateField('password', e.target.value)}
                required
                minLength={6}
                placeholder="Minimum 6 characters"
              />
            </div>

            <div className="field">
              <label>User Role</label>
              <input value="LEARNER" readOnly disabled style={{ background: '#f4f5f7', color: '#6b7280' }} />
            </div>

            <div className="field" style={{ justifyContent: 'flex-end', paddingBottom: 6 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 500 }}>
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => updateField('isActive', e.target.checked)}
                />
                Account Active
              </label>
            </div>
          </div>
        </section>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 8, borderTop: '1px solid #f0f1f4' }}>
          <button type="button" className="btn" onClick={handleReset} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <UserPlus size={14} />
            {busy ? 'Creating...' : 'Create Learner'}
          </button>
        </div>
      </form>
    </div>
  );
}
