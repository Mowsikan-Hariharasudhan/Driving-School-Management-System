import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { localStore } from '../services/localStore';
import { olaClientService } from '../services/olaClientService';
import { useAuth } from '../context/AuthContext';
import OlaMapView from '../components/OlaMapView';

function formatDistance(meters) {
  if (!meters) return 'Pending Ola Maps';
  return `${(meters / 1000).toFixed(1)} km`;
}

function formatDuration(seconds) {
  if (!seconds) return 'Pending Ola Maps';
  return `${Math.round(seconds / 60)} min`;
}

export default function AdminRouteAllocation() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [routes, setRoutes] = useState([]);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [instructors, setInstructors] = useState([]);
  const [selectedInstructorId, setSelectedInstructorId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [learnerName, setLearnerName] = useState('Learner 01');
  const [vehicleRegistration, setVehicleRegistration] = useState('TN-41-DS-1001');

  const [loading, setLoading] = useState(true);
  const [allocating, setAllocating] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [startQuery, setStartQuery] = useState('');
  const [endQuery, setEndQuery] = useState('');
  const [startSuggestions, setStartSuggestions] = useState([]);
  const [endSuggestions, setEndSuggestions] = useState([]);
  const [searchingType, setSearchingType] = useState(null);
  const [verifiedStart, setVerifiedStart] = useState(null);
  const [verifiedEnd, setVerifiedEnd] = useState(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const loadedRoutes = localStore.getRoutes();
      const loadedInstructors = localStore.getInstructors();
      setRoutes(loadedRoutes);
      setInstructors(loadedInstructors);
      if (!selectedRoute && loadedRoutes.length) {
        setSelectedRoute(loadedRoutes[0]);
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load data' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!selectedRoute) return;
    setStartQuery(selectedRoute.starting_location || '');
    setEndQuery(selectedRoute.destination || '');
    setStartSuggestions([]);
    setEndSuggestions([]);
    setVerifiedStart(selectedRoute.start_location_meta || null);
    setVerifiedEnd(selectedRoute.end_location_meta || null);
  }, [selectedRoute?.id]);

  useEffect(() => {
    const q = startQuery.trim();
    if (q.length < 3 || verifiedStart?.place_name === q) return;
    const timer = setTimeout(() => {
      handleSearchPlaces('start', q);
    }, 350);
    return () => clearTimeout(timer);
  }, [startQuery]);

  useEffect(() => {
    const q = endQuery.trim();
    if (q.length < 3 || verifiedEnd?.place_name === q) return;
    const timer = setTimeout(() => {
      handleSearchPlaces('end', q);
    }, 350);
    return () => clearTimeout(timer);
  }, [endQuery]);

  const handleSearchPlaces = async (type, query) => {
    setResolveError(null);
    setSearchingType(type);
    try {
      const results = await olaClientService.autocomplete(query);
      if (type === 'start') setStartSuggestions(results);
      else setEndSuggestions(results);
    } catch (err) {
      setResolveError(err.message);
    } finally {
      setSearchingType(null);
    }
  };

  const handleSelectPlace = async (type, suggestion) => {
    setResolveError(null);
    try {
      const details = await olaClientService.getPlaceDetails(suggestion.place_id);
      if (type === 'start') {
        setVerifiedStart(details);
        setStartSuggestions([]);
        setStartQuery(details.place_name);
      } else {
        setVerifiedEnd(details);
        setEndSuggestions([]);
        setEndQuery(details.place_name);
      }
    } catch (err) {
      setResolveError(err.message);
    }
  };

  const handleGenerateDrivingRoute = async () => {
    if (!selectedRoute) return;
    if (!verifiedStart || !verifiedEnd) {
      setResolveError('Please search and select both Start and Destination locations first.');
      return;
    }
    setResolving(true);
    setResolveError(null);
    try {
      const result = await olaClientService.generateDrivingRoute({
        origin: verifiedStart,
        destination: verifiedEnd,
      });
      const updated = localStore.updateRouteWithVerifiedGeometry(selectedRoute.id, {
        startMeta: verifiedStart,
        endMeta: verifiedEnd,
        geometry: result.geometry,
        distanceM: result.distanceM,
        durationS: result.durationS,
      });
      setRoutes((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setSelectedRoute(updated);
      setFeedback({ type: 'success', text: `Generated real driving route for "${updated.route_name}".` });
    } catch (err) {
      setResolveError(err.message || 'Failed to generate driving route via Ola Maps');
    } finally {
      setResolving(false);
    }
  };

  const openAssignModal = async () => {
    setFeedback(null);
    setSelectedInstructorId(null);
    setModalOpen(true);
    setInstructors(localStore.getAvailableInstructors(scheduledDate, startTime, endTime));
  };

  const handleAllocate = async () => {
    if (!selectedRoute || !selectedInstructorId) return;
    setAllocating(true);
    setFeedback(null);
    try {
      localStore.allocateRoute({
        routeId: selectedRoute.id,
        instructorId: selectedInstructorId,
        scheduledDate,
        scheduledStartTime: startTime,
        scheduledEndTime: endTime,
        learnerName,
        vehicleRegistration,
      });
      setModalOpen(false);
      setFeedback({ type: 'success', text: `Allocated "${selectedRoute.route_name}" successfully.` });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.message || 'Failed to allocate route',
      });
    } finally {
      setAllocating(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1e3a8a]">
              DSMS Admin Portal
            </p>
            <h1 className="text-xl font-bold text-slate-900">Route Allocation</h1>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-slate-600">{user?.name}</span>
            <button
              type="button"
              onClick={() => {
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

      <main className="max-w-7xl mx-auto px-6 py-6 space-y-4">
        {feedback && (
          <div
            className={`p-3 rounded-lg border text-sm ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT SECTION: Available Training Routes */}
          <section className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Pollachi Training Routes ({routes.length})
              </h2>
            </div>

            {loading ? (
              <p className="text-sm text-slate-500">Loading routes...</p>
            ) : (
              <div className="space-y-3 max-h-[72vh] overflow-y-auto pr-1">
                {routes.map((route) => {
                  const isSelected = selectedRoute?.id === route.id;
                  return (
                    <button
                      key={route.id}
                      type="button"
                      onClick={() => {
                        setSelectedRoute(route);
                        setResolveError(null);
                      }}
                      className={`w-full text-left p-4 rounded-xl border transition ${
                        isSelected
                          ? 'border-[#1e3a8a] bg-blue-50/40 ring-1 ring-[#1e3a8a]'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">{route.route_name}</h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                            route.status === 'assigned'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {route.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        {route.starting_location} → {route.destination}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-slate-600">
                        <span className="px-2 py-0.5 rounded bg-slate-100">
                          {formatDistance(route.estimated_distance_m)}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100">
                          {formatDuration(route.estimated_duration_s)}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100">{route.difficulty}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-100">
                          {route.vehicle_category}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* RIGHT SECTION: Ola Maps & Assign Action */}
          <section className="lg:col-span-7 space-y-4">
            <OlaMapView
              route={selectedRoute}
              onResolveRoute={handleGenerateDrivingRoute}
              resolving={resolving}
              resolveError={resolveError}
            />

            {selectedRoute && (
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Location Picker &amp; Driving Route Generator
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-700">
                      Start Location ({selectedRoute.starting_location})
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder={selectedRoute.starting_location}
                        value={startQuery}
                        onChange={(e) => setStartQuery(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                      />
                      <button
                        type="button"
                        disabled={searchingType === 'start'}
                        onClick={() => handleSearchPlaces('start', startQuery || selectedRoute.starting_location)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-xs font-medium text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                      >
                        {searchingType === 'start' ? 'Searching...' : 'Search'}
                      </button>
                    </div>
                    {startSuggestions.length > 0 && (
                      <div className="border border-slate-200 rounded-lg max-h-36 overflow-y-auto divide-y divide-slate-100">
                        {startSuggestions.map((s) => (
                          <button
                            key={s.place_id}
                            type="button"
                            onClick={() => handleSelectPlace('start', s)}
                            className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-blue-50"
                          >
                            <div className="font-medium text-slate-900">{s.place_name}</div>
                            <div className="text-[11px] text-slate-500">{s.formatted_address}</div>
                          </button>
                        ))}
                      </div>
                    )}
                    {verifiedStart && (
                      <p className="text-[11px] text-emerald-700">
                        Verified: {verifiedStart.latitude.toFixed(5)}, {verifiedStart.longitude.toFixed(5)}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-700">
                      Destination ({selectedRoute.destination})
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder={selectedRoute.destination}
                        value={endQuery}
                        onChange={(e) => setEndQuery(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                      />
                      <button
                        type="button"
                        disabled={searchingType === 'end'}
                        onClick={() => handleSearchPlaces('end', endQuery || selectedRoute.destination)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-xs font-medium text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                      >
                        {searchingType === 'end' ? 'Searching...' : 'Search'}
                      </button>
                    </div>
                    {endSuggestions.length > 0 && (
                      <div className="border border-slate-200 rounded-lg max-h-36 overflow-y-auto divide-y divide-slate-100">
                        {endSuggestions.map((s) => (
                          <button
                            key={s.place_id}
                            type="button"
                            onClick={() => handleSelectPlace('end', s)}
                            className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-blue-50"
                          >
                            <div className="font-medium text-slate-900">{s.place_name}</div>
                            <div className="text-[11px] text-slate-500">{s.formatted_address}</div>
                          </button>
                        ))}
                      </div>
                    )}
                    {verifiedEnd && (
                      <p className="text-[11px] text-emerald-700">
                        Verified: {verifiedEnd.latitude.toFixed(5)}, {verifiedEnd.longitude.toFixed(5)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={resolving || !verifiedStart || !verifiedEnd}
                    onClick={handleGenerateDrivingRoute}
                    className="px-3.5 py-1.5 rounded-lg bg-[#1e3a8a] text-white text-xs font-semibold hover:bg-blue-900 disabled:opacity-50"
                  >
                    {resolving ? 'Generating Route...' : 'Confirm & Generate Driving Route'}
                  </button>
                </div>
              </div>
            )}

            {selectedRoute && (
              <div className="p-4 rounded-xl border border-slate-200 bg-white flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500">Selected Route</p>
                  <p className="text-sm font-semibold text-slate-900">{selectedRoute.route_name}</p>
                </div>
                <button
                  type="button"
                  onClick={openAssignModal}
                  className="px-4 py-2 rounded-lg bg-[#1e3a8a] text-white text-sm font-semibold hover:bg-blue-900"
                >
                  Assign Instructor
                </button>
              </div>
            )}
          </section>
        </div>
      </main>

      {/* INSTRUCTOR SELECTION MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full p-6 space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Assign Instructor — {selectedRoute?.route_name}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-sm text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Start Time</label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">End Time</label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Learner Name</label>
                <input
                  type="text"
                  value={learnerName}
                  onChange={(e) => setLearnerName(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Vehicle Registration
                </label>
                <input
                  type="text"
                  value={vehicleRegistration}
                  onChange={(e) => setVehicleRegistration(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-64 overflow-y-auto">
              {instructors.map((ins) => {
                const unavailable = ins.is_available === false || ins.availableForSlot === false;
                const isSelected = selectedInstructorId === ins.id;
                return (
                  <button
                    key={ins.id}
                    type="button"
                    disabled={unavailable}
                    onClick={() => setSelectedInstructorId(ins.id)}
                    className={`text-left p-3 rounded-xl border transition ${
                      unavailable
                        ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                        : isSelected
                        ? 'border-[#1e3a8a] bg-blue-50/50 ring-1 ring-[#1e3a8a]'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900">{ins.name}</span>
                      <span className="text-xs font-mono text-slate-500">{ins.instructor_code}</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{ins.vehicle_category}</p>
                    <div className="mt-2 flex items-center justify-between text-[11px]">
                      <span className={unavailable ? 'text-rose-600 font-medium' : 'text-emerald-700 font-medium'}>
                        {unavailable ? 'Unavailable' : 'Available'}
                      </span>
                      <span className="text-slate-500">
                        Assigned: {ins.assigned_routes_count ?? 0}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedInstructorId || allocating}
                onClick={handleAllocate}
                className="px-4 py-2 rounded-lg bg-[#1e3a8a] text-white text-xs font-semibold hover:bg-blue-900 disabled:opacity-50"
              >
                {allocating ? 'Allocating...' : 'Allocate Route'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
