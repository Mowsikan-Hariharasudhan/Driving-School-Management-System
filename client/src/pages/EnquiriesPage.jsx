import { useEffect, useState } from 'react';
import { Plus, Search, ArrowRightCircle } from 'lucide-react';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

export default function EnquiriesPage() {
  const [enquiries, setEnquiries] = useState([]);
  const [courses, setCourses] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [converting, setConverting] = useState(null);

  const [form, setForm] = useState({
    name: '', phone: '', email: '', source: 'CALL', vehicleType: 'CAR',
    courseId: '', pickupAddress: '', hasLearnerLicence: false,
    prefersWomanInstructor: false, wantsTrialLesson: false, trialScheduledAt: '', notes: '',
  });
  const [convForm, setConvForm] = useState({
    courseId: '', idProofRef: '', addressProofRef: '',
    photoRef: '', enrollmentSigned: false,
  });

  async function load() {
    const [eRes, cRes] = await Promise.all([api.get('/enquiries'), api.get('/courses')]);
    setEnquiries(eRes.data);
    setCourses(cRes.data);
  }

  useEffect(() => { load().catch((e) => setErr(e.message)); }, []);

  async function handleCreate(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      await api.post('/enquiries', form);
      setMsg('Enquiry logged successfully.');
      setShowCreate(false);
      setForm({ name: '', phone: '', email: '', source: 'CALL', vehicleType: 'CAR', courseId: '', pickupAddress: '', hasLearnerLicence: false, prefersWomanInstructor: false, wantsTrialLesson: false, notes: '' });
      load();
    } catch (e2) { setErr(e2.message); }
  }

  async function handleConvert(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      const res = await api.post(`/enquiries/${converting.id}/convert`, convForm);
      setMsg(`Converted ${converting.name} → ${res.data.user.learnerProfile.learnerCode} & invoice ${res.data.invoice.invoiceNo} generated!`);
      setConverting(null);
      load();
    } catch (e2) { setErr(e2.message); }
  }

  const filtered = enquiries.filter((q) => {
    const matchesStatus = statusFilter === 'ALL' || q.status === statusFilter;
    const matchesSearch = !search || q.name.toLowerCase().includes(search.toLowerCase()) || q.phone.includes(search) || q.referenceNo.toLowerCase().includes(search.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const statusCounts = {
    ALL: enquiries.length,
    NEW: enquiries.filter((q) => q.status === 'NEW').length,
    TRIAL_SCHEDULED: enquiries.filter((q) => q.status === 'TRIAL_SCHEDULED').length,
    CONVERTED: enquiries.filter((q) => q.status === 'CONVERTED').length,
  };

  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row"><h1 className="page-title">Enquiries & Enrollment</h1></div>
        <div className="control-actions">
          <div className="search-box">
            <Search size={14} color="#9ca3af" />
            <input placeholder="Search name, phone, ref..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <button className="btn btn-primary" onClick={() => setShowCreate(true)}><Plus size={14} /> New Enquiry</button>
        </div>
      </div>

      {/* Live Pipeline Status Tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        {[
          { key: 'ALL', label: 'All Enquiries' },
          { key: 'NEW', label: 'New' },
          { key: 'TRIAL_SCHEDULED', label: 'Trial Scheduled' },
          { key: 'CONVERTED', label: 'Converted' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`btn btn-sm${statusFilter === tab.key ? ' btn-primary' : ''}`}
            onClick={() => setStatusFilter(tab.key)}
          >
            {tab.label} ({statusCounts[tab.key]})
          </button>
        ))}
      </div>

      {err && <div className="alert alert-error">{err}</div>}
      {msg && <div className="alert alert-success">{msg}</div>}

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Ref</th>
                <th>Name & Phone</th>
                <th>Source</th>
                <th>Vehicle / Course</th>
                <th>Preferences</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((q) => (
                <tr key={q.id}>
                  <td><span className="ref-link">{q.referenceNo}</span></td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{q.name}</div>
                    <div style={{ fontSize: 11.5, color: '#7c8594' }}>{q.phone}</div>
                  </td>
                  <td><span className="badge badge-gray">{q.source}</span></td>
                  <td>
                    <div>{q.vehicleType}</div>
                    <div style={{ fontSize: 11.5, color: '#7c8594' }}>{q.course?.name || 'Not selected'}</div>
                  </td>
                  <td style={{ fontSize: 11.5, color: '#4b5563' }}>
                    {q.wantsTrialLesson && <div>Trial lesson</div>}
                    {q.prefersWomanInstructor && <div>Woman instructor</div>}
                    {q.hasLearnerLicence && <div>Has LL</div>}
                    {q.pickupAddress && <div>{q.pickupAddress}</div>}
                  </td>
                  <td><StatusBadge status={q.status} /></td>
                  <td>
                    {q.status !== 'CONVERTED' ? (
                      <button
                        className="btn btn-success btn-sm"
                        onClick={() => {
                          setConverting(q);
                          setConvForm({ ...convForm, courseId: q.courseId || courses[0]?.id || '' });
                        }}
                      >
                        <ArrowRightCircle size={13} /> Enroll
                      </button>
                    ) : (
                      <span style={{ fontSize: 11.5, color: '#2fa86e', fontWeight: 600 }}>{q.convertedLearner?.learnerCode}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={showCreate} title="Log New Enquiry" onClose={() => setShowCreate(false)}>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            <div className="field"><label>Full Name</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="field"><label>Phone</label><input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div className="field"><label>Source</label>
              <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
                <option value="CALL">Phone Call</option>
                <option value="WALK_IN">Walk-In</option>
                <option value="WHATSAPP">WhatsApp</option>
              </select>
            </div>
            <div className="field"><label>Vehicle Type</label>
              <select value={form.vehicleType} onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}>
                <option value="CAR">Car</option>
                <option value="SCOOTER">Scooter</option>
              </select>
            </div>
            <div className="field"><label>Course Preference</label>
              <select value={form.courseId} onChange={(e) => setForm({ ...form, courseId: e.target.value })}>
                <option value="">Select course...</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.name} (₹{Number(c.baseFee) + Number(c.govtFee)})</option>)}
              </select>
            </div>
            <div className="field"><label>Pickup Address</label><input value={form.pickupAddress} onChange={(e) => setForm({ ...form, pickupAddress: e.target.value })} /></div>
          </div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12.5 }}>
            <label><input type="checkbox" checked={form.hasLearnerLicence} onChange={(e) => setForm({ ...form, hasLearnerLicence: e.target.checked })} /> Has Learner's Licence</label>
            <label><input type="checkbox" checked={form.prefersWomanInstructor} onChange={(e) => setForm({ ...form, prefersWomanInstructor: e.target.checked })} /> Woman Instructor</label>
            <label><input type="checkbox" checked={form.wantsTrialLesson} onChange={(e) => setForm({ ...form, wantsTrialLesson: e.target.checked })} /> Trial Lesson First</label>
          </div>
          {form.wantsTrialLesson && (
            <div className="field">
              <label>Trial Lesson Date &amp; Time</label>
              <input
                type="datetime-local"
                value={form.trialScheduledAt}
                onChange={(e) => setForm({ ...form, trialScheduledAt: e.target.value })}
              />
            </div>
          )}
          <div className="field"><label>Notes</label><textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setShowCreate(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Enquiry</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(converting)} title={`Convert Enquiry — ${converting?.name}`} onClose={() => setConverting(null)}>
        <form onSubmit={handleConvert} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 12.5, color: '#4b5563' }}>
            All contact & pickup details carry over automatically. Confirm course & collected documents once.
          </p>
          <div className="form-grid">
            <div className="field"><label>Course</label>
              <select required value={convForm.courseId} onChange={(e) => setConvForm({ ...convForm, courseId: e.target.value })}>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.totalLessons} lessons)</option>)}
              </select>
            </div>
            <div className="field"><label>ID Proof Ref</label><input required placeholder="e.g., AADHAAR-XXXX-1234" value={convForm.idProofRef} onChange={(e) => setConvForm({ ...convForm, idProofRef: e.target.value })} /></div>
            <div className="field"><label>Address Proof Ref</label><input required placeholder="e.g., ELEC-BILL-8812" value={convForm.addressProofRef} onChange={(e) => setConvForm({ ...convForm, addressProofRef: e.target.value })} /></div>
            <div className="field"><label>Photo Ref</label><input placeholder="e.g., PHOTO-2026.jpg" value={convForm.photoRef} onChange={(e) => setConvForm({ ...convForm, photoRef: e.target.value })} /></div>
          </div>
          <label style={{ fontSize: 12.5 }}>
            <input type="checkbox" checked={convForm.enrollmentSigned} onChange={(e) => setConvForm({ ...convForm, enrollmentSigned: e.target.checked })} /> Digital enrollment form signed on learner's phone
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setConverting(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Confirm Enrollment & Generate Invoice</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
