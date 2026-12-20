import { useEffect, useState } from 'react';
import { Search, Eye } from 'lucide-react';
import { api, formatDateTime, formatINR } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import ProgressBar from '../components/ProgressBar';
import Modal from '../components/Modal';
import { TableSkeleton } from '../components/SkeletonLoader';
import Pagination from '../components/Pagination';

export default function LearnersPage() {
  const [learners, setLearners] = useState([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);

  useEffect(() => {
    api.get('/learners').then((r) => setLearners(r.data)).catch((e) => setErr(e.message)).finally(() => setLoading(false));
  }, []);

  async function openHistory(id) {
    try {
      const res = await api.get(`/learners/${id}`);
      setSelected(res.data);
    } catch (e) { setErr(e.message); }
  }

  const filtered = learners.filter(
    (l) => !search || l.user.name.toLowerCase().includes(search.toLowerCase()) || l.learnerCode.toLowerCase().includes(search.toLowerCase()) || l.user.phone.includes(search)
  );
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  if (loading && !err) return <TableSkeleton rows={6} cols={7} titleWidth={200} />;

  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row"><h1 className="page-title">Learners & History</h1></div>
        <div className="control-actions">
          <div className="search-box">
            <Search size={14} color="#9ca3af" />
            <input placeholder="Search learner code, name, phone..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
      </div>

      {err && <div className="alert alert-error">{err}</div>}

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Learner</th>
                <th>Course</th>
                <th>Lessons Balance</th>
                <th>LL Status</th>
                <th>Test Readiness</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {paginated.map((l) => {
                const enr = l.enrollments?.[0];
                const done = enr ? enr.totalLessons - enr.remainingLessons : 0;
                const pct = enr ? Math.round((done / enr.totalLessons) * 100) : 0;
                return (
                  <tr key={l.id}>
                    <td><span className="ref-link">{l.learnerCode}</span></td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{l.user.name}</div>
                      <div style={{ fontSize: 11.5, color: '#7c8594' }}>{l.user.phone}{l.pickupAddress ? ` · ${l.pickupAddress}` : ''}</div>
                    </td>
                    <td>{enr?.course?.name || '—'}</td>
                    <td>
                      <div style={{ fontSize: 11.5, marginBottom: 3 }}>
                        <strong>{enr?.remainingLessons ?? 0}</strong> left of {enr?.totalLessons ?? 0}
                      </div>
                      <ProgressBar value={pct} />
                    </td>
                    <td><StatusBadge status={l.licenceRecords?.[0]?.stage || 'DOCUMENTS_PENDING'} /></td>
                    <td><ProgressBar value={l.testReadinessScore} /></td>
                    <td>
                      <button className="btn btn-sm" onClick={() => openHistory(l.id)}>
                        <Eye size={13} /> History
                      </button>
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

      <Modal open={Boolean(selected)} title={`Learner History — ${selected?.user?.name}`} onClose={() => setSelected(null)}>
        {selected && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontSize: 12.5, color: '#4b5563' }}>
              <strong>{selected.learnerCode}</strong> · {selected.user.phone} · Pickup: {selected.pickupAddress || 'School'}
            </div>

            <div>
              <h4 style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Skill Progress</h4>
              {selected.skillProgress.length === 0 ? <div style={{ color: '#7c8594' }}>No skills recorded yet.</div> : (
                selected.skillProgress.map((s) => (
                  <div className="summary-row" key={s.id}>
                    <span>{s.skillName} <small style={{ color: '#7c8594' }}>({s.note || '—'})</small></span>
                    <span className="badge badge-purple">{s.rating} / 5</span>
                  </div>
                ))
              )}
            </div>

            <div>
              <h4 style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Recent Lessons ({selected.lessons.length})</h4>
              {selected.lessons.slice(0, 5).map((ls) => (
                <div className="summary-row" key={ls.id}>
                  <span>{ls.lessonCode} · {formatDateTime(ls.startTime)} · {ls.instructor.user.name}</span>
                  <StatusBadge status={ls.status} />
                </div>
              ))}
            </div>

            <div>
              <h4 style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Invoices</h4>
              {selected.invoices.map((inv) => (
                <div className="summary-row" key={inv.id}>
                  <span>{inv.invoiceNo} · Total {formatINR(inv.totalAmount)} (Paid {formatINR(inv.paidAmount)})</span>
                  <StatusBadge status={inv.status} />
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
