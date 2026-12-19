const STATUS_STYLES = {
  SCHEDULED: 'badge-blue',
  COMPLETED: 'badge-green',
  CANCELLED: 'badge-red',
  RESCHEDULED: 'badge-purple',
  AVAILABLE: 'badge-green',
  MAINTENANCE: 'badge-red',
  BREAKDOWN: 'badge-red',
  NEW: 'badge-blue',
  TRIAL_SCHEDULED: 'badge-amber',
  CONVERTED: 'badge-green',
  LOST: 'badge-gray',
  PENDING: 'badge-amber',
  APPROVED: 'badge-green',
  REJECTED: 'badge-red',
  PAID: 'badge-green',
  PARTIAL: 'badge-amber',
  UNPAID: 'badge-red',
  PASS: 'badge-green',
  FAIL: 'badge-red',
  DOCUMENTS_PENDING: 'badge-amber',
  DOCUMENTS_VERIFIED: 'badge-blue',
  LL_ISSUED: 'badge-blue',
  ELIGIBLE_FOR_TEST: 'badge-green',
  TEST_SCHEDULED: 'badge-purple',
  TEST_PASSED: 'badge-green',
  TEST_FAILED: 'badge-red',
  EXPIRED: 'badge-red',
  ACTIVE: 'badge-green',
};

export default function StatusBadge({ status }) {
  const cls = STATUS_STYLES[status] || 'badge-gray';
  const label = String(status || '—').replaceAll('_', ' ');
  return <span className={`badge ${cls}`}>{label}</span>;
}
