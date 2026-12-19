/**
 * Automated Verification Suite — Tests ALL 14 scenarios from Section 12
 * against the live Express + Prisma + PostgreSQL server on http://localhost:5000.
 */
const assert = require('node:assert/strict');
const BASE = 'http://localhost:5000/api';

async function req(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function login(email, password) {
  const res = await req('/auth/login', { method: 'POST', body: { email, password } });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  return res.data.token;
}

async function run() {
  console.log('Running FirstGear DSMS 14-scenario verification suite...\n');

  const ownerTok = await login('owner@firstgear.in', 'Admin@123');
  const staffTok = await login('staff@firstgear.in', 'Staff@123');
  const hrTok = await login('hr@firstgear.in', 'Hr@123');
  const rajeshTok = await login('rajesh@firstgear.in', 'Teach@123');
  const aaravTok = await login('aarav@learner.in', 'Learn@123');

  const [learnersRes, instructorsRes, fleetRes, licencesRes, invoicesRes] = await Promise.all([
    req('/learners', { token: staffTok }),
    req('/instructors', { token: staffTok }),
    req('/fleet', { token: staffTok }),
    req('/licences', { token: staffTok }),
    req('/finance/invoices', { token: staffTok }),
  ]);

  const aarav = learnersRes.data.data.find((l) => l.user.email === 'aarav@learner.in');
  const priya = learnersRes.data.data.find((l) => l.user.email === 'priya@learner.in');
  const rajesh = instructorsRes.data.data.find((i) => i.user.email === 'rajesh@firstgear.in');
  const ananya = instructorsRes.data.data.find((i) => i.user.email === 'ananya@firstgear.in');
  const car1 = fleetRes.data.data.find((v) => v.vehicleCode === 'CAR-01');
  const car2 = fleetRes.data.data.find((v) => v.vehicleCode === 'CAR-02');
  const car8 = fleetRes.data.data.find((v) => v.vehicleCode === 'CAR-08'); // MAINTENANCE

  const futureDay = new Date();
  futureDay.setDate(futureDay.getDate() + 10);
  futureDay.setHours(9, 0, 0, 0);
  const slotIso = futureDay.toISOString();

  // Base valid booking for conflict tests
  const baseBook = await req('/lessons', {
    method: 'POST',
    token: staffTok,
    body: {
      learnerId: aarav.id,
      enrollmentId: aarav.enrollments[0].id,
      instructorId: rajesh.id,
      vehicleId: car1.id,
      startTime: slotIso,
    },
  });
  assert.equal(baseBook.status, 201, `Base booking failed: ${baseBook.data.message}`);
  const baseLessonId = baseBook.data.data.id;

  // 1. Overlapping instructor booking blocked
  const t1 = await req('/lessons', {
    method: 'POST',
    token: staffTok,
    body: { learnerId: priya.id, instructorId: rajesh.id, vehicleId: car2.id, startTime: slotIso },
  });
  assert.equal(t1.status, 409, 'Expected 409 for overlapping instructor booking');
  console.log('✅ 1. Instructor double-booking prevented (409)');

  // 2. Overlapping vehicle booking blocked
  const t2 = await req('/lessons', {
    method: 'POST',
    token: staffTok,
    body: { learnerId: priya.id, instructorId: ananya.id, vehicleId: car1.id, startTime: slotIso },
  });
  assert.equal(t2.status, 409, 'Expected 409 for overlapping vehicle booking');
  console.log('✅ 2. Vehicle double-booking prevented (409)');

  // 3. Vehicle under maintenance cannot be booked
  const slotDay11 = new Date(futureDay.getTime() + 86400000).toISOString();
  const t3 = await req('/lessons', {
    method: 'POST',
    token: staffTok,
    body: { learnerId: aarav.id, instructorId: rajesh.id, vehicleId: car8.id, startTime: slotDay11 },
  });
  assert.equal(t3.status, 409, 'Expected 409 for maintenance vehicle');
  console.log('✅ 3. Maintenance vehicle booking prevented (409)');

  // 5. Trainer submits leave request (starts PENDING)
  const lvStart = new Date(futureDay.getTime());
  lvStart.setHours(6, 0, 0, 0);
  const lvEnd = new Date(futureDay.getTime());
  lvEnd.setHours(20, 0, 0, 0);
  const lvSubmit = await req('/leaves', {
    method: 'POST',
    token: rajeshTok,
    body: { startDate: lvStart.toISOString(), endDate: lvEnd.toISOString(), reason: 'Test leave check' },
  });
  assert.equal(lvSubmit.status, 201);
  assert.equal(lvSubmit.data.data.status, 'PENDING');
  console.log('✅ 5. Trainer leave request submitted as PENDING');

  // 6 & 7. HR approves leave & identifies affected lessons
  const lvReview = await req(`/leaves/${lvSubmit.data.data.id}/review`, {
    method: 'POST',
    token: hrTok,
    body: { status: 'APPROVED', reviewNote: 'Approved for test' },
  });
  assert.equal(lvReview.status, 200);
  assert.equal(lvReview.data.data.leave.status, 'APPROVED');
  assert.ok(lvReview.data.data.affectedLessons.length >= 1, 'Expected affected lessons to be identified');
  console.log(`✅ 6 & 7. HR approved leave & flagged ${lvReview.data.data.affectedLessons.length} affected lesson(s)`);

  // 4. Instructor on approved leave cannot be booked
  const lvSlot = new Date(futureDay.getTime());
  lvSlot.setHours(13, 0, 0, 0);
  const t4 = await req('/lessons', {
    method: 'POST',
    token: staffTok,
    body: { learnerId: aarav.id, instructorId: rajesh.id, vehicleId: car2.id, startTime: lvSlot.toISOString() },
  });
  assert.equal(t4.status, 409, 'Expected 409 when instructor is on approved leave');
  console.log('✅ 4. Booking blocked for instructor on APPROVED leave (409)');

  // 8 & 10. Lesson completion deducts EXACTLY ONE lesson & duplicate does NOT deduct again
  const balBefore = aarav.enrollments[0].remainingLessons;
  const comp1 = await req(`/lessons/${baseLessonId}/complete`, {
    method: 'POST',
    token: rajeshTok,
    body: { feedbackNote: 'Improved hill start', skills: [{ skillName: 'Hill Start', rating: 4 }] },
  });
  assert.equal(comp1.status, 200);
  assert.equal(comp1.data.data.enrollment.remainingLessons, balBefore - 1);
  console.log('✅ 8. Lesson completion deducted exactly 1 lesson');

  const comp2 = await req(`/lessons/${baseLessonId}/complete`, {
    method: 'POST',
    token: rajeshTok,
    body: { feedbackNote: 'Duplicate retry' },
  });
  assert.equal(comp2.status, 200);
  assert.equal(comp2.data.data.alreadyCompleted, true);
  console.log('✅ 10. Duplicate completion did NOT deduct another lesson (idempotent)');

  // 9. Late cancellation (< 3 hours before start) consumes 1 lesson
  const day12 = new Date(futureDay.getTime() + 2 * 86400000);
  day12.setHours(10, 0, 0, 0);
  const lateBook = await req('/lessons', {
    method: 'POST',
    token: staffTok,
    body: { learnerId: aarav.id, enrollmentId: aarav.enrollments[0].id, instructorId: ananya.id, vehicleId: car2.id, startTime: day12.toISOString() },
  });
  assert.equal(lateBook.status, 201);
  const twoHoursBefore = new Date(day12.getTime() - 2 * 60 * 60 * 1000).toISOString();
  const cancelRes = await req(`/lessons/${lateBook.data.data.id}/cancel`, {
    method: 'POST',
    token: staffTok,
    body: { reason: 'Late cancel test', nowOverride: twoHoursBefore },
  });
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.data.data.isLateCancel, true);
  assert.equal(cancelRes.data.data.lessonDeducted, true);
  assert.equal(cancelRes.data.data.enrollment.remainingLessons, balBefore - 2);
  console.log('✅ 9. Late cancellation (<3h) deducted exactly 1 lesson');

  // 11. Ineligible driving test booking blocked (Priya has LL issued only 12 days ago!)
  const priyaLic = licencesRes.data.data.find((r) => r.learnerId === priya.id);
  const t11 = await req(`/licences/${priyaLic.id}/book-test`, {
    method: 'POST',
    token: staffTok,
    body: { rtoTestDate: new Date(Date.now() + 86400000).toISOString() },
  });
  assert.equal(t11.status, 400, 'Expected 400 for ineligible RTO test booking (<30 days)');
  console.log('✅ 11. Ineligible driving test booking blocked (30-day LL rule)');

  // 12. Unauthorized learner cannot access another learner's private records
  const t12 = await req(`/learners/${priya.id}`, { token: aaravTok });
  assert.equal(t12.status, 403, 'Expected 403 when learner accesses another learner');
  console.log('✅ 12. Unauthorized cross-learner access blocked (403)');

  // 13. Partial payment calculates outstanding balance correctly
  const inv = invoicesRes.data.data.find((i) => i.invoiceNo === 'INV/2026/0003');
  const expectedAfter = Number(inv.totalAmount) - Number(inv.paidAmount) - 1000;
  const t13 = await req(`/finance/invoices/${inv.id}/payments`, {
    method: 'POST',
    token: staffTok,
    body: { amount: 1000, method: 'UPI', receiptRef: `TEST-RCPT-${Date.now()}` },
  });
  assert.equal(t13.status, 201);
  assert.equal(t13.data.data.outstandingBalance, expectedAfter);
  console.log(`✅ 13. Partial payment calculated outstanding balance accurately (₹${expectedAfter})`);

  // 14. Invalid requests return clean errors rather than crashing server
  const t14 = await req('/lessons', { method: 'POST', token: ownerTok, body: { invalid: true } });
  assert.equal(t14.status, 400);
  const health = await req('/health');
  assert.equal(health.status, 200);
  console.log('✅ 14. Invalid requests return clean 400 error; server remains healthy');

  console.log('\n🎉 ALL 14 VERIFICATION SCENARIOS PASSED!');
}

run().catch((err) => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
