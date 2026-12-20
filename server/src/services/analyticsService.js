const prisma = require('../config/prisma');

function resolvePeriod(periodParam) {
  const period = ['today', 'week', 'month', 'all'].includes(periodParam) ? periodParam : 'month';
  const now = new Date();

  if (period === 'today') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 1);
    return { period, start, end, label: 'Today' };
  }

  if (period === 'week') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const day = start.getDay();
    start.setDate(start.getDate() + (day === 0 ? -6 : 1 - day));
    const end = new Date(start);
    end.setDate(start.getDate() + 7);
    const fmt = (d) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    const displayEnd = new Date(end.getTime() - 1);
    return { period, start, end, label: `This Week (${fmt(start)}–${fmt(displayEnd)})` };
  }

  if (period === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0, 0);
    const label = now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    return { period, start, end, label };
  }

  return { period: 'all', start: null, end: null, label: 'All Time' };
}

function buildLessonBuckets(period, start, end, lessons) {
  const buckets = [];

  if (period === 'today') {
    const slots = [
      { label: '6–9 AM', hStart: 6, hEnd: 9 },
      { label: '9–12 PM', hStart: 9, hEnd: 12 },
      { label: '12–3 PM', hStart: 12, hEnd: 15 },
      { label: '3–6 PM', hStart: 15, hEnd: 18 },
      { label: '6–8 PM', hStart: 18, hEnd: 24 },
    ];
    for (const s of slots) {
      const bStart = new Date(start);
      bStart.setHours(s.hStart, 0, 0, 0);
      const bEnd = new Date(start);
      bEnd.setHours(s.hEnd, 0, 0, 0);
      buckets.push({ label: s.label, bStart, bEnd, planned: 0, actual: 0 });
    }
  } else if (period === 'week') {
    for (let i = 0; i < 7; i += 1) {
      const bStart = new Date(start);
      bStart.setDate(start.getDate() + i);
      const bEnd = new Date(bStart);
      bEnd.setDate(bStart.getDate() + 1);
      const label = bStart.toLocaleDateString('en-IN', { weekday: 'short' });
      buckets.push({ label, bStart, bEnd, planned: 0, actual: 0 });
    }
  } else if (period === 'month') {
    const daysInMonth = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d += 7) {
      const bStart = new Date(start.getFullYear(), start.getMonth(), d, 0, 0, 0, 0);
      const endDay = Math.min(daysInMonth + 1, d + 7);
      const bEnd = new Date(start.getFullYear(), start.getMonth(), endDay, 0, 0, 0, 0);
      const wk = Math.floor((d - 1) / 7) + 1;
      buckets.push({ label: `Wk ${wk}`, bStart, bEnd, planned: 0, actual: 0 });
    }
  } else {
    // All Time: last 6 calendar months including current month
    const now = new Date();
    for (let offset = 5; offset >= 0; offset -= 1) {
      const bStart = new Date(now.getFullYear(), now.getMonth() - offset, 1, 0, 0, 0, 0);
      const bEnd = new Date(now.getFullYear(), now.getMonth() - offset + 1, 1, 0, 0, 0, 0);
      const label = bStart.toLocaleDateString('en-IN', { month: 'short' });
      buckets.push({ label, bStart, bEnd, planned: 0, actual: 0 });
    }
  }

  for (const ls of lessons) {
    const t = new Date(ls.startTime).getTime();
    const b = buckets.find((x) => t >= x.bStart.getTime() && t < x.bEnd.getTime());
    if (!b) continue;
    if (ls.status !== 'CANCELLED') b.planned += 1;
    if (ls.status === 'COMPLETED') b.actual += 1;
  }

  return buckets.map(({ label, planned, actual }) => ({ label, planned, actual }));
}

/**
 * Aggregates period-aware, real-time ERP analytics from PostgreSQL.
 */
