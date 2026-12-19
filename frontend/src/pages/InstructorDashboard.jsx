import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { localStore } from '../services/localStore';
import { useAuth } from '../context/AuthContext';
import OlaMapView from '../components/OlaMapView';

export default function InstructorDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [instructor, setInstructor] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [gpsStatus, setGpsStatus] = useState('Idle');
  const [lastGps, setLastGps] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const watchIdRef = useRef(null);

  const loadMyRoutes = async () => {
    setLoading(true);
    setError('');
    try {
      const instructorId = user?.instructor?.id || 1;
      const data = localStore.getMyRoutes(instructorId);
      setInstructor(data.instructor);
      const list = data.assignments || [];
      setAssignments(list);
      const active = list.find((a) => a.session_status === 'active');
      if (active) {
        setActiveSessionId(active.session_id);
        setSelectedRoute(active);
      }
    } catch (err) {
      setError(err.message || 'Failed to load assigned routes');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMyRoutes();
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const startGpsTracking = (sessionId) => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation not supported in this browser');
      return;
    }
    setGpsStatus('Foreground GPS Tracking Active');
    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const payload = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          speed: pos.coords.speed,
          heading: pos.coords.heading,
          altitude: pos.coords.altitude,
          timestamp: new Date(pos.timestamp).toISOString(),
        };
        setLastGps(payload);
        localStore.recordGps(sessionId, payload);
      },
      () => {
        setGpsStatus('GPS permission denied or unavailable');
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );
  };

  const stopGpsTracking = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGpsStatus('Stopped');
  };

  const handleStartTraining = async (assignment) => {
    setError('');
    try {
      const session = localStore.startTraining(
        assignment.assignment_id,
        user?.instructor?.id || 1
      );
      setActiveSessionId(session.id);
      setSelectedRoute(assignment);
      startGpsTracking(session.id);
      await loadMyRoutes();
    } catch (err) {
      setError(err.message || 'Failed to start training');
    }
  };

  const handleCompleteTraining = async (sessionId) => {
    setError('');
    try {
      localStore.completeTraining(sessionId);
      stopGpsTracking();
      setActiveSessionId(null);
      await loadMyRoutes();
    } catch (err) {
      setError(err.message || 'Failed to complete training');
    }
  };

  const upcoming = assignments.filter((a) => a.assignment_status === 'assigned');
  const active = assignments.filter((a) => a.assignment_status === 'in_progress');
  const completed = assignments.filter((a) => a.assignment_status === 'completed');

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1e3a8a]">
              DSMS Instructor Portal
            </p>
            <h1 className="text-xl font-bold text-slate-900">
              Welcome, {instructor?.name || user?.name}
            </h1>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-medium">
              GPS: {gpsStatus}
            </span>
            <button
              type="button"
              onClick={() => {
                stopGpsTracking();
                logout();
                navigate('/login');
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <p className="text-xs text-slate-500">Upcoming Sessions</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{upcoming.length}</p>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <p className="text-xs text-slate-500">Active Session</p>
            <p className="text-2xl font-bold text-[#1e3a8a] mt-1">{active.length}</p>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <p className="text-xs text-slate-500">Completed Sessions</p>
            <p className="text-2xl font-bold text-emerald-700 mt-1">{completed.length}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-6 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              My Assigned Routes ({assignments.length})
            </h2>

            {loading ? (
              <p className="text-sm text-slate-500">Loading assigned routes...</p>
            ) : assignments.length === 0 ? (
              <div className="p-6 rounded-xl border border-slate-200 text-sm text-slate-500">
                No routes assigned to your account yet.
              </div>
            ) : (
              assignments.map((item) => (
                <div
                  key={item.assignment_id}
                  className="p-4 rounded-xl border border-slate-200 bg-white space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">{item.route_name}</h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {item.starting_location} → {item.destination}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700">
                      {item.assignment_status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                    <div>Learner: {item.learner_name}</div>
                    <div>Vehicle: {item.vehicle_registration}</div>
                    <div>Date: {String(item.scheduled_date).slice(0, 10)}</div>
                    <div>
                      Time: {item.scheduled_start_time} - {item.scheduled_end_time}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSelectedRoute(item)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      View Route
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedRoute(item)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      View Map
                    </button>
                    {item.assignment_status === 'assigned' && (
                      <button
                        type="button"
                        onClick={() => handleStartTraining(item)}
                        className="px-3 py-1.5 rounded-lg bg-[#1e3a8a] text-white text-xs font-semibold hover:bg-blue-900"
                      >
                        Start Training
                      </button>
                    )}
                    {item.assignment_status === 'in_progress' && (
                      <button
                        type="button"
                        onClick={() => handleCompleteTraining(item.session_id || activeSessionId)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
                      >
                        Complete Training
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="lg:col-span-6 space-y-3">
            <OlaMapView route={selectedRoute} gpsLocation={lastGps} />
            <p className="text-[11px] text-slate-500">
              Note: Browser-based GPS tracking operates in the foreground while this tab is open.
              Continuous background tracking requires a native mobile app.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
