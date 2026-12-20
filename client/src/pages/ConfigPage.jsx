import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api, formatINR } from '../services/api';
import { TableSkeleton } from '../components/SkeletonLoader';

export default function ConfigPage() {
  const [config, setConfig] = useState(null);
  const [courses, setCourses] = useState([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    Promise.all([api.get('/config'), api.get('/courses')])
      .then(([c, cr]) => { setConfig(c.data); setCourses(cr.data); })
      .catch((e) => setErr(e.message));
  }, []);

  async function saveConfig(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      const res = await api.put('/config', {
        gstRatePercent: config.gstRatePercent,
        defaultGovtLicenceFee: config.defaultGovtLicenceFee,
        extraLessonFee: config.extraLessonFee,
        trialLessonFee: config.trialLessonFee,
        defaultHourlyPayRate: config.defaultHourlyPayRate,
        lateCancelHours: config.lateCancelHours,
        llWaitDays: config.llWaitDays,
        llValidityMonths: config.llValidityMonths,
      });
      setConfig(res.data);
      setMsg('Commercial & operational rules updated.');
    } catch (e2) { setErr(e2.message); }
  }

  if (!config && !err) return <TableSkeleton rows={5} cols={4} titleWidth={250} />;
  if (!config) return <div className="alert alert-error">{err}</div>;

  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row"><h1 className="page-title">Configuration & Commercial Rules</h1></div>
      </div>

      {err && <div className="alert alert-error">{err}</div>}
      {msg && <div className="alert alert-success">{msg}</div>}

      <div className="grid-2">
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 12 }}>School Commercial Rules (Configurable Assumptions)</h2>
          <form onSubmit={saveConfig} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="form-grid">
              <div className="field"><label>GST Rate (%)</label><input type="number" step="0.5" value={config.gstRatePercent} onChange={(e) => setConfig({ ...config, gstRatePercent: e.target.value })} /></div>
              <div className="field"><label>Default Govt Licence Fee (₹)</label><input type="number" value={config.defaultGovtLicenceFee} onChange={(e) => setConfig({ ...config, defaultGovtLicenceFee: e.target.value })} /></div>
              <div className="field"><label>Extra Lesson Fee (₹)</label><input type="number" value={config.extraLessonFee} onChange={(e) => setConfig({ ...config, extraLessonFee: e.target.value })} /></div>
              <div className="field"><label>Trial Lesson Fee (₹)</label><input type="number" value={config.trialLessonFee} onChange={(e) => setConfig({ ...config, trialLessonFee: e.target.value })} /></div>
              <div className="field"><label>Instructor Hourly Pay (₹)</label><input type="number" value={config.defaultHourlyPayRate} onChange={(e) => setConfig({ ...config, defaultHourlyPayRate: e.target.value })} /></div>
              <div className="field"><label>Late Cancel Threshold (hrs)</label><input type="number" value={config.lateCancelHours} onChange={(e) => setConfig({ ...config, lateCancelHours: e.target.value })} /></div>
              <div className="field"><label>LL Wait Before Test (days)</label><input type="number" value={config.llWaitDays} onChange={(e) => setConfig({ ...config, llWaitDays: e.target.value })} /></div>
              <div className="field"><label>LL Validity (months)</label><input type="number" value={config.llValidityMonths} onChange={(e) => setConfig({ ...config, llValidityMonths: e.target.value })} /></div>
            </div>
            <div><button type="submit" className="btn btn-primary"><Save size={14} /> Save Rules</button></div>
          </form>
        </div>

        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 12 }}>Active Courses</h2>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Course</th><th>Lessons</th><th>School Fee</th><th>Govt Fee</th></tr></thead>
              <tbody>
                {courses.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.name}</strong>
                      <div style={{ fontSize: 11.5, color: '#7c8594' }}>{c.vehicleType} · {c.lessonDurationMin} min/lesson</div>
                    </td>
                    <td>{c.totalLessons}</td>
                    <td>{formatINR(c.baseFee)}</td>
                    <td>{formatINR(c.govtFee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
