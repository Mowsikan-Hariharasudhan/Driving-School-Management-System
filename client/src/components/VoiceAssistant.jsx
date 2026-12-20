import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Send,
  X,
  Radio,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

// Matches "Hey Gear" / "Ok Gear" / "Hey FirstGear" anywhere in the phrase (only when optional wake mode is manually enabled)
const WAKE_REGEX = /\b(?:(?:hey|ok|okay|hi|hello)\s+(?:first\s*gear|gear(?:\s*bot)?|geer|gier|jair|here|dear|care|fear)|first\s*gear)\b[,:\s]*/i;
const SpeechRecognitionAPI =
  typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

function playWakeChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const tone = (freq, start, dur) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.09, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur);
    };
    tone(587.33, now, 0.14); // D5
    tone(880, now + 0.09, 0.18); // A5
  } catch {
    // Ignore audio context autoplay errors
  }
}

function getQuickChips(user) {
  if (user?.subRole === 'INSTRUCTOR') {
    return [
      'What is my next lesson?',
      'Start my next session',
      'Report 10 minute traffic delay',
      'Complete my lesson, hill start 4',
    ];
  }
  if (user?.role === 'USER') {
    return [
      'What is my next lesson?',
      'Open training page',
      'Open my licence status',
      'Open my profile',
    ];
  }
  return [
    'How many vehicles are available?',
    'What is my schedule summary?',
    'Open fleet page',
    'Open AI analytics assistant',
  ];
}

