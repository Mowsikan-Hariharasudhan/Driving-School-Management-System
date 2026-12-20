import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Clock, Search, UserCheck, Car, X } from 'lucide-react';

const HOURS = Array.from({ length: 14 }, (_, i) => i + 6); // 6 AM - 7 PM

function formatHour(h) {
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hr12 = h % 12 === 0 ? 12 : h % 12;
  return `${hr12}:00 ${suffix}`;
}

export default function BookingWizardModal({
  open,
  onClose,
  bookForm,
  setBookForm,
  learners,
  routes,
  availability,
  onSubmit,
  submitting,
  err,
  setErr,
}) {
  const [step, setStep] = useState(1);
  const [learnerSearch, setLearnerSearch] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    if (open) {
      setStep(1);
      setLearnerSearch('');
      setShowAdvanced(false);
    }
  }, [open]);

  const filteredLearners = useMemo(() => {
    const q = learnerSearch.trim().toLowerCase();
    if (!q) return learners;
    return learners.filter(
      (l) =>
        l.user?.name?.toLowerCase().includes(q) ||
        l.learnerCode?.toLowerCase().includes(q)
    );
  }, [learners, learnerSearch]);

  if (!open) return null;

  const selectedLearner = learners.find((l) => l.id === bookForm.learnerId);
  const selectedInstructor = availability?.instructors?.find(
    (i) => i.id === bookForm.instructorId
  );
  const selectedVehicle = availability?.vehicles?.find(
    (v) => v.id === bookForm.vehicleId
  );
  const selectedRoute = routes.find((r) => r.id === bookForm.routeId);
  const durationLabel = bookForm.vehicleType === 'CAR' ? '45 min' : '30 min';

  const handleNextFromStep1 = () => {
    setErr('');
    if (!bookForm.learnerId) {
      setErr('Please select a learner to continue.');
      return;
    }
    if (!bookForm.date) {
      setErr('Please select a booking date.');
      return;
    }
    setStep(2);
  };

  const handleNextFromStep2 = () => {
    setErr('');
    if (!bookForm.instructorId) {
      setErr('Please select an available instructor.');
      return;
    }
    if (!bookForm.vehicleId) {
      setErr('Please select an available vehicle.');
      return;
    }
    setStep(3);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-box"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(920px, 95vw)',
          maxWidth: '920px',
          padding: 0,
          overflow: 'hidden',
          borderRadius: 12,
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 22px',
            borderBottom: '1px solid #DED5DC',
            background: '#fff',
          }}
        >
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: '#1f2937', margin: 0 }}>
              Book a Lesson
            </h3>
            <p style={{ fontSize: 12, color: '#6b7280', margin: '2px 0 0' }}>
              Step {step} of 3 —{' '}
              {step === 1
                ? 'Booking Details'
                : step === 2
                ? 'Time & Resources'
                : 'Review & Confirm'}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onClose}
            style={{ border: 'none', padding: 6 }}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* Stepper Bar */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 8,
            padding: '12px 22px',
            background: '#F3EDF2',
            borderBottom: '1px solid #DED5DC',
          }}
        >
          {[
            { num: 1, label: '1. Booking Details' },
            { num: 2, label: '2. Time & Resources' },
            { num: 3, label: '3. Review & Confirm' },
          ].map((s) => {
            const active = step === s.num;
            const done = step > s.num;
            return (
              <div
                key={s.num}
                style={{
                  padding: '8px 12px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: active || done ? 700 : 500,
                  background: active ? '#714B67' : done ? '#fff' : 'transparent',
                  color: active ? '#fff' : done ? '#714B67' : '#6b7280',
                  border: done ? '1px solid #DED5DC' : '1px solid transparent',
                  textAlign: 'center',
                }}
              >
                {s.label}
              </div>
            );
          })}
        </div>

        {/* Body */}
        <div style={{ padding: '20px 22px', maxHeight: '72vh', overflowY: 'auto' }}>
          {err && (
            <div
              style={{
                marginBottom: 14,
                padding: '10px 12px',
                borderRadius: 8,
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                fontSize: 12,
              }}
            >
              {err}
            </div>
          )}

          {/* STEP 1 */}
          {step === 1 && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: 20,
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="field">
                  <label>Search &amp; Select Learner</label>
                  <div style={{ position: 'relative', marginBottom: 6 }}>
                    <Search
                      size={14}
                      style={{
                        position: 'absolute',
                        left: 10,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: '#9ca3af',
                      }}
                    />
                    <input
                      type="text"
                      placeholder="Filter by name or code..."
                      value={learnerSearch}
                      onChange={(e) => setLearnerSearch(e.target.value)}
                      style={{ paddingLeft: 30, width: '100%' }}
                    />
                  </div>
                  <select
                    value={bookForm.learnerId}
                    onChange={(e) => setBookForm({ ...bookForm, learnerId: e.target.value })}
                  >
                    <option value="">Select learner...</option>
                    {filteredLearners.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.user?.name} ({l.learnerCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label>Booking Date</label>
                  <input
                    type="date"
                    value={bookForm.date}
                    onChange={(e) =>
                      setBookForm({ ...bookForm, date: e.target.value, vehicleId: '' })
                    }
                  />
                </div>

                <div className="field">
                  <label>Vehicle Type</label>
                  <div style={{ display: 'flex', gap: 10 }}>
                    {['CAR', 'SCOOTER'].map((vt) => {
                      const active = bookForm.vehicleType === vt;
                      return (
                        <button
                          key={vt}
                          type="button"
                          onClick={() =>
                            setBookForm({ ...bookForm, vehicleType: vt, vehicleId: '' })
                          }
                          style={{
                            flex: 1,
                            padding: '10px 12px',
                            borderRadius: 8,
                            fontSize: 13,
                            fontWeight: 600,
                            cursor: 'pointer',
                            border: active ? '1.5px solid #714B67' : '1px solid #DED5DC',
                            background: active ? '#F3EDF2' : '#fff',
                            color: active ? '#5B3A52' : '#374151',
                          }}
                        >
                          {vt === 'CAR' ? 'Car (45 min)' : 'Scooter (30 min)'}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Compact Summary */}
              <div
                style={{
                  background: '#F3EDF2',
                  border: '1px solid #DED5DC',
                  borderRadius: 10,
                  padding: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  height: 'fit-content',
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 700, color: '#5B3A52' }}>
                  Booking Summary
                </div>
                <div style={{ fontSize: 12, color: '#4b5563', display: 'grid', gap: 6 }}>
                  <div>
                    <strong>Learner:</strong> {selectedLearner?.user?.name || 'Not selected'}
                  </div>
                  <div>
                    <strong>Date:</strong> {bookForm.date}
                  </div>
                  <div>
                    <strong>Time Slot:</strong> {formatHour(bookForm.hour)}
                  </div>
                  <div>
                    <strong>Vehicle Type:</strong> {bookForm.vehicleType} ({durationLabel})
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* Time Slot */}
              <div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: '#374151',
                    marginBottom: 8,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Clock size={14} color="#714B67" /> Time Slot
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))',
                    gap: 8,
                  }}
                >
                  {HOURS.map((h) => {
                    const active = bookForm.hour === h;
                    return (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setBookForm({ ...bookForm, hour: h })}
                        style={{
                          padding: '8px 6px',
                          borderRadius: 8,
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                          border: active ? '1.5px solid #714B67' : '1px solid #DED5DC',
                          background: active ? '#714B67' : '#fff',
                          color: active ? '#fff' : '#374151',
                        }}
                      >
                        {formatHour(h)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Learner Overlap Conflict Banner */}
              {availability?.learnerConflict && (
                <div className="alert alert-error" style={{ marginBottom: 0 }}>
                  This learner already has lesson <strong>{availability.learnerConflict.lessonCode}</strong> with{' '}
                  <strong>{availability.learnerConflict.instructorName}</strong> overlapping this time slot. Pick a different time.
                </div>
              )}

              {/* Instructor */}
              <div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: '#374151',
                    marginBottom: 8,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <UserCheck size={14} color="#714B67" /> Instructor
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))',
                    gap: 8,
                  }}
                >
                  {(availability?.instructors || []).map((ins) => {
                    const disabled = !ins.available;
                    const active = bookForm.instructorId === ins.id;
                    return (
                      <button
                        key={ins.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => setBookForm({ ...bookForm, instructorId: ins.id })}
                        style={{
                          textAlign: 'left',
                          padding: '10px 12px',
                          borderRadius: 8,
                          cursor: disabled ? 'not-allowed' : 'pointer',
                          opacity: disabled ? 0.55 : 1,
                          border: active ? '1.5px solid #714B67' : '1px solid #DED5DC',
                          background: disabled ? '#f3f4f6' : active ? '#F3EDF2' : '#fff',
                        }}
                      >
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#1f2937' }}>
                          {ins.name}
                        </div>
                        <div style={{ fontSize: 11, color: disabled ? '#6b7280' : '#15803d', marginTop: 2 }}>
                          {disabled ? ins.reason || 'Unavailable' : 'Available'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Vehicle */}
              <div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: '#374151',
                    marginBottom: 8,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Car size={14} color="#714B67" /> Vehicle ({bookForm.vehicleType})
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                    gap: 8,
                  }}
                >
                  {(availability?.vehicles || []).map((v) => {
                    const disabled = !v.available;
                    const active = bookForm.vehicleId === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => setBookForm({ ...bookForm, vehicleId: v.id })}
                        style={{
                          textAlign: 'left',
                          padding: '10px 12px',
                          borderRadius: 8,
                          cursor: disabled ? 'not-allowed' : 'pointer',
                          opacity: disabled ? 0.55 : 1,
                          border: active ? '1.5px solid #714B67' : '1px solid #DED5DC',
                          background: disabled ? '#f3f4f6' : active ? '#F3EDF2' : '#fff',
                        }}
                      >
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#1f2937' }}>
                          {v.registrationNo}
                        </div>
                        <div style={{ fontSize: 11, color: '#6b7280' }}>{v.name}</div>
                        <div style={{ fontSize: 11, color: disabled ? '#b45309' : '#15803d', marginTop: 2 }}>
                          {disabled ? v.reason || v.status : 'Available'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Collapsible Advanced Options */}
              <div style={{ borderTop: '1px solid #DED5DC', paddingTop: 12 }}>
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    fontSize: 12,
                    fontWeight: 600,
                    color: '#714B67',
                    cursor: 'pointer',
                  }}
                >
                  {showAdvanced ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  Advanced Options (Training Route &amp; Instructions)
                </button>

                {showAdvanced && (
                  <div className="form-grid" style={{ marginTop: 12 }}>
                    <div className="field">
                      <label>Training Route (Optional)</label>
                      <select
                        value={bookForm.routeId || ''}
                        onChange={(e) => setBookForm({ ...bookForm, routeId: e.target.value })}
                      >
                        <option value="">No specific route</option>
                        {routes.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} ({r.originName} → {r.destName})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label>Office Instructions (Optional)</label>
                      <input
                        type="text"
                        placeholder="e.g. Focus on parallel parking"
                        value={bookForm.instructions || ''}
                        onChange={(e) =>
                          setBookForm({ ...bookForm, instructions: e.target.value })
                        }
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 3 */}
          {step === 3 && (
            <div
              style={{
                background: '#F3EDF2',
                border: '1px solid #DED5DC',
                borderRadius: 10,
                padding: 18,
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 12,
                fontSize: 13,
              }}
            >
              <div>
                <strong>Learner:</strong> {selectedLearner?.user?.name} ({selectedLearner?.learnerCode})
              </div>
              <div>
                <strong>Date:</strong> {bookForm.date}
              </div>
              <div>
                <strong>Time:</strong> {formatHour(bookForm.hour)}
              </div>
              <div>
                <strong>Duration:</strong> {durationLabel}
              </div>
              <div>
                <strong>Instructor:</strong> {selectedInstructor?.name}
              </div>
              <div>
                <strong>Vehicle:</strong> {selectedVehicle?.registrationNo} ({selectedVehicle?.name})
              </div>
              {selectedRoute && (
                <div>
                  <strong>Training Route:</strong> {selectedRoute.name}
                </div>
              )}
              {bookForm.instructions && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <strong>Office Instructions:</strong> {bookForm.instructions}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '14px 22px',
            borderTop: '1px solid #DED5DC',
            background: '#fff',
          }}
        >
          <div>
            {step > 1 && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setErr('');
                  setStep((s) => s - 1);
                }}
              >
                Back
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            {step < 3 ? (
              <button
                type="button"
                className="btn btn-primary"
                style={{ background: '#714B67', borderColor: '#714B67' }}
                onClick={step === 1 ? handleNextFromStep1 : handleNextFromStep2}
              >
                Continue
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={submitting}
                style={{ background: '#714B67', borderColor: '#714B67' }}
                onClick={onSubmit}
              >
                {submitting ? 'Confirming...' : 'Confirm Booking'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
