import { useEffect, useState } from 'react';
import { Award, CheckCircle, Plus } from 'lucide-react';
import { api, formatDateTime } from '../services/api';
import { useAuth } from '../context/AuthContext';
import ProgressBar from '../components/ProgressBar';
import Modal from '../components/Modal';

const QUIZ_QUESTIONS = [
  { q: 'What does an octagonal red sign indicate?', opts: ['Give Way', 'STOP completely', 'No Parking', 'Hospital Ahead'], ans: 1 },
  { q: 'Minimum waiting period after Learner’s Licence before RTO driving test?', opts: ['7 days', '15 days', '30 days', '60 days'], ans: 2 },
  { q: 'How long is a Learner’s Licence valid in India?', opts: ['3 months', '6 months', '1 year', '2 years'], ans: 1 },
  { q: 'When overtaking a vehicle, you should generally pass from the:', opts: ['Right side', 'Left side', 'Shoulder', 'Any side'], ans: 0 },
  { q: 'A flashing yellow traffic signal means:', opts: ['Stop immediately', 'Speed up', 'Slow down & proceed cautiously', 'Turn left only'], ans: 2 },
];

export default function TrainingPage() {
  const { user } = useAuth();
  const isLearner = user?.subRole === 'LEARNER';
  const canRateSkills = user?.role === 'ADMIN' || user?.subRole === 'INSTRUCTOR' || user?.subRole === 'STAFF';
  const [learners, setLearners] = useState([]);
  const [selectedLearnerId, setSelectedLearnerId] = useState('');
  const [answers, setAnswers] = useState({});
  const [quizResult, setQuizResult] = useState(null);
  const [ratingLearner, setRatingLearner] = useState(null);
  const [skillForm, setSkillForm] = useState({ skillName: 'Steering Control', rating: 3, note: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    api.get('/learners').then((r) => {
      setLearners(r.data);
      if (r.data[0]) setSelectedLearnerId(r.data[0].id);
    }).catch((e) => setErr(e.message));
  }, []);

  async function submitQuiz() {
    setErr('');
    const score = QUIZ_QUESTIONS.reduce((s, q, i) => s + (answers[i] === q.ans ? 1 : 0), 0);
    try {
      const res = await api.post(`/learners/${selectedLearnerId}/practice-tests`, {
        score,
        totalQuestions: QUIZ_QUESTIONS.length,
      });
      setQuizResult(res.data);
      const refreshed = await api.get('/learners');
      setLearners(refreshed.data);
    } catch (e) { setErr(e.message); }
  }

  async function submitSkill(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      await api.post(`/learners/${ratingLearner.id}/skills`, {
        skillName: skillForm.skillName,
        rating: Number(skillForm.rating),
        note: skillForm.note,
      });
      setMsg(`Updated "${skillForm.skillName}" (${skillForm.rating}/5) for ${ratingLearner.user.name}.`);
      setRatingLearner(null);
      setSkillForm({ skillName: 'Steering Control', rating: 3, note: '' });
      const refreshed = await api.get('/learners');
      setLearners(refreshed.data);
    } catch (e2) { setErr(e2.message); }
  }

  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row"><h1 className="page-title">Training, Skills & Practice Test</h1></div>
      </div>

      {err && <div className="alert alert-error">{err}</div>}
      {msg && <div className="alert alert-success">{msg}</div>}

      <div className="grid-2">
        <div className="card">
          <div className="card-header"><h2 className="card-title">Learner Skill Progress (Shared for Instructors & Parents)</h2></div>
          {learners.map((l) => (
            <div key={l.id} style={{ padding: '10px 0', borderBottom: '1px solid #f0f1f4' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                <strong>{l.user.name} <small style={{ color: '#7c8594' }}>({l.learnerCode})</small></strong>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className={l.testReadinessScore >= 60 ? 'badge badge-green' : 'badge badge-amber'}>
                    {l.testReadinessScore >= 60 ? 'Ready for LL Test' : 'Needs Practice'} ({l.testReadinessScore}%)
                  </span>
                  {canRateSkills && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '2px 8px', fontSize: 11 }}
                      onClick={() => setRatingLearner(l)}
                    >
                      <Plus size={11} /> Rate Skill
                    </button>
                  )}
                </div>
              </div>
              {l.skillProgress.length === 0 ? (
                <div style={{ fontSize: 12, color: '#7c8594' }}>No skill ratings yet.</div>
              ) : (
                l.skillProgress.map((s) => (
                  <div key={s.id} style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 8, alignItems: 'center', marginBottom: 4, fontSize: 12 }}>
                    <span style={{ color: '#4b5563' }}>{s.skillName}</span>
                    <ProgressBar value={(s.rating / 5) * 100} />
                  </div>
                ))
              )}
            </div>
          ))}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Award size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              {isLearner ? 'Road Signs & Rules Practice Test' : 'LL Practice Test Readiness Summary'}
            </h2>
          </div>

          {isLearner ? (
            <>
              {QUIZ_QUESTIONS.map((q, idx) => (
                <div key={idx} style={{ marginBottom: 12, paddingBottom: 10, borderBottom: '1px solid #f0f1f4' }}>
                  <div style={{ fontWeight: 600, marginBottom: 6, fontSize: 12.5 }}>{idx + 1}. {q.q}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    {q.opts.map((opt, oi) => (
                      <label key={oi} style={{ fontSize: 12, display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name={`q-${idx}`}
                          checked={answers[idx] === oi}
                          onChange={() => setAnswers({ ...answers, [idx]: oi })}
                        />
                        {opt}
                      </label>
                    ))}
                  </div>
                </div>
              ))}

              <button className="btn btn-primary" onClick={submitQuiz}><CheckCircle size={14} /> Submit Practice Test</button>

              {quizResult && (
                <div className={`alert ${quizResult.passed ? 'alert-success' : 'alert-error'}`} style={{ marginTop: 12 }}>
                  Score: <strong>{quizResult.attempt.score}/{quizResult.attempt.totalQuestions} ({quizResult.percent}%)</strong> —{' '}
                  {quizResult.passed ? 'Passed! Ready for real LL test.' : 'Keep practising traffic signs.'}
                </div>
              )}
            </>
          ) : (
            <div>
              <p style={{ fontSize: 12.5, color: '#6b7280', marginBottom: 12 }}>
                Practice tests are taken directly by learners from their own account. Below are the latest recorded results.
              </p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Learner</th>
                      <th>Latest Score</th>
                      <th>Taken</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {learners.map((l) => {
                      const latest = l.practiceTests?.[0];
                      return (
                        <tr key={l.id}>
                          <td><strong>{l.user.name}</strong></td>
                          <td>{latest ? `${latest.score}/${latest.totalQuestions}` : '—'}</td>
                          <td style={{ color: '#6b7280', fontSize: 12 }}>{latest ? formatDateTime(latest.takenAt) : 'Not attempted'}</td>
                          <td>
                            {latest ? (
                              <span className={latest.passed ? 'badge badge-green' : 'badge badge-red'}>
                                {latest.passed ? 'Ready' : 'Retry'}
                              </span>
                            ) : (
                              <span className="badge badge-gray">Pending</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      <Modal open={Boolean(ratingLearner)} title={`Rate Skill — ${ratingLearner?.user?.name}`} onClose={() => setRatingLearner(null)}>
        <form onSubmit={submitSkill} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            <div className="field">
              <label>Skill</label>
              <select value={skillForm.skillName} onChange={(e) => setSkillForm({ ...skillForm, skillName: e.target.value })}>
                <option>Steering Control</option>
                <option>Reverse Parking</option>
                <option>Hill Start</option>
                <option>Lane Discipline</option>
                <option>Traffic Signs &amp; Signals</option>
                <option>Scooter Balance</option>
                <option>Highway Confidence</option>
              </select>
            </div>
            <div className="field">
              <label>Rating (1 = Needs Work, 5 = Mastered)</label>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '4px 0' }}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setSkillForm({ ...skillForm, rating: star })}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 22,
                      lineHeight: 1,
                      padding: 0,
                      color: star <= Number(skillForm.rating) ? '#f59e0b' : '#d1d5db',
                    }}
                    aria-label={`Rate ${star} stars`}
                  >
                    ★
                  </button>
                ))}
                <span style={{ fontSize: 12, color: '#6b7280', marginLeft: 4 }}>
                  {skillForm.rating}/5
                </span>
              </div>
            </div>
          </div>
          <div className="field">
            <label>Instructor Note</label>
            <textarea rows={2} placeholder="e.g., Clutch control improved on incline" value={skillForm.note} onChange={(e) => setSkillForm({ ...skillForm, note: e.target.value })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setRatingLearner(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Skill Rating</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
