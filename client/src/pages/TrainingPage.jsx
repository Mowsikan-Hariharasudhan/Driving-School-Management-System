import { useEffect, useState } from 'react';
import { Award, CheckCircle } from 'lucide-react';
import { api, formatDateTime } from '../services/api';
import { useAuth } from '../context/AuthContext';
import ProgressBar from '../components/ProgressBar';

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
  const [learners, setLearners] = useState([]);
  const [selectedLearnerId, setSelectedLearnerId] = useState('');
  const [answers, setAnswers] = useState({});
  const [quizResult, setQuizResult] = useState(null);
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

  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row"><h1 className="page-title">Training, Skills & Practice Test</h1></div>
      </div>

      {err && <div className="alert alert-error">{err}</div>}

      <div className="grid-2">
        <div className="card">
          <div className="card-header"><h2 className="card-title">Learner Skill Progress (Shared for Instructors & Parents)</h2></div>
          {learners.map((l) => (
            <div key={l.id} style={{ padding: '10px 0', borderBottom: '1px solid #f0f1f4' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <strong>{l.user.name} <small style={{ color: '#7c8594' }}>({l.learnerCode})</small></strong>
                <span className={l.testReadinessScore >= 60 ? 'badge badge-green' : 'badge badge-amber'}>
                  {l.testReadinessScore >= 60 ? 'Ready for LL Test' : 'Needs Practice'} ({l.testReadinessScore}%)
                </span>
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
    </div>
  );
}
