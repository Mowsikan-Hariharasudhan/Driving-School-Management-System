import { useEffect, useState } from 'react';
import { Users, Clock, Wallet, IndianRupee, Download } from 'lucide-react';
import { api, formatINR } from '../services/api';
import { SkeletonBlock } from './SkeletonLoader';

const PERIODS = [
  { key: 'week', label: 'This Week' },
  { key: 'month', label: 'This Month' },
  { key: 'all', label: 'All Time' },
];

function TrainerStatusPill({ status }) {
  if (status === 'ACTIVE') return <span className="badge badge-green">ACTIVE</span>;
  if (status === 'ON_LEAVE') return <span className="badge badge-amber">ON LEAVE</span>;
  return <span className="badge badge-gray">NO SESSIONS</span>;
}

export default function PayrollCollectionsHub() {
  const [period, setPeriod] = useState('week');
  const [tab, setTab] = useState('payroll');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErr('');
    api.get(`/finance/payroll-summary?period=${period}`)
      .then((res) => { if (active) setData(res.data); })
      .catch((e) => { if (active) setErr(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [period]);

  function exportCsv() {
    if (!data) return;
    const rows = [
      ['Type', 'Name / Learner', 'Code / Invoice', 'Scheduled', 'Attended', 'QR Verified', 'Cancelled', 'Leave Days', 'Hours', 'Rate/hr', 'Amount (INR)', 'Balance (INR)', 'Status'],
      ...data.trainers.map((t) => [
        'TRAINER',
        t.name,
        t.employeeCode,
        t.sessionsScheduled,
        t.sessionsCompleted,
        t.verifiedCheckIns || 0,
        t.sessionsCancelled,
        t.leaveDays,
        t.hoursWorked.toFixed(2),
        t.hourlyRate,
        t.computedSalary,
        0,
        t.status,
      ]),
      ...data.studentCollections.map((s) => [
        'STUDENT',
        s.learnerName,
        s.invoiceNo,
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        s.paidAmount,
        s.balanceDue,
        s.status,
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `firstgear-payroll-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const s = data?.summary;

  return (
    <section className="payroll-hub">
      {/* Section Header */}
      <div className="payroll-hub-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 className="payroll-hub-title">Payroll &amp; Collections Hub</h2>
          <span className="badge badge-purple">{data?.rangeLabel || 'Weekly & Monthly'}</span>
        </div>

        <div className="payroll-hub-controls">
          <div className="payroll-segmented" role="tablist" aria-label="Payroll period">
            {PERIODS.map((p) => (
              <button
                key={p.key}
                type="button"
                role="tab"
                aria-selected={period === p.key}
                className={`payroll-seg-btn${period === p.key ? ' active' : ''}`}
                onClick={() => setPeriod(p.key)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-sm" onClick={exportCsv} disabled={!data}>
            <Download size={13} /> Export CSV
          </button>
        </div>
      </div>

      {err && <div className="alert alert-error">{err}</div>}

      {/* 4 Compact KPI Cards */}
      {loading && !data ? (
        <div className="payroll-kpi-grid">
          {[1, 2, 3, 4].map((i) => (
            <div className="card" key={i}><SkeletonBlock width="60%" height={12} /><SkeletonBlock width="50%" height={24} style={{ marginTop: 10 }} /><SkeletonBlock width="80%" height={11} style={{ marginTop: 8 }} /></div>
          ))}
        </div>
      ) : s && (
        <div className="payroll-kpi-grid">
          <div className="card payroll-kpi">
            <div>
              <div className="kpi-label">Trainers Active</div>
              <div className="payroll-kpi-val">{s.trainersAttended} / {s.totalTrainers}</div>
              <div className="kpi-sub">{s.trainersWithSessions} scheduled · {s.trainersAttended} attended</div>
            </div>
            <span className="payroll-kpi-icon green"><Users size={18} /></span>
          </div>

          <div className="card payroll-kpi">
            <div>
              <div className="kpi-label">Total Hours Taught</div>
              <div className="payroll-kpi-val">{s.totalHoursWorked.toFixed(2)} hrs</div>
              <div className="kpi-sub">{s.totalCompletedSessions} completed · {s.totalVerifiedCheckIns || 0} QR verified</div>
            </div>
            <span className="payroll-kpi-icon blue"><Clock size={18} /></span>
          </div>

          <div className="card payroll-kpi">
            <div>
              <div className="kpi-label">Trainer Payroll</div>
              <div className="payroll-kpi-val">{formatINR(s.totalPayroll)}</div>
              <div className="kpi-sub">Computed from hourly rates</div>
            </div>
            <span className="payroll-kpi-icon purple"><Wallet size={18} /></span>
          </div>

          <div className="card payroll-kpi">
            <div>
              <div className="kpi-label">Student Collections</div>
              <div className="payroll-kpi-val">{formatINR(s.totalCollected)}</div>
              <div className="kpi-sub">
                {formatINR(s.govtFeesSeparate)} Govt fee · {formatINR(s.studentOutstanding)} due
              </div>
            </div>
            <span className="payroll-kpi-icon green"><IndianRupee size={18} /></span>
          </div>
        </div>
      )}

      {/* Main Payroll & Attendance Card */}
      <div className="card" style={{ marginTop: 14 }}>
        <div className="payroll-tabs">
          <button
            type="button"
            className={`payroll-tab${tab === 'payroll' ? ' active' : ''}`}
            onClick={() => setTab('payroll')}
          >
            Trainer Payroll &amp; Attendance ({data?.trainers?.length || 0})
          </button>
          {!data?.isInstructorOnly && (
            <button
              type="button"
              className={`payroll-tab${tab === 'students' ? ' active' : ''}`}
              onClick={() => setTab('students')}
            >
              Student Collections Breakdown ({data?.studentCollections?.length || 0})
            </button>
          )}
        </div>

        {tab === 'payroll' ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Instructor</th>
                  <th>Scheduled</th>
                  <th>Attended</th>
                  <th>QR Verified</th>
                  <th>Cancelled</th>
                  <th>Leave</th>
                  <th>Hours Worked</th>
                  <th>Rate / hr</th>
                  <th>Salary</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(data?.trainers || []).length === 0 ? (
                  <tr>
                    <td colSpan={10} style={{ textAlign: 'center', color: '#7c8594', padding: 20 }}>
                      No instructors found for this period.
                    </td>
                  </tr>
                ) : (
                  (data?.trainers || []).map((t) => (
                    <tr key={t.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{t.name}</div>
                        <div style={{ fontSize: 11, color: '#7c8594' }}>{t.employeeCode}</div>
                      </td>
                      <td>{t.sessionsScheduled}</td>
                      <td style={{ fontWeight: 600, color: t.sessionsCompleted > 0 ? '#1d7e4e' : '#6b7280' }}>
                        {t.sessionsCompleted}
                      </td>
                      <td>
                        {(t.verifiedCheckIns || 0) > 0 ? (
                          <span className="badge badge-green">{t.verifiedCheckIns} verified</span>
                        ) : (
                          <span style={{ color: '#9ca3af', fontSize: 12 }}>0</span>
                        )}
                      </td>
                      <td style={{ color: t.sessionsCancelled > 0 ? '#b42318' : '#6b7280' }}>
                        {t.sessionsCancelled}
                      </td>
                      <td>{t.leaveDays} {t.leaveDays === 1 ? 'day' : 'days'}</td>
                      <td>{t.hoursWorked.toFixed(2)} hrs</td>
                      <td>{formatINR(t.hourlyRate)}/hr</td>
                      <td><strong style={{ color: t.computedSalary > 0 ? '#1d7e4e' : '#374151' }}>{formatINR(t.computedSalary)}</strong></td>
                      <td><TrainerStatusPill status={t.status} /></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Learner</th>
                  <th>Course / Invoice</th>
                  <th>School Fee</th>
                  <th>GST</th>
                  <th>Govt Fee</th>
                  <th>Paid</th>
                  <th>Balance</th>
                  <th>Method</th>
                </tr>
              </thead>
              <tbody>
                {(data?.studentCollections || []).length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', color: '#7c8594', padding: 20 }}>
                      No student invoices in this period.
                    </td>
                  </tr>
                ) : (
                  (data?.studentCollections || []).map((sc) => (
                    <tr key={sc.id}>
                      <td><strong>{sc.learnerName}</strong></td>
                      <td>
                        <div>{sc.courseName}</div>
                        <div style={{ fontSize: 11, color: '#7c8594' }}>{sc.invoiceNo}</div>
                      </td>
                      <td>{formatINR(sc.schoolFee)}</td>
                      <td>{formatINR(sc.gstAmount)}</td>
                      <td><span className="badge badge-purple">{formatINR(sc.govtFee)}</span></td>
                      <td style={{ color: '#1d7e4e', fontWeight: 600 }}>{formatINR(sc.paidAmount)}</td>
                      <td style={{ color: sc.balanceDue > 0 ? '#b42318' : '#1d7e4e', fontWeight: 600 }}>
                        {formatINR(sc.balanceDue)}
                      </td>
                      <td>{sc.methods.length > 0 ? sc.methods.join(', ') : '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bottom Split: Student Collections + Net Margin Summary */}
      {s && !data?.isInstructorOnly && (
        <div className="payroll-bottom-grid">
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Student Collections ({data?.rangeLabel})</h3>
              <span className="badge badge-green">{data?.studentCollections?.length || 0} invoices</span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Learner</th>
                    <th>Course</th>
                    <th>School Fee</th>
                    <th>GST</th>
                    <th>Govt Fee</th>
                    <th>Paid</th>
                    <th>Balance</th>
                    <th>Method</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.studentCollections || []).length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', color: '#7c8594', padding: 16 }}>
                        No collections recorded for {data?.rangeLabel}.
                      </td>
                    </tr>
                  ) : (
                    (data?.studentCollections || []).slice(0, 8).map((sc) => (
                      <tr key={sc.id}>
                        <td><strong>{sc.learnerName}</strong></td>
                        <td style={{ fontSize: 12, color: '#4b5563' }}>{sc.courseName.split('(')[0].trim()}</td>
                        <td>{formatINR(sc.schoolFee)}</td>
                        <td>{formatINR(sc.gstAmount)}</td>
                        <td><span className="badge badge-purple">{formatINR(sc.govtFee)}</span></td>
                        <td style={{ color: '#1d7e4e', fontWeight: 600 }}>{formatINR(sc.paidAmount)}</td>
                        <td style={{ color: sc.balanceDue > 0 ? '#b42318' : '#1d7e4e', fontWeight: 600 }}>
                          {formatINR(sc.balanceDue)}
                        </td>
                        <td style={{ fontSize: 12 }}>{sc.methods.length > 0 ? sc.methods.join(', ') : '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Net Margin Summary</h3>
            </div>
            <div className="summary-row">
              <span>School Revenue Collected</span>
              <strong>{formatINR(s.schoolRevenueCollected)}</strong>
            </div>
            <div className="summary-row">
              <span>GST Collected (Pass-through)</span>
              <strong>{formatINR(s.gstCollected)}</strong>
            </div>
            <div className="summary-row">
              <span>Govt RTO Fees (Separate)</span>
              <span className="badge badge-purple">{formatINR(s.govtFeesSeparate)}</span>
            </div>
            <div className="summary-row">
              <span>Less: Trainer Payroll</span>
              <strong style={{ color: '#b42318' }}>− {formatINR(s.totalPayroll)}</strong>
            </div>
            <div className="payroll-margin-box">
              <span>Net School Margin</span>
              <strong>{formatINR(s.netSchoolMargin)}</strong>
            </div>
            <div style={{ fontSize: 11, color: '#7c8594', marginTop: 8 }}>
              Excludes pass-through Govt RTO fees and GST.
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
