import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Settings, Filter, Star, CarFront } from 'lucide-react';
import { api, formatDateTime, formatINR } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { KpiCard } from '../components/KpiCard';
import StatusBadge from '../components/StatusBadge';
import ProgressBar from '../components/ProgressBar';
import { PlannedVsActualChart, CourseDonutChart } from '../components/Charts';
import { DashboardSkeleton } from '../components/SkeletonLoader';

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (user?.role === 'USER') return;
    api.get('/analytics/dashboard')
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message));
  }, [user]);

  // Simplified friendly home for Learner & Parent roles
  if (user?.role === 'USER') {
    return (
      <div>
        <div className="control-bar">
          <div className="page-title-row">
            <h1 className="page-title">Welcome, {user.name}</h1>
            <span className="badge badge-purple">{user.subRole}</span>
          </div>
        </div>
        <div className="grid-2">
          <div className="card">
            <h3 className="card-title" style={{ marginBottom: 8 }}>Your Driving Portal</h3>
            <p style={{ color: '#4b5563', marginBottom: 14 }}>
              Track upcoming lessons, remaining course balance, instructor skill feedback, road-signs practice test readiness, and fee receipts.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Link to="/learners" className="btn btn-primary">My Progress & History</Link>
              <Link to="/scheduling" className="btn">View Lessons</Link>
              <Link to="/training" className="btn">Practice Test</Link>
              <Link to="/licences" className="btn">Licence Status</Link>
              <Link to="/finance" className="btn">Invoices</Link>
            </div>
          </div>
          <div className="card">
            <h3 className="card-title" style={{ marginBottom: 8 }}>FirstGear Operating Hours</h3>
            <div className="summary-row"><span>Daily Slots</span><strong>6:00 AM – 8:00 PM</strong></div>
            <div className="summary-row"><span>Car Lesson Duration</span><strong>45 Minutes</strong></div>
            <div className="summary-row"><span>Scooter Lesson Duration</span><strong>30 Minutes</strong></div>
            <div className="summary-row"><span>Late Cancellation Rule</span><strong>&lt; 3 hours counts as 1 lesson</strong></div>
          </div>
        </div>
      </div>
    );
  }

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!data) return <DashboardSkeleton />;

  const { kpis, finance, courseDistribution, monthlyTrend, recentLessons, fleetSummary } = data;
  const filteredLessons = recentLessons.filter(
    (l) =>
      !search ||
      l.lessonCode.toLowerCase().includes(search.toLowerCase()) ||
      l.learnerName.toLowerCase().includes(search.toLowerCase()) ||
      l.courseName.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      {/* Control Bar matching reference */}
      <div className="control-bar">
        <div className="page-title-row">
          <h1 className="page-title">Driving School Dashboard</h1>
          <Settings size={16} color="#6b7280" />
        </div>
        <div className="control-actions">
          <div className="search-box">
            <Search size={14} color="#9ca3af" />
            <input
              placeholder="Search lessons, learners..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button className="btn"><Filter size={13} /> This Month</button>
          <button className="btn"><Star size={13} /> Favorites</button>
        </div>
      </div>

      {/* 5 KPI Cards Row matching reference */}
      <div className="kpi-grid">
        <KpiCard
          label="Active Enrollments"
          value={kpis.activeEnrollments}
          sub="In Progress"
          variant="sparkGreen"
        />
        <KpiCard
          label="Today's Lessons"
          value={kpis.todayLessons}
          sub={`${kpis.completedLessons} completed`}
          variant="sparkPurple"
        />
        <KpiCard
          label="Fleet Available"
          value={`${kpis.availableVehicles}/${kpis.totalVehicles}`}
          sub="Cars & Scooters"
          variant="icon"
          icon={<CarFront size={20} />}
        />
        <KpiCard
          label="1st-Attempt Pass Rate"
          value={`${kpis.firstAttemptPassRate}%`}
          sub="RTO Driving Test"
          variant="ringGreen"
          percent={kpis.firstAttemptPassRate}
        />
        <KpiCard
          label="Enquiry Conversion"
          value={`${kpis.conversionRate}%`}
          sub="Lead → Enrolled"
          variant="ringBlue"
          percent={kpis.conversionRate}
        />
      </div>

      {/* Middle 2-Column Data Tables Row */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Recent Lesson Orders</h2>
            <Link to="/scheduling" className="card-link">View All</Link>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Lesson ID</th>
                  <th>Learner</th>
                  <th>Course</th>
                  <th>Status</th>
                  <th>Progress</th>
                  <th>Scheduled</th>
                </tr>
              </thead>
              <tbody>
                {filteredLessons.map((l) => (
                  <tr key={l.id}>
                    <td><Link to="/scheduling" className="ref-link">{l.lessonCode}</Link></td>
                    <td>{l.learnerName}</td>
                    <td>{l.courseName}</td>
                    <td><StatusBadge status={l.status} /></td>
                    <td><ProgressBar value={l.progress} /></td>
                    <td style={{ whiteSpace: 'nowrap', color: '#4b5563' }}>{formatDateTime(l.startTime)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Fleet Vehicles</h2>
            <Link to="/fleet" className="card-link">View All</Link>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Vehicle</th>
                  <th>Status</th>
                  <th>Breakdowns</th>
                  <th>Load</th>
                </tr>
              </thead>
              <tbody>
                {fleetSummary.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{v.vehicleCode}</div>
                      <div style={{ fontSize: 11.5, color: '#7c8594' }}>{v.name}</div>
                    </td>
                    <td><StatusBadge status={v.status} /></td>
                    <td>{v.breakdowns}</td>
                    <td><ProgressBar value={v.status === 'AVAILABLE' ? v.utilization : 0} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Bottom 3-Column Row matching reference */}
      <div className="grid-3">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Finance Overview</h2>
            <Link to="/finance" className="card-link">View All</Link>
          </div>
          <div className="summary-row">
            <span style={{ color: '#4b5563' }}>School Revenue</span>
            <strong>{formatINR(finance.schoolRevenue)}</strong>
          </div>
          <div className="summary-row">
            <span style={{ color: '#4b5563' }}>GST Collected</span>
            <strong>{formatINR(finance.gstCollected)}</strong>
          </div>
          <div className="summary-row">
            <span style={{ color: '#4b5563' }}>Govt RTO Fees (Separate)</span>
            <strong>{formatINR(finance.govtFees)}</strong>
          </div>
          <div className="summary-row">
            <span style={{ color: '#4b5563' }}>Vehicle Operating Cost</span>
            <strong style={{ color: '#b42318' }}>{formatINR(finance.vehicleOperatingCost)}</strong>
          </div>
          <div className="summary-row">
            <span>Outstanding Dues</span>
            <strong style={{ color: '#a16207' }}>{formatINR(finance.outstandingDues)}</strong>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Lesson Analysis</h2>
            <span style={{ fontSize: 11.5, color: '#7c8594' }}>This Month</span>
          </div>
          <PlannedVsActualChart data={monthlyTrend} />
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Enrollments by Course</h2>
            <span style={{ fontSize: 11.5, color: '#7c8594' }}>This Month</span>
          </div>
          <CourseDonutChart data={courseDistribution} />
        </div>
      </div>
    </div>
  );
}