async function getDashboardAnalytics(periodParam = 'month') {
  const { period, start, end, label } = resolvePeriod(periodParam);
  const range = start && end ? { gte: start, lt: end } : undefined;

  const lessonWhere = range ? { startTime: range } : {};
  const createdWhere = range ? { createdAt: range } : {};
  const enrolledWhere = range ? { enrolledAt: range } : {};
  const issuedWhere = range ? { issuedAt: range } : {};
  const fuelWhere = range ? { filledAt: range } : {};
  const serviceWhere = range ? { servicedAt: range } : {};
  const fineWhere = range ? { occurredAt: range } : {};
  const testWhere = range
    ? { testResult: { in: ['PASS', 'FAIL'] }, rtoTestDate: range }
    : { testResult: { in: ['PASS', 'FAIL'] } };

  const [
    totalEnquiries,
    convertedEnquiries,
    activeEnrollments,
    periodLessons,
    passedTests,
    totalTestsTaken,
    vehicles,
    invoices,
    fuelAgg,
    serviceAgg,
    fineAgg,
    courses,
    enrollmentsByCourse,
    recentLessons,
    fleetVehicles,
    allPeriodLessonsForTrend,
    completedByInstructor,
  ] = await Promise.all([
    prisma.enquiry.count({ where: createdWhere }),
    prisma.enquiry.count({ where: { ...createdWhere, status: 'CONVERTED' } }),
    prisma.enrollment.count({ where: { status: 'ACTIVE', ...enrolledWhere } }),
    prisma.lesson.findMany({
      where: lessonWhere,
      select: { id: true, status: true, vehicleId: true, startTime: true },
    }),
    prisma.licenceRecord.count({ where: { ...testWhere, testResult: 'PASS' } }),
    prisma.licenceRecord.count({ where: testWhere }),
    prisma.vehicle.findMany({ select: { status: true } }),
    prisma.invoice.findMany({
      where: issuedWhere,
      select: { schoolFee: true, gstAmount: true, govtFee: true, totalAmount: true, paidAmount: true, status: true, issuedAt: true },
    }),
    prisma.vehicleFuelLog.aggregate({ where: fuelWhere, _sum: { amount: true } }),
    prisma.vehicleServiceLog.aggregate({ where: serviceWhere, _sum: { cost: true } }),
    prisma.trafficFine.aggregate({ where: fineWhere, _sum: { amount: true } }),
    prisma.course.findMany({ select: { id: true, name: true, code: true } }),
    prisma.enrollment.groupBy({
      by: ['courseId'],
      where: enrolledWhere,
      _count: { _all: true },
      _sum: { schoolFee: true },
    }),
    prisma.lesson.findMany({
      where: lessonWhere,
      take: 25,
      orderBy: { startTime: 'desc' },
      include: {
        learner: { include: { user: { select: { name: true } } } },
        instructor: { include: { user: { select: { name: true } } } },
        vehicle: { select: { vehicleCode: true, name: true } },
        enrollment: { select: { totalLessons: true, remainingLessons: true, course: { select: { name: true } } } },
      },
    }),
    prisma.vehicle.findMany({
      take: 8,
      include: { _count: { select: { breakdowns: true } } },
      orderBy: { vehicleCode: 'asc' },
    }),
    prisma.lesson.findMany({
      where: period === 'all'
        ? { startTime: { gte: new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1) } }
        : lessonWhere,
      select: { startTime: true, status: true },
    }),
    prisma.lesson.findMany({
      where: { status: 'COMPLETED', ...lessonWhere },
      select: { durationMin: true, instructor: { select: { hourlyRate: true, user: { select: { name: true } } } } },
    }),
  ]);

  const scheduledLessons = periodLessons.filter((l) => l.status === 'SCHEDULED').length;
  const completedLessons = periodLessons.filter((l) => l.status === 'COMPLETED').length;
  const cancelledLessons = periodLessons.filter((l) => l.status === 'CANCELLED').length;
  const totalPeriodLessons = periodLessons.length;

  const conversionRate = totalEnquiries > 0 ? Math.round((convertedEnquiries / totalEnquiries) * 1000) / 10 : 0;
  const firstAttemptPassRate = totalTestsTaken > 0 ? Math.round((passedTests / totalTestsTaken) * 1000) / 10 : 0;

  const availableVehicles = vehicles.filter((v) => v.status === 'AVAILABLE').length;
  const fleetAvailability = vehicles.length > 0 ? Math.round((availableVehicles / vehicles.length) * 1000) / 10 : 0;

  // Finance totals strictly keeping Govt RTO fees separate from school revenue
  let schoolRevenue = 0;
  let gstCollected = 0;
  let govtFees = 0;
  let totalPaid = 0;
  let totalBilled = 0;
  for (const inv of invoices) {
    schoolRevenue += Number(inv.schoolFee);
    gstCollected += Number(inv.gstAmount);
    govtFees += Number(inv.govtFee);
    totalPaid += Number(inv.paidAmount);
    totalBilled += Number(inv.totalAmount);
  }
  const outstandingDues = Math.max(0, totalBilled - totalPaid);

  const vehicleOperatingCost =
    Number(fuelAgg._sum.amount || 0) + Number(serviceAgg._sum.cost || 0) + Number(fineAgg._sum.amount || 0);

  // Instructor payout estimate for selected period
  const payoutMap = new Map();
  for (const l of completedByInstructor) {
    const hrs = l.durationMin / 60;
    const rate = Number(l.instructor.hourlyRate);
    const name = l.instructor.user.name;
    const prev = payoutMap.get(name) || { name, hours: 0, pay: 0 };
    prev.hours += hrs;
    prev.pay += hrs * rate;
    payoutMap.set(name, prev);
  }

  // Course distribution for interactive Donut chart
  const courseMap = new Map(courses.map((c) => [c.id, c.name]));
  const totalEnrCount = enrollmentsByCourse.reduce((s, r) => s + r._count._all, 0);
  const courseDistribution = enrollmentsByCourse.map((row) => ({
    name: courseMap.get(row.courseId) || 'Other',
    count: row._count._all,
    revenue: Number(row._sum.schoolFee || 0),
    percent: totalEnrCount > 0 ? Math.round((row._count._all / totalEnrCount) * 100) : 0,
  }));

  // Period-aware chart buckets (hourly for Today, daily for Week, weekly for Month, monthly for All Time)
  const monthlyTrend = buildLessonBuckets(period, start, end, allPeriodLessonsForTrend);

  // Real vehicle utilization count within selected period
  const vehCounts = new Map();
  for (const l of periodLessons) {
    if (l.status !== 'CANCELLED') {
      vehCounts.set(l.vehicleId, (vehCounts.get(l.vehicleId) || 0) + 1);
    }
  }
  const maxVehLoad = Math.max(...Array.from(vehCounts.values()), 1);

  return {
    period,
    periodLabel: label,
    kpis: {
      activeEnrollments,
      totalEnquiries,
      convertedEnquiries,
      periodLessons: totalPeriodLessons,
      scheduledLessons,
      completedLessons,
      cancelledLessons,
      todayLessons: scheduledLessons,
      conversionRate,
      firstAttemptPassRate,
      passedTests,
      totalTestsTaken,
      fleetAvailability,
      totalVehicles: vehicles.length,
      availableVehicles,
    },
    sparklines: {
      lessons: monthlyTrend.map((b) => b.planned),
      completed: monthlyTrend.map((b) => b.actual),
    },
    finance: {
      schoolRevenue,
      gstCollected,
      govtFees,
      totalPaid,
      outstandingDues,
      vehicleOperatingCost,
      invoiceCount: invoices.length,
    },
    instructorPayouts: Array.from(payoutMap.values()),
    courseDistribution,
    monthlyTrend,
    recentLessons: recentLessons.map((l) => {
      const total = l.enrollment?.totalLessons || 1;
      const done = l.enrollment ? total - l.enrollment.remainingLessons : l.status === 'COMPLETED' ? 1 : 0;
      return {
        id: l.id,
        lessonCode: l.lessonCode,
        learnerName: l.learner.user.name,
        courseName: l.enrollment?.course?.name || l.type,
        instructorName: l.instructor.user.name,
        vehicleName: `${l.vehicle.vehicleCode} · ${l.vehicle.name}`,
        status: l.status,
        progress: Math.min(100, Math.round((done / total) * 100)),
        startTime: l.startTime,
      };
    }),
    fleetSummary: fleetVehicles.map((v) => {
      const cnt = vehCounts.get(v.id) || 0;
      return {
        id: v.id,
        vehicleCode: v.vehicleCode,
        name: v.name,
        type: v.type,
        status: v.status,
        breakdowns: v._count.breakdowns,
        lessonsCount: cnt,
        utilization: v.status === 'AVAILABLE' && cnt > 0 ? Math.min(100, Math.round((cnt / maxVehLoad) * 100)) : 0,
      };
    }),
  };
}

module.exports = { getDashboardAnalytics };