export default function VoiceAssistant() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  // Privacy-first: mic stays OFF by default (no constant red recording indicator)
  const [wakeEnabled, setWakeEnabled] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [mode, setMode] = useState('idle'); // idle | wake | listening | thinking | speaking
  const [transcript, setTranscript] = useState('');
  const [typed, setTyped] = useState('');
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState('');

  const recRef = useRef(null);
  const armedUntilRef = useRef(0);
  const busyRef = useRef(false);
  const wakeEnabledRef = useRef(false);
  const ttsEnabledRef = useRef(true);
  const oneShotRef = useRef(false);
  const endRef = useRef(null);

  useEffect(() => { wakeEnabledRef.current = wakeEnabled; }, [wakeEnabled]);
  useEffect(() => { ttsEnabledRef.current = ttsEnabled; }, [ttsEnabled]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [logs, open]);

  // Hands-free keyboard shortcut: Alt + G opens and immediately starts listening
  useEffect(() => {
    function onShortcut(e) {
      if (e.altKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        triggerPushToTalk();
      }
    }
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Clean up mic & speech on unmount
  useEffect(() => () => {
    wakeEnabledRef.current = false;
    try { recRef.current?.stop(); } catch {}
    recRef.current = null;
    try { window.speechSynthesis?.cancel(); } catch {}
  }, []);

  function speak(text, onDone) {
    if (!ttsEnabledRef.current || typeof window === 'undefined' || !window.speechSynthesis) {
      if (onDone) onDone();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.02;
      utter.pitch = 1.0;
      utter.lang = 'en-IN';
      setMode('speaking');
      utter.onend = () => {
        if (onDone) onDone();
        else setMode(wakeEnabledRef.current ? 'wake' : 'idle');
      };
      utter.onerror = () => {
        if (onDone) onDone();
        else setMode(wakeEnabledRef.current ? 'wake' : 'idle');
      };
      window.speechSynthesis.speak(utter);
    } catch {
      if (onDone) onDone();
    }
  }

  function startRecognitionLoop() {
    if (!SpeechRecognitionAPI) {
      setError('Voice recognition is supported in Chrome or Edge. You can still type commands below.');
      return;
    }
    try { recRef.current?.stop(); } catch {}

    const rec = new SpeechRecognitionAPI();
    rec.lang = 'en-IN';
    rec.continuous = wakeEnabledRef.current;
    rec.interimResults = true;
    recRef.current = rec;

    rec.onresult = (event) => {
      if (busyRef.current) return;
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalChunk += chunk;
        else interim += chunk;
      }

      const display = (finalChunk || interim).trim();
      if (display) setTranscript(display);

      if (!finalChunk.trim()) return;
      const clean = finalChunk.trim();

      // One-shot Push-to-Talk mode executes immediately
      if (oneShotRef.current) {
        oneShotRef.current = false;
        runCommand(clean);
        return;
      }

      // Continuous Wake-Word mode ("Hey Gear ...") — matches anywhere in sentence
      const wakeMatch = clean.match(WAKE_REGEX);
      if (wakeMatch) {
        const afterIndex = (wakeMatch.index || 0) + wakeMatch[0].length;
        const remainder = clean.slice(afterIndex).trim();
        playWakeChime();
        setOpen(true);
        if (remainder.length >= 2) {
          runCommand(remainder);
        } else {
          armedUntilRef.current = Date.now() + 9000;
          setMode('listening');
          speak('Yes, listening.', () => {
            setMode('listening');
            if (wakeEnabledRef.current) startRecognitionLoop();
          });
        }
        return;
      }

      // Follow-up phrase right after saying "Hey Gear"
      if (Date.now() < armedUntilRef.current) {
        armedUntilRef.current = 0;
        runCommand(clean);
      }
    };

    rec.onerror = (evt) => {
      if (evt.error === 'not-allowed' || evt.error === 'service-not-allowed') {
        setError('Microphone permission denied. Allow mic access in browser settings or type commands below.');
        setWakeEnabled(false);
        wakeEnabledRef.current = false;
        oneShotRef.current = false;
        recRef.current = null;
        setMode('idle');
      } else if (evt.error === 'aborted' || evt.error === 'no-speech') {
        // Harmless in continuous mode — onend restarts the loop
      }
    };

    rec.onend = () => {
      recRef.current = null;
      if (oneShotRef.current) {
        oneShotRef.current = false;
        if (!busyRef.current) setMode('idle');
        return;
      }
      if (wakeEnabledRef.current && !busyRef.current) {
        try {
          setTimeout(() => {
            if (wakeEnabledRef.current && !busyRef.current) startRecognitionLoop();
          }, 260);
        } catch {}
      } else if (!busyRef.current) {
        setMode('idle');
      }
    };

    try {
      rec.start();
      setMode(oneShotRef.current ? 'listening' : 'wake');
    } catch {
      recRef.current = null;
    }
  }

  async function runCommand(rawText) {
    const command = String(rawText || '').trim();
    if (!command || busyRef.current) return;

    busyRef.current = true;
    setError('');
    setTranscript('');
    setTyped('');
    setOpen(true);
    setMode('thinking');

    // Pause mic while thinking & speaking so TTS never triggers itself
    try { recRef.current?.stop(); } catch {}

    const id = Date.now();
    setLogs((prev) => [...prev, { id, role: 'user', text: command }]);

    try {
      const res = await api.post('/ai/voice', { transcript: command });
      const data = res.data;
      setLogs((prev) => [
        ...prev,
        {
          id: id + 1,
          role: 'assistant',
          text: data.spokenReply,
          intent: data.intent,
          executed: data.executed,
        },
      ]);

      if (data.navigateTo) {
        navigate(data.navigateTo);
      }

      speak(data.spokenReply, () => {
        busyRef.current = false;
        if (wakeEnabledRef.current) {
          startRecognitionLoop();
        } else {
          setMode('idle');
        }
      });
    } catch (err) {
      busyRef.current = false;
      setError(err.message);
      setLogs((prev) => [
        ...prev,
        { id: id + 1, role: 'assistant', text: err.message, intent: 'ERROR', executed: false },
      ]);
      speak(`Sorry, ${err.message}`, () => {
        if (wakeEnabledRef.current) startRecognitionLoop();
        else setMode('idle');
      });
    }
  }

  function toggleWakeMode() {
    setError('');
    if (wakeEnabled) {
      setWakeEnabled(false);
      wakeEnabledRef.current = false;
      armedUntilRef.current = 0;
      try { recRef.current?.stop(); } catch {}
      setMode('idle');
    } else {
      if (!SpeechRecognitionAPI) {
        setError('Wake word listening requires Chrome or Edge. You can type commands below.');
        return;
      }
      setWakeEnabled(true);
      wakeEnabledRef.current = true;
      oneShotRef.current = false;
      playWakeChime();
      startRecognitionLoop();
    }
  }

  function triggerPushToTalk() {
    setError('');
    setOpen(true);
    if (!SpeechRecognitionAPI) {
      setError('Microphone speech recognition requires Chrome or Edge. You can type commands below.');
      return;
    }
    if (mode === 'listening' && oneShotRef.current) {
      oneShotRef.current = false;
      try { recRef.current?.stop(); } catch {}
      setMode(wakeEnabled ? 'wake' : 'idle');
      return;
    }
    oneShotRef.current = true;
    playWakeChime();
    startRecognitionLoop();
  }

  const statusLabel = {
    idle: 'Ready · Say "Hey Gear" or tap mic',
    wake: 'Wake active · Listening for "Hey Gear"',
    listening: 'Listening to your command…',
    thinking: 'Gear is processing…',
    speaking: 'Speaking response…',
  }[mode];

  return (
    <div className="voice-root">
      {/* Expandable Hands-Free Co-Pilot Drawer */}
      {open && (
        <div className="voice-drawer" role="dialog" aria-label="Gear Hands-Free Voice Assistant">
          <div className="voice-head">
            <div className="voice-title-group">
              <span className={`voice-orb mode-${mode}`}>
                <Mic size={14} />
              </span>
              <div>
                <div className="voice-title">Gear Voice Co-Pilot</div>
                <div className="voice-status">{statusLabel}</div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                type="button"
                className="voice-icon-btn"
                title={ttsEnabled ? 'Mute voice replies' : 'Unmute voice replies'}
                onClick={() => setTtsEnabled((v) => !v)}
              >
                {ttsEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
              </button>
              <button type="button" className="voice-icon-btn" title="Close" onClick={() => setOpen(false)}>
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Wake Word Controls */}
          <div className="voice-controls">
            <button
              type="button"
              className={`voice-mode-btn${wakeEnabled ? ' active' : ''}`}
              onClick={toggleWakeMode}
            >
              <Radio size={13} />
              {wakeEnabled ? 'Wake Word ON ("Hey Gear")' : 'Enable "Hey Gear" Wake Word'}
            </button>
            <button
              type="button"
              className={`voice-talk-btn${mode === 'listening' ? ' active' : ''}`}
              onClick={triggerPushToTalk}
              title="Tap to speak one command"
            >
              {mode === 'listening' ? <MicOff size={14} /> : <Mic size={14} />}
              <span>{mode === 'listening' ? 'Stop' : 'Speak'}</span>
            </button>
          </div>

          {/* Animated Waveform while active */}
          {(mode === 'listening' || mode === 'wake' || mode === 'speaking' || mode === 'thinking') && (
            <div className={`voice-wave mode-${mode}`}>
              <span /><span /><span /><span /><span /><span /><span />
              {transcript && <div className="voice-live-text">“{transcript}”</div>}
            </div>
          )}

          {error && (
            <div className="voice-err">
              <AlertCircle size={13} /> {error}
            </div>
          )}

          {/* Transcript History */}
          <div className="voice-log">
            {logs.length === 0 ? (
              <div className="voice-empty">
                <div style={{ fontWeight: 600, color: '#374151', marginBottom: 4 }}>Hands-free while driving</div>
                <div style={{ fontSize: 11.5, color: '#6b7280', marginBottom: 10 }}>
                  Try saying <strong>“Hey Gear, …”</strong> or tap a command below:
                </div>
                <div className="voice-chips">
                  {getQuickChips(user).map((chip) => (
                    <button key={chip} type="button" className="voice-chip" onClick={() => runCommand(chip)}>
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              logs.map((entry) => (
                <div key={entry.id} className={`voice-msg voice-msg-${entry.role}`}>
                  <div className="voice-bubble">{entry.text}</div>
                  {entry.intent && entry.intent !== 'ANSWER_ONLY' && (
                    <div className="voice-intent-tag">
                      <CheckCircle2 size={10} /> {entry.intent.replaceAll('_', ' ')}
                    </div>
                  )}
                </div>
              ))
            )}
            <div ref={endRef} />
          </div>

          {/* Typed Fallback */}
          <form
            className="voice-input-row"
            onSubmit={(e) => {
              e.preventDefault();
              runCommand(typed);
            }}
          >
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder='Type or say "Hey Gear, start lesson"...'
              disabled={mode === 'thinking'}
            />
            <button type="submit" disabled={!typed.trim() || mode === 'thinking'}>
              <Send size={14} />
            </button>
          </form>
        </div>
      )}

      {/* Minimal Circular Mic Button (click or Alt+G) */}
      <button
        type="button"
        className={`voice-fab${wakeEnabled || mode === 'listening' ? ' active' : ''}`}
        onClick={() => (open ? setOpen(false) : triggerPushToTalk())}
        title="Gear Voice Assistant (Alt+G)"
        aria-label="Open Gear Voice Assistant"
      >
        <Mic size={20} />
      </button>
    </div>
  );
}
