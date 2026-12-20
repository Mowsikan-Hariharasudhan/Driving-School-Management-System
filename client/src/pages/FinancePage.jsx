import { useEffect, useState } from 'react';
import { IndianRupee, Printer, CreditCard, Smartphone, Copy, Check } from 'lucide-react';
import { api, formatDate, formatINR } from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import { TableSkeleton } from '../components/SkeletonLoader';
import PayrollCollectionsHub from '../components/PayrollCollectionsHub';
import Pagination from '../components/Pagination';

export default function FinancePage() {
  const { user } = useAuth();
  const [invoices, setInvoices] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [razorpayReady, setRazorpayReady] = useState(false);
  const [paying, setPaying] = useState(null);
  const [onlinePaying, setOnlinePaying] = useState(null);
  const [onlineAmount, setOnlineAmount] = useState('');
  const [viewing, setViewing] = useState(null);
  const [showUpiSetup, setShowUpiSetup] = useState(false);
  const [upiWebhookStatus, setUpiWebhookStatus] = useState({ configured: false, endpoint: '/api/finance/webhooks/upi-sms' });
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [payForm, setPayForm] = useState({ amount: '', method: 'UPI', receiptRef: '', notes: '' });
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);

  async function load() {
    const [res, rzpStatus] = await Promise.all([
      api.get('/finance/invoices'),
      api.get('/finance/razorpay/status').catch(() => ({ data: { configured: false } })),
    ]);
    setInvoices(res.data);
    setRazorpayReady(Boolean(rzpStatus?.data?.configured));
    if (user?.role !== 'USER') {
      const [dash, upiSt] = await Promise.all([
        api.get('/analytics/dashboard').catch(() => null),
        api.get('/finance/upi-webhook-status').catch(() => null),
      ]);
      setPayouts(dash?.data?.instructorPayouts || []);
      if (upiSt?.data) setUpiWebhookStatus(upiSt.data);
    }
  }

  useEffect(() => { load().catch((e) => setErr(e.message)).finally(() => setLoading(false)); }, []);

  async function handleRazorpayPay(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    const amt = Number(onlineAmount);
    if (!amt || amt <= 0) return setErr('Enter a valid amount to pay.');
    if (!window.Razorpay) return setErr('Razorpay Checkout script failed to load. Check internet connection.');
    try {
      const orderRes = await api.post(`/finance/invoices/${onlinePaying.id}/razorpay/order`, { amount: amt });
      const o = orderRes.data;
      const invoiceId = onlinePaying.id;
      setOnlinePaying(null);

      const rzp = new window.Razorpay({
        key: o.keyId,
        amount: o.amountPaise,
        currency: o.currency,
        name: 'FirstGear Driving School',
        description: `Payment for ${o.invoiceNo}`,
        order_id: o.orderId,
        prefill: { name: o.learnerName, email: o.learnerEmail, contact: o.learnerPhone },
        theme: { color: '#624461' },
        handler: async (response) => {
          try {
            const verifyRes = await api.post(`/finance/invoices/${invoiceId}/razorpay/verify`, {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              amount: amt,
            });
            setMsg(`Razorpay payment verified! Remaining balance: ${formatINR(verifyRes.data.outstandingBalance)}`);
            load();
          } catch (ve) {
            setErr(ve.message);
          }
        },
      });
      rzp.open();
    } catch (e2) {
      setErr(e2.message);
    }
  }

  async function handlePay(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    try {
      const res = await api.post(`/finance/invoices/${paying.id}/payments`, payForm);
      setMsg(`Payment recorded! Remaining outstanding balance: ${formatINR(res.data.outstandingBalance)}`);
      setPaying(null);
      load();
    } catch (e2) { setErr(e2.message); }
  }

  if (loading && !err) return <TableSkeleton rows={6} cols={7} titleWidth={260} />;

  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row"><h1 className="page-title">Finance, GST Billing & Payments</h1></div>
        {user?.role !== 'USER' && (
          <div className="control-actions">
            <button type="button" className="btn" onClick={() => setShowUpiSetup(true)}>
              <Smartphone size={14} /> UPI SMS Setup
            </button>
          </div>
        )}
      </div>

      {err && <div className="alert alert-error">{err}</div>}
      {msg && <div className="alert alert-success">{msg}</div>}

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Learner</th>
                <th>School Fee</th>
                <th>GST</th>
                <th>Govt Fee (Separate)</th>
                <th>Total</th>
                <th>Paid</th>
                <th>Balance Due</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {invoices.slice((page - 1) * pageSize, page * pageSize).map((inv) => (
                <tr key={inv.id}>
                  <td><span className="ref-link">{inv.invoiceNo}</span></td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{inv.learner.user.name}</div>
                    <div style={{ fontSize: 11.5, color: '#7c8594' }}>{inv.description}</div>
                  </td>
                  <td>{formatINR(inv.schoolFee)}</td>
                  <td>{formatINR(inv.gstAmount)} <small style={{ color: '#7c8594' }}>({Number(inv.gstRatePercent)}%)</small></td>
                  <td><span className="badge badge-purple">{formatINR(inv.govtFee)}</span></td>
                  <td><strong>{formatINR(inv.totalAmount)}</strong></td>
                  <td style={{ color: '#1d7e4e', fontWeight: 600 }}>{formatINR(inv.paidAmount)}</td>
                  <td style={{ color: inv.outstandingBalance > 0 ? '#b42318' : '#1d7e4e', fontWeight: 600 }}>
                    {formatINR(inv.outstandingBalance)}
                  </td>
                  <td><StatusBadge status={inv.status} /></td>
                  <td>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      <button className="btn btn-sm" onClick={() => setViewing(inv)} title="View / Print GST Invoice">
                        <Printer size={12} /> Invoice
                      </button>
                      {inv.status !== 'PAID' && (
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            setOnlinePaying(inv);
                            setOnlineAmount(String(inv.outstandingBalance));
                          }}
                          title="Pay Online via Razorpay"
                        >
                          <CreditCard size={12} /> Pay Online
                        </button>
                      )}
                      {(user?.role === 'ADMIN' || user?.subRole === 'STAFF') && inv.status !== 'PAID' && (
                        <button
                          className="btn btn-success btn-sm"
                          onClick={() => {
                            setPaying(inv);
                            setPayForm({
                              amount: String(inv.outstandingBalance),
                              method: 'UPI',
                              receiptRef: `RCPT-${Date.now()}`,
                              notes: '',
                            });
                          }}
                        >
                          <IndianRupee size={12} /> Record
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination
          totalItems={invoices.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* Payroll & Collections Hub (below GST Billing table — Admin / Staff / HR) */}
      {user?.role !== 'USER' && <PayrollCollectionsHub />}

      <Modal open={showUpiSetup} title="Automatic UPI Payment SMS Sync" onClose={() => setShowUpiSetup(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span>Webhook Secret Status</span>
            <span className={`badge ${upiWebhookStatus.configured ? 'badge-green' : 'badge-red'}`}>
              {upiWebhookStatus.configured ? 'Shares CALL_WEBHOOK_SECRET' : 'Not Configured'}
            </span>
          </div>

          <p style={{ color: '#4b5563', lineHeight: 1.5 }}>
            Add a second rule in your existing <strong>MacroDroid</strong> app triggered on <strong>SMS Received</strong> (contains <code>credited</code> or <code>UPI</code>). Payments are auto-reconciled only on an unambiguous match; otherwise staff receives an alert to confirm manually. Duplicate UTRs are always blocked.
          </p>

          <div className="field">
            <label>Webhook Endpoint (POST)</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input readOnly value={upiWebhookStatus.endpoint} style={{ flex: 1, fontFamily: 'monospace', fontSize: 12 }} />
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  navigator.clipboard?.writeText(`${window.location.origin}${upiWebhookStatus.endpoint}`).catch(() => {});
                  setCopiedUpi(true);
                  setTimeout(() => setCopiedUpi(false), 2000);
                }}
              >
                {copiedUpi ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy</>}
              </button>
            </div>
          </div>

          <div className="field">
            <label>MacroDroid JSON Body</label>
            <pre className="openui-code-view" style={{ marginTop: 0 }}>{`{
  "sms": "{sms_message}",
  "sender": "{sms_number}"
}`}</pre>
            <small style={{ color: '#6b7280' }}>
              Reuse header <code>x-webhook-secret</code> with your <code>CALL_WEBHOOK_SECRET</code> value from <code>server/.env</code>.
            </small>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" onClick={() => setShowUpiSetup(false)}>Done</button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(onlinePaying)} title={`Pay Online (Razorpay) — ${onlinePaying?.invoiceNo}`} onClose={() => setOnlinePaying(null)}>
        <form onSubmit={handleRazorpayPay} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 12.5, color: '#4b5563' }}>
            Outstanding balance: <strong>{formatINR(onlinePaying?.outstandingBalance)}</strong>. Enter full or partial amount to pay securely via Razorpay.
          </p>
          <div className="field">
            <label>Amount to Pay (₹)</label>
            <input
              type="number"
              step="0.01"
              min="1"
              max={onlinePaying?.outstandingBalance || undefined}
              required
              value={onlineAmount}
              onChange={(e) => setOnlineAmount(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setOnlinePaying(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">
              <CreditCard size={13} /> Continue to Razorpay
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(paying)} title={`Record Payment — ${paying?.invoiceNo}`} onClose={() => setPaying(null)}>
        <form onSubmit={handlePay} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 12.5, color: '#4b5563' }}>
            Outstanding balance: <strong>{formatINR(paying?.outstandingBalance)}</strong>. Supports partial or full payment.
          </p>
          <div className="form-grid">
            <div className="field"><label>Amount (₹)</label><input type="number" step="0.01" required value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} /></div>
            <div className="field"><label>Method</label>
              <select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}>
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
              </select>
            </div>
            <div className="field"><label>Unique Receipt Ref</label><input required value={payForm.receiptRef} onChange={(e) => setPayForm({ ...payForm, receiptRef: e.target.value })} /></div>
            <div className="field"><label>Notes</label><input value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} /></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setPaying(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Record Payment</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(viewing)} title={`GST Tax Invoice — ${viewing?.invoiceNo}`} onClose={() => setViewing(null)}>
        {viewing && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: '#4b5563' }}>
              <div>
                <div style={{ fontWeight: 700, color: '#1f2937', fontSize: 14 }}>FirstGear Driving School</div>
                <div>Pune, Maharashtra</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div><strong>Issued:</strong> {formatDate(viewing.issuedAt)}</div>
                <div><strong>Learner:</strong> {viewing.learner.user.name}</div>
              </div>
            </div>

            <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: '4px 12px' }}>
              <div className="summary-row"><span>School Fee ({viewing.description})</span><strong>{formatINR(viewing.schoolFee)}</strong></div>
              <div className="summary-row"><span>GST ({Number(viewing.gstRatePercent)}% on school fee only)</span><strong>{formatINR(viewing.gstAmount)}</strong></div>
              <div className="summary-row"><span>Government Licence Fee (Non-taxable, separate)</span><strong>{formatINR(viewing.govtFee)}</strong></div>
              <div className="summary-row"><span>Total Invoice Amount</span><strong>{formatINR(viewing.totalAmount)}</strong></div>
              <div className="summary-row"><span>Amount Paid</span><strong style={{ color: '#1d7e4e' }}>{formatINR(viewing.paidAmount)}</strong></div>
              <div className="summary-row"><span>Outstanding Balance</span><strong style={{ color: viewing.outstandingBalance > 0 ? '#b42318' : '#1d7e4e' }}>{formatINR(viewing.outstandingBalance)}</strong></div>
            </div>

            {viewing.payments?.length > 0 && (
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Payment History</div>
                {viewing.payments.map((p) => (
                  <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '4px 0', borderBottom: '1px solid #f0f1f4' }}>
                    <span>{formatDate(p.paidAt)} · {p.method} · <code>{p.receiptRef}</code></span>
                    <strong>{formatINR(p.amount)}</strong>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn" onClick={() => setViewing(null)}>Close</button>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                <Printer size={13} /> Print Invoice
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
