import { useEffect, useRef, useState } from 'react';
import { Plus, Search, ArrowRightCircle, PhoneCall, Pencil, Copy, Check, Send, MessageCircle, Trash2 } from 'lucide-react';
import { api, formatDateTime } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import { TableSkeleton } from '../components/SkeletonLoader';
import Pagination from '../components/Pagination';

export default function EnquiriesPage() {
  const [enquiries, setEnquiries] = useState([]);
  const [courses, setCourses] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [showCallSetup, setShowCallSetup] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState({ configured: false, endpoint: '/api/enquiries/webhooks/incoming-call' });
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [formLinkModal, setFormLinkModal] = useState(null);
  const [copiedFormLink, setCopiedFormLink] = useState(false);
  const [liveSync, setLiveSync] = useState(true);
  const [editing, setEditing] = useState(null);
  const [converting, setConverting] = useState(null);
  const [deletingEnquiry, setDeletingEnquiry] = useState(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const seenIdsRef = useRef(new Set());
  const initializedRef = useRef(false);

  const [form, setForm] = useState({
    name: '', phone: '', email: '', source: 'CALL', vehicleType: 'CAR',
    courseId: '', hasLearnerLicence: false, pickupAddress: '',
    prefersWomanInstructor: false, wantsTrialLesson: false, trialScheduledAt: '', notes: '',
  });
  const [editForm, setEditForm] = useState({
    name: '', phone: '', email: '', vehicleType: 'CAR', courseId: '',
    pickupAddress: '', hasLearnerLicence: false, prefersWomanInstructor: false,
    wantsTrialLesson: false, trialScheduledAt: '', notes: '',
  });
  const [convForm, setConvForm] = useState({
    courseId: '', idProofRef: '', addressProofRef: '',
    photoRef: '', enrollmentSigned: false,
  });

  async function load(silent = false) {
    const [eRes, cRes] = await Promise.all([api.get('/enquiries'), api.get('/courses')]);
    const list = eRes.data || [];

    if (silent && initializedRef.current) {
      const freshCalls = list.filter((q) => !seenIdsRef.current.has(q.id));
      if (freshCalls.length > 0) {
        const latest = freshCalls[0];
        setMsg(
          latest.source === 'CALL'
            ? `Incoming call auto-logged: ${latest.phone} (${latest.name}) · ${latest.referenceNo}`
            : `New enquiry received: ${latest.name} (${latest.phone})`
        );
      }
    }

    seenIdsRef.current = new Set(list.map((q) => q.id));
    initializedRef.current = true;
    setEnquiries(list);
    setCourses(cRes.data || []);
  }

  useEffect(() => {
    load(false)
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
    api.get('/enquiries/webhook-status')
      .then((res) => { if (res.data) setWebhookStatus(res.data); })
      .catch(() => {});
  }, []);

  // Poll every 5s when Live Call Sync is ON so incoming calls appear without manual refresh
  useEffect(() => {
    if (!liveSync || loading) return;
    const timer = setInterval(() => {
      load(true).catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [liveSync, loading]);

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

  function openEdit(q) {
    setEditing(q);
    setEditForm({
      name: q.name === 'Incoming Caller' ? '' : q.name,
      phone: q.phone || '',
      email: q.email || '',
      vehicleType: q.vehicleType || 'CAR',
      courseId: q.courseId || '',
      pickupAddress: q.pickupAddress || '',
      hasLearnerLicence: Boolean(q.hasLearnerLicence),
      prefersWomanInstructor: Boolean(q.prefersWomanInstructor),
      wantsTrialLesson: Boolean(q.wantsTrialLesson),
      trialScheduledAt: q.trialScheduledAt ? new Date(q.trialScheduledAt).toISOString().slice(0, 16) : '',
      notes: q.notes || '',
    });
  }

  function isUnconfirmedCall(q) {
    if (q.source !== 'CALL' || q.status !== 'NEW') return false;
    const notes = String(q.notes || '');
    if (notes.includes('Confirmed by staff') || notes.includes('Completed via self-service form')) return false;
    const hasDetails = Boolean(
      q.courseId ||
      q.pickupAddress ||
      q.wantsTrialLesson ||
      q.prefersWomanInstructor ||
      q.hasLearnerLicence
    );
    return !hasDetails && notes.startsWith('Auto-logged from incoming call');
  }

  async function openSendForm(q) {
    setErr('');
    try {
      const res = await api.get(`/enquiries/${q.id}/form-link`);
      const origin = window.location.origin;
      const fullUrl = `${origin}${res.data.path}`;
      const cleanPhone = res.data.phone.replace(/\D/g, '');
      const waPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
      const greeting = res.data.name && res.data.name !== 'Incoming Caller' ? res.data.name : 'there';
      const msgText = `Hi ${greeting}, thanks for calling FirstGear Driving School! Please complete your quick enquiry form (Car/Scooter, course & preferences) here: ${fullUrl}`;
      setFormLinkModal({
        ...res.data,
        fullUrl,
        whatsappUrl: `https://wa.me/${waPhone}?text=${encodeURIComponent(msgText)}`,
      });
    } catch (e) { setErr(e.message); }
  }

  function copyCallerFormLink() {
    if (!formLinkModal?.fullUrl) return;
    navigator.clipboard?.writeText(formLinkModal.fullUrl).catch(() => {});
    setCopiedFormLink(true);
    setTimeout(() => setCopiedFormLink(false), 2000);
  }

  async function handleUpdate(e) {
    e.preventDefault();
    if (!editing) return;
    setErr(''); setMsg('');
    try {
      const notesRaw = String(editForm.notes || '').trim();
      const confirmedNotes =
        notesRaw.startsWith('Auto-logged from incoming call') && !notesRaw.includes('Confirmed by staff')
          ? `${notesRaw}\nConfirmed by staff`
          : editForm.notes;
      await api.patch(`/enquiries/${editing.id}`, { ...editForm, notes: confirmedNotes });
      setMsg(`Updated enquiry ${editing.referenceNo}.`);
      setEditing(null);
      load(false);
    } catch (e2) { setErr(e2.message); }
  }

  function copyWebhookEndpoint() {
    const url = `${window.location.origin}${webhookStatus.endpoint}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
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

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedEnquiries = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const statusCounts = {
    ALL: enquiries.length,
    NEW: enquiries.filter((q) => q.status === 'NEW').length,
    TRIAL_SCHEDULED: enquiries.filter((q) => q.status === 'TRIAL_SCHEDULED').length,
    CONVERTED: enquiries.filter((q) => q.status === 'CONVERTED').length,
  };

  if (loading && !err) return <TableSkeleton rows={6} cols={6} titleWidth={230} />;

  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row">
          <h1 className="page-title">Enquiries & Enrollment</h1>
         
        </div>
        <div className="control-actions">
          <div className="search-box">
            <Search size={14} color="#9ca3af" />
            <input placeholder="Search name, phone, ref..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <button type="button" className="btn" onClick={() => setShowCallSetup(true)}>
            <PhoneCall size={14} /> Call Setup
          </button>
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
              {paginatedEnquiries.map((q) => {
                const pendingCall = isUnconfirmedCall(q);
                const hasPrefs = Boolean(
                  q.wantsTrialLesson || q.prefersWomanInstructor || q.hasLearnerLicence || q.pickupAddress
                );
                return (
                <tr key={q.id}>
                  <td><span className="ref-link">{q.referenceNo}</span></td>
                  <td>
                    <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span>{q.name}</span>
                      {q.name === 'Incoming Caller' && (
                        <span className="badge badge-amber" style={{ fontSize: 10 }}>Needs Details</span>
                      )}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#7c8594' }}>{q.phone} · {formatDateTime(q.updatedAt || q.createdAt)}</div>
                  </td>
                  <td><span className="badge badge-gray">{q.source}</span></td>
                  <td>
                    {pendingCall ? (
                      <>
                        <span className="badge badge-amber" style={{ fontSize: 10.5 }}>Yet to confirm</span>
                        <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>Vehicle &amp; course pending</div>
                      </>
                    ) : (
                      <>
                        <div>{q.vehicleType}</div>
                        <div style={{ fontSize: 11.5, color: '#7c8594' }}>{q.course?.name || 'Not selected'}</div>
                      </>
                    )}
                  </td>
                  <td style={{ fontSize: 11.5, color: '#4b5563' }}>
                    {pendingCall && !hasPrefs ? (
                      <span className="badge badge-gray" style={{ fontSize: 10.5, color: '#6b7280' }}>Yet to capture</span>
                    ) : hasPrefs ? (
                      <>
                        {q.wantsTrialLesson && <div>Trial lesson</div>}
                        {q.prefersWomanInstructor && <div>Woman instructor</div>}
                        {q.hasLearnerLicence && <div>Has LL</div>}
                        {q.pickupAddress && <div>{q.pickupAddress}</div>}
                      </>
                    ) : (
                      <span style={{ color: '#9ca3af' }}>None specified</span>
                    )}
                  </td>
                  <td><StatusBadge status={q.status} /></td>
                  <td>
                    {q.status !== 'CONVERTED' ? (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => openSendForm(q)}
                          title="Send self-service form link via WhatsApp"
                        >
                          <Send size={12} /> Send Form
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => openEdit(q)}
                          title="Complete caller details"
                        >
                          <Pencil size={12} /> Details
                        </button>
                        <button
                          className="btn btn-success btn-sm"
                          onClick={() => {
                            setConverting(q);
                            setConvForm({ ...convForm, courseId: q.courseId || courses[0]?.id || '' });
                          }}
                        >
                          <ArrowRightCircle size={13} /> Enroll
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                          onClick={() => setDeletingEnquiry(q)}
                        >
                          <Trash2 size={13} /> Delete
                        </button>
                      </div>
                    ) : (
                      <span style={{ fontSize: 11.5, color: '#2fa86e', fontWeight: 600 }}>{q.convertedLearner?.learnerCode}</span>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pagination
          totalItems={filtered.length}
          page={safePage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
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

      <Modal open={Boolean(deletingEnquiry)} title="Delete Enquiry" onClose={() => setDeletingEnquiry(null)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 13, margin: 0 }}>
            Are you sure you want to delete enquiry <strong>{deletingEnquiry?.enquiryCode}</strong> ({deletingEnquiry?.name})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingEnquiry(null)}>Cancel</button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={async () => {
                try {
                  await api.delete(`/enquiries/${deletingEnquiry.id}`);
                  setMsg(`Deleted enquiry ${deletingEnquiry.enquiryCode}.`);
                  setDeletingEnquiry(null);
                  load(true);
                } catch (e) {
                  setErr(e.message || 'Failed to delete enquiry');
                }
              }}
            >
              Delete Enquiry
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(editing)} title={`Complete Enquiry — ${editing?.referenceNo}`} onClose={() => setEditing(null)}>
        <form onSubmit={handleUpdate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            <div className="field">
              <label>Caller Full Name</label>
              <input
                required
                placeholder="Enter caller's name"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Phone (Auto-captured)</label>
              <input
                required
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Vehicle Type</label>
              <select value={editForm.vehicleType} onChange={(e) => setEditForm({ ...editForm, vehicleType: e.target.value })}>
                <option value="CAR">Car</option>
                <option value="SCOOTER">Scooter</option>
              </select>
            </div>
            <div className="field">
              <label>Course Preference</label>
              <select value={editForm.courseId} onChange={(e) => setEditForm({ ...editForm, courseId: e.target.value })}>
                <option value="">Select course...</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.name} (₹{Number(c.baseFee) + Number(c.govtFee)})</option>)}
              </select>
            </div>
            <div className="field">
              <label>Email (Optional)</label>
              <input type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} />
            </div>
            <div className="field">
              <label>Pickup Address</label>
              <input value={editForm.pickupAddress} onChange={(e) => setEditForm({ ...editForm, pickupAddress: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12.5 }}>
            <label><input type="checkbox" checked={editForm.hasLearnerLicence} onChange={(e) => setEditForm({ ...editForm, hasLearnerLicence: e.target.checked })} /> Has Learner's Licence</label>
            <label><input type="checkbox" checked={editForm.prefersWomanInstructor} onChange={(e) => setEditForm({ ...editForm, prefersWomanInstructor: e.target.checked })} /> Woman Instructor</label>
            <label><input type="checkbox" checked={editForm.wantsTrialLesson} onChange={(e) => setEditForm({ ...editForm, wantsTrialLesson: e.target.checked })} /> Trial Lesson First</label>
          </div>
          {editForm.wantsTrialLesson && (
            <div className="field">
              <label>Trial Lesson Date &amp; Time</label>
              <input
                type="datetime-local"
                value={editForm.trialScheduledAt}
                onChange={(e) => setEditForm({ ...editForm, trialScheduledAt: e.target.value })}
              />
            </div>
          )}
          <div className="field"><label>Notes / Call Log</label><textarea rows={3} value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} /></div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Details</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(deletingEnquiry)} title="Delete Enquiry" onClose={() => setDeletingEnquiry(null)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 13, margin: 0 }}>
            Are you sure you want to delete enquiry <strong>{deletingEnquiry?.enquiryCode}</strong> ({deletingEnquiry?.name})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingEnquiry(null)}>Cancel</button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={async () => {
                try {
                  await api.delete(`/enquiries/${deletingEnquiry.id}`);
                  setMsg(`Deleted enquiry ${deletingEnquiry.enquiryCode}.`);
                  setDeletingEnquiry(null);
                  load(true);
                } catch (e) {
                  setErr(e.message || 'Failed to delete enquiry');
                }
              }}
            >
              Delete Enquiry
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(formLinkModal)} title={`Send Self-Service Form — ${formLinkModal?.referenceNo}`} onClose={() => setFormLinkModal(null)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <p style={{ color: '#4b5563', lineHeight: 1.5 }}>
            Send this secure link to <strong>{formLinkModal?.name}</strong> (<strong>{formLinkModal?.phone}</strong>). They can enter their name, choose <strong>Car / Scooter</strong>, course, and preferences directly from their phone — your table updates automatically.
          </p>

          <div className="field">
            <label>Unique Caller Form Link</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input readOnly value={formLinkModal?.fullUrl || ''} style={{ flex: 1, fontFamily: 'monospace', fontSize: 11.5 }} />
              <button type="button" className="btn btn-sm" onClick={copyCallerFormLink}>
                {copiedFormLink ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy</>}
              </button>
            </div>
            <small style={{ color: '#6b7280' }}>
              Testing on a phone on the same Wi-Fi? Replace <code>localhost</code> with your laptop&apos;s Wi-Fi IP (e.g. <code>http://172.16.189.57:5173</code>).
            </small>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
            <a
              href={formLinkModal?.fullUrl || '#'}
              target="_blank"
              rel="noreferrer"
              className="btn"
            >
              Preview Form
            </a>
            <a
              href={formLinkModal?.whatsappUrl || '#'}
              target="_blank"
              rel="noreferrer"
              className="btn btn-success"
            >
              <MessageCircle size={14} /> Send on WhatsApp
            </a>
          </div>
        </div>
      </Modal>

      <Modal open={showCallSetup} title="Automatic Incoming Call Bridge" onClose={() => setShowCallSetup(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span>Webhook Secret Status</span>
            <span className={`badge ${webhookStatus.configured ? 'badge-green' : 'badge-red'}`}>
              {webhookStatus.configured ? 'Configured in server/.env' : 'Not Configured'}
            </span>
          </div>

          <div className="field">
            <label>Webhook Endpoint (POST)</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input readOnly value={webhookStatus.endpoint} style={{ flex: 1, fontFamily: 'monospace', fontSize: 12 }} />
              <button type="button" className="btn btn-sm" onClick={copyWebhookEndpoint}>
                {copiedUrl ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy</>}
              </button>
            </div>
            <small style={{ color: '#6b7280' }}>
              Expose your backend port <code>5000</code> via <code>ngrok</code> (or use your deployed HTTPS domain) and append this path.
            </small>
          </div>

          <div className="field">
            <label>MacroDroid JSON Body</label>
            <pre className="openui-code-view" style={{ marginTop: 0 }}>{`{
  "phone": "{call_number}",
  "name": "{call_name}"
}`}</pre>
            <small style={{ color: '#6b7280' }}>
              Add header <code>x-webhook-secret</code> with your <code>CALL_WEBHOOK_SECRET</code> value from <code>server/.env</code>.
            </small>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" onClick={() => setShowCallSetup(false)}>Done</button>
          </div>
        </div>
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

      <Modal open={Boolean(deletingEnquiry)} title="Delete Enquiry" onClose={() => setDeletingEnquiry(null)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 13, margin: 0 }}>
            Are you sure you want to delete enquiry <strong>{deletingEnquiry?.enquiryCode}</strong> ({deletingEnquiry?.name})?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setDeletingEnquiry(null)}>Cancel</button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              onClick={async () => {
                try {
                  await api.delete(`/enquiries/${deletingEnquiry.id}`);
                  setMsg(`Deleted enquiry ${deletingEnquiry.enquiryCode}.`);
                  setDeletingEnquiry(null);
                  load(true);
                } catch (e) {
                  setErr(e.message || 'Failed to delete enquiry');
                }
              }}
            >
              Delete Enquiry
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
