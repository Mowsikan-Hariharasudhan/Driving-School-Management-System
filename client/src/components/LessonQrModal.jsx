import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Copy, Check, ExternalLink, Printer, ShieldCheck } from 'lucide-react';
import { api, formatDateTime } from '../services/api';
import Modal from './Modal';

export default function LessonQrModal({ lessonId, open, onClose, onVerified }) {
  const [info, setInfo] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open || !lessonId) return;
    let active = true;
    setErr('');
    setInfo(null);
    setQrDataUrl('');

    async function fetchQr() {
      try {
        const res = await api.get(`/lessons/${lessonId}/qr-token`);
        if (!active) return;
        const data = res.data;
        setInfo(data);
        const fullUrl = `${window.location.origin}${data.path}`;
        const url = await QRCode.toDataURL(fullUrl, {
          width: 240,
          margin: 2,
          color: { dark: '#3a2339', light: '#ffffff' },
        });
        if (active) setQrDataUrl(url);
        if (data.attendanceStatus === 'PRESENT' && onVerified) onVerified(data);
      } catch (e) {
        if (active) setErr(e.message);
      }
    }

    fetchQr();
    const timer = setInterval(async () => {
      try {
        const res = await api.get(`/lessons/${lessonId}/qr-token`);
        if (!active) return;
        setInfo(res.data);
        if (res.data.attendanceStatus === 'PRESENT' && onVerified) {
          onVerified(res.data);
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 3000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [open, lessonId]);

  const fullUrl = info ? `${window.location.origin}${info.path}` : '';
  const isVerified = info?.attendanceStatus === 'PRESENT' && Boolean(info?.actualStartTime);

  function copyLink() {
    if (!fullUrl) return;
    navigator.clipboard?.writeText(fullUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Modal open={open} title={`Lesson QR Check-In — ${info?.lessonCode || ''}`} onClose={onClose}>
      {err && <div className="alert alert-error">{err}</div>}
      {!info && !err ? (
        <div style={{ textAlign: 'center', padding: 28, color: '#6b7280', fontSize: 13 }}>Generating signed QR code...</div>
      ) : info && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, textAlign: 'center' }}>
          <div style={{ width: '100%', padding: '10px 14px', borderRadius: 10, background: '#f9fafb', border: '1px solid #e5e7eb', textAlign: 'left', fontSize: 12.5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <strong>{info.learnerName}</strong>
              <span className="badge badge-purple">{info.vehicleCode}</span>
            </div>
            <div style={{ color: '#6b7280', marginTop: 3 }}>
              Instructor: {info.instructorName} · {formatDateTime(info.startTime)} ({info.durationMin}m)
            </div>
          </div>

          {isVerified ? (
            <div style={{ width: '100%', padding: '18px 16px', borderRadius: 12, background: '#e3f5ec', border: '1px solid #bce5cf', color: '#166534' }}>
              <CheckCircle2 size={32} style={{ marginBottom: 6 }} />
              <div style={{ fontSize: 15, fontWeight: 700 }}>Attendance Verified via QR</div>
              <div style={{ fontSize: 12.5, marginTop: 4 }}>
                Checked in at <strong>{formatDateTime(info.actualStartTime)}</strong> · Live session &amp; GPS unlocked.
              </div>
            </div>
          ) : (
            <>
              <div style={{ padding: 12, background: '#fff', border: '1px solid #e5e7eb', borderRadius: 14, boxShadow: '0 6px 20px rgba(58,35,57,0.08)' }}>
                {qrDataUrl && (
                  <img src={qrDataUrl} alt={`QR check-in code for ${info.lessonCode}`} width={220} height={220} style={{ display: 'block' }} />
                )}
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#624461', fontWeight: 600 }}>
                <ShieldCheck size={14} /> Waiting for learner to scan with phone camera...
              </div>
              <small style={{ color: '#6b7280', maxWidth: 380 }}>
                Scanning verifies presence, stamps <code>actualStartTime</code>, unlocks live GPS tracking, and marks this session <strong>QR Verified</strong> in Payroll.
                {' '}*(On same Wi-Fi, replace <code>localhost</code> with <code>172.16.189.57</code>.)*
              </small>
            </>
          )}

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', width: '100%' }}>
            <button type="button" className="btn btn-sm" onClick={copyLink}>
              {copied ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy Link</>}
            </button>
            <a href={fullUrl} target="_blank" rel="noreferrer" className="btn btn-sm">
              <ExternalLink size={12} /> Open Check-In Page
            </a>
            <button type="button" className="btn btn-sm" onClick={() => window.print()}>
              <Printer size={12} /> Print QR
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
