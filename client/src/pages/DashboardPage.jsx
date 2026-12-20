import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Settings, Filter, Star, CarFront, X, Check, Trash2, BookmarkPlus } from 'lucide-react';
import { api, formatDateTime, formatINR } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { KpiCard } from '../components/KpiCard';
import StatusBadge from '../components/StatusBadge';
import ProgressBar from '../components/ProgressBar';
import { PlannedVsActualChart, CourseDonutChart, FinanceBreakdownBar } from '../components/Charts';
import { DashboardSkeleton } from '../components/SkeletonLoader';

const PERIOD_OPTIONS = [
  { key: 'month', label: 'This Month' },
  { key: 'week', label: 'This Week' },
  { key: 'today', label: 'Today' },
  { key: 'all', label: 'All Time' },
];

const FAV_STORAGE_KEY = 'firstgear_dash_favorites';

const DEFAULT_FAVS = [
  { id: 'fav-today', label: "Today's Overview", search: '', period: 'today' },
  { id: 'fav-week', label: 'This Week View', search: '', period: 'week' },
  { id: 'fav-completed', label: 'Completed Lessons', search: 'COMPLETED', period: 'all' },
];

function readFavorites() {
  try {
    const raw = localStorage.getItem(FAV_STORAGE_KEY);
    return raw ? JSON.parse(raw) : DEFAULT_FAVS;
  } catch {
    return DEFAULT_FAVS;
  }
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [period, setPeriod] = useState('month');
  const [filterOpen, setFilterOpen] = useState(false);
  const [favOpen, setFavOpen] = useState(false);
  const [favorites, setFavorites] = useState(() => readFavorites());
  const [error, setError] = useState('');

  const filterRef = useRef(null);
  const favRef = useRef(null);

  useEffect(() => {
    function onOutside(e) {
      if (filterRef.current && !filterRef.current.contains(e.target)) setFilterOpen(false);
      if (favRef.current && !favRef.current.contains(e.target)) setFavOpen(false);
    }
    function onKey(e) {
      if (e.key === 'Escape') {
        setFilterOpen(false);
        setFavOpen(false);
      }
    }
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  function saveFavorites(next) {
    setFavorites(next);
    try {
      localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }

  function addCurrentAsFavorite() {
    const pLabel = PERIOD_OPTIONS.find((p) => p.key === period)?.label || 'This Month';
    const label = search.trim() ? `"${search.trim()}" · ${pLabel}` : pLabel;
    const item = { id: `fav-${Date.now()}`, label, search: search.trim(), period };
    saveFavorites([item, ...favorites.filter((f) => f.label !== label)].slice(0, 8));
  }

  function applyFavorite(fav) {
    setSearch(fav.search || '');
    setPeriod(fav.period || 'month');
    setFavOpen(false);
  }

  function removeFavorite(id) {
    saveFavorites(favorites.filter((f) => f.id !== id));
  }

  useEffect(() => {
    if (user?.role === 'USER') return;
    let active = true;
    setRefreshing(true);
    setError('');
    api.get(`/analytics/dashboard?period=${period}`)
      .then((res) => { if (active) setData(res.data); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setRefreshing(false); });
    return () => { active = false; };
  }, [user, period]);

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

  const { kpis, finance, courseDistribution, monthlyTrend, recentLessons, fleetSummary, sparklines, periodLabel } = data;
  const activePeriodLabel = PERIOD_OPTIONS.find((p) => p.key === period)?.label || 'This Month';
  const lessonCardTitle =
    period === 'today' ? "Today's Lessons" : period === 'week' ? 'Week Lessons' : period === 'month' ? 'Month Lessons' : 'Total Lessons';
  const q = search.trim().toLowerCase();

  const filteredLessons = recentLessons.filter((l) => {
    if (!q) return true;
    return (
      l.lessonCode.toLowerCase().includes(q) ||
      l.learnerName.toLowerCase().includes(q) ||
      l.courseName.toLowerCase().includes(q) ||
      l.status.toLowerCase().includes(q) ||
      (l.instructorName || '').toLowerCase().includes(q)
    );
  });

  const filteredFleet = fleetSummary.filter((v) => {
    if (!q) return true;
    return (
      v.vehicleCode.toLowerCase().includes(q) ||
      v.name.toLowerCase().includes(q) ||
      v.status.toLowerCase().includes(q)
    );
  });

  return (
    <div style={{ opacity: refreshing ? 0.72 : 1, transition: 'opacity 0.16s ease' }}>
      {/* Control Bar */}
      <div className="control-bar" style={{ gap: 10 }}>
        <div className="page-title-row">
          <h1 className="page-title" style={{ fontSize: 18 }}>Driving School Dashboard</h1>
          {user?.role === 'ADMIN' && (
            <Link to="/config" title="Open Configuration" style={{ display: 'inline-flex', color: '#6b7280' }}>
              <Settings size={15} />
            </Link>
          )}
          {refreshing && <span className="badge badge-purple" style={{ fontSize: 10 }}>Updating...</span>}
        </div>
        <div className="control-actions" style={{ gap: 7, flexWrap: 'wrap' }}>
          <div className="search-box" style={{ minWidth: 185, width: 210, padding: '5px 9px' }}>
            <Search size={13.5} color="#9ca3af" />
            <input
              placeholder="Search lessons, fleet..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                title="Clear search"
                style={{ border: 'none', background: 'transparent', color: '#9ca3af', cursor: 'pointer', display: 'inline-flex', padding: 0 }}
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Period Filter Dropdown */}
          <div ref={filterRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className={`btn${filterOpen ? ' btn-primary' : ''}`}
              onClick={() => { setFilterOpen((v) => !v); setFavOpen(false); }}
            >
              <Filter size={13} /> {activePeriodLabel}
            </button>
            {filterOpen && (
              <div className="topbar-popover" style={{ width: 190, top: 38, zIndex: 55 }}>
                <div className="popover-header">
                  <strong>Filter Period</strong>
                </div>
                <div style={{ padding: 6 }}>
                  {PERIOD_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      className="account-menu-item"
                      onClick={() => { setPeriod(opt.key); setFilterOpen(false); }}
                      style={{ justifyContent: 'space-between' }}
                    >
                      <span>{opt.label}</span>
                      {period === opt.key && <Check size={14} color="#624461" />}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          
        </div>
      </div>

      {/* 5 Live Period-Aware KPI Cards */}
      <div className="kpi-grid">
        <KpiCard
          label="Active Enrollments"
          value={kpis.activeEnrollments}
          sub={activePeriodLabel}
          variant="sparkGreen"
          series={sparklines?.lessons || []}
        />
        <KpiCard
          label={lessonCardTitle}
          value={kpis.periodLessons ?? kpis.todayLessons}
          sub={`${kpis.scheduledLessons ?? 0} scheduled · ${kpis.completedLessons ?? 0} done`}
          variant="sparkPurple"
          series={sparklines?.completed || []}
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
          value={kpis.totalTestsTaken > 0 ? `${kpis.firstAttemptPassRate}%` : '—'}
          sub={kpis.totalTestsTaken > 0 ? `${kpis.passedTests}/${kpis.totalTestsTaken} passed` : 'No tests in period'}
          variant="ringGreen"
          percent={kpis.firstAttemptPassRate}
        />
        <KpiCard
          label="Enquiry Conversion"
          value={kpis.totalEnquiries > 0 ? `${kpis.conversionRate}%` : '—'}
          sub={kpis.totalEnquiries > 0 ? `${kpis.convertedEnquiries}/${kpis.totalEnquiries} converted` : 'No enquiries in period'}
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
                {filteredLessons.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', color: '#7c8594', padding: 18 }}>
                      No lessons match <strong>{search || activePeriodLabel}</strong>.
                    </td>
                  </tr>
                ) : (
                  filteredLessons.map((l) => (
                    <tr key={l.id}>
                      <td><Link to="/scheduling" className="ref-link">{l.lessonCode}</Link></td>
                      <td>{l.learnerName}</td>
                      <td>{l.courseName}</td>
                      <td><StatusBadge status={l.status} /></td>
                      <td><ProgressBar value={l.progress} /></td>
                      <td style={{ whiteSpace: 'nowrap', color: '#4b5563' }}>{formatDateTime(l.startTime)}</td>
                    </tr>
                  ))
                )}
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
                {filteredFleet.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: '#7c8594', padding: 18 }}>
                      No vehicles match <strong>{search}</strong>.
                    </td>
                  </tr>
                ) : (
                  filteredFleet.map((v) => (
                    <tr key={v.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{v.vehicleCode}</div>
                        <div style={{ fontSize: 11.5, color: '#7c8594' }}>{v.name}</div>
                      </td>
                      <td><StatusBadge status={v.status} /></td>
                      <td>{v.breakdowns}</td>
                      <td><ProgressBar value={v.status === 'AVAILABLE' ? v.utilization : 0} /></td>
                    </tr>
                  ))
                )}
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
          <FinanceBreakdownBar
            revenue={finance.schoolRevenue}
            govtFees={finance.govtFees}
            operatingCost={finance.vehicleOperatingCost}
            dues={finance.outstandingDues}
          />
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Lesson Analysis</h2>
            <span style={{ fontSize: 11.5, color: '#7c8594' }}>{periodLabel || activePeriodLabel}</span>
          </div>
          <PlannedVsActualChart data={monthlyTrend} />
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Enrollments by Course</h2>
            <span style={{ fontSize: 11.5, color: '#7c8594' }}>{periodLabel || activePeriodLabel}</span>
          </div>
          <CourseDonutChart data={courseDistribution} />
        </div>
      </div>
    </div>
  );
}
