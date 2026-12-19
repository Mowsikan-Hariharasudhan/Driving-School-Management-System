const prisma = require('../config/prisma');

/**
 * Aggregates real-time ERP analytics for the Odoo-styled Dashboard.
 */
async function getDashboardAnalytics() {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [
    totalEnquiries,
    convertedEnquiries,
    activeEnrollments,
    todayLessons,
    completedLessons,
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
    fleetSummary,
    completedByInstructor,
  ] = await Promise.all([
    prisma.enquiry.count(),
    prisma.enquiry.count({ where: { status: 'CONVERTED' } }),
    prisma.enrollment.count({ where: { status: 'ACTIVE' } }),
    prisma.lesson.count({ where: { startTime: { gte: startOfDay, lt: endOfDay }, status: 'SCHEDULED' } }),
    prisma.lesson.count({ where: { status: 'COMPLETED' } }),
    prisma.licenceRecord.count({ where: { testResult: 'PASS' } }),
    prisma.licenceRecord.count({ where: { testResult: { in: ['PASS', 'FAIL'] } } }),
    prisma.vehicle.findMany({ select: { status: true } }),
    prisma.invoice.findMany({
      select: { schoolFee: true, gstAmount: true, govtFee: true, totalAmount: true, paidAmount: true, status: true, issuedAt: true },
    }),
    prisma.vehicleFuelLog.aggregate({ _sum: { amount: true } }),
    prisma.vehicleServiceLog.aggregate({ _sum: { cost: true } }),
    prisma.trafficFine.aggregate({ _sum: { amount: true } }),
    prisma.course.findMany({ select: { id: true, name: true, code: true } }),
    prisma.enrollment.groupBy({ by: ['courseId'], _count: { _all: true }, _sum: { schoolFee: true } }),
    prisma.lesson.findMany({
      take: 6,
      orderBy: { startTime: 'desc' },
      include: {
        learner: { include: { user: { select: { name: true } } } },
        instructor: { include: { user: { select: { name: true } } } },
        vehicle: { select: { vehicleCode: true, name: true } },
        enrollment: { select: { totalLessons: true, remainingLessons: true, course: { select: { name: true } } } },
      },
    }),
    prisma.vehicle.findMany({
      take: 6,
      include: {
        _count: { select: { breakdowns: true, lessons: true } },
      },
      orderBy: { vehicleCode: 'asc' },
    }),
    prisma.lesson.findMany({
      where: { status: 'COMPLETED', startTime: { gte: startOfMonth } },
      select: { durationMin: true, instructor: { select: { hourlyRate: true, user: { select: { name: true } } } } },
    }),
  ]);

  const conversionRate = totalEnquiries > 0 ? Math.round((convertedEnquiries / totalEnquiries) * 1000) / 10 : 0;
  const firstAttemptPassRate = totalTestsTaken > 0 ? Math.round((passedTests / totalTestsTaken) * 1000) / 10 : 0;

  const availableVehicles = vehicles.filter((v) => v.status === 'AVAILABLE').length;
  const fleetAvailability = vehicles.length > 0 ? Math.round((availableVehicles / vehicles.length) * 1000) / 10 : 0;

  // Finance totals keeping school revenue strictly separate from govt fees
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

  // Instructor payout estimate based on hours taught this month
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

  // Course distribution for Donut chart
  const courseMap = new Map(courses.map((c) => [c.id, c.name]));
  const totalEnrCount = enrollmentsByCourse.reduce((s, r) => s + r._count._all, 0) || 1;
  const courseDistribution = enrollmentsByCourse.map((row) => ({
    name: courseMap.get(row.courseId) || 'Other',
    count: row._count._all,
    revenue: Number(row._sum.schoolFee || 0),
    percent: Math.round((row._count._all / totalEnrCount) * 100),
  }));

  // Real 7-day trend computed directly from PostgreSQL Lesson records
  const trendBuckets = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset + 1);
    const label = offset === 0
      ? 'Today'
      : dayStart.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
    trendBuckets.push({ label, dayStart, dayEnd, planned: 0, actual: 0 });
  }

  const trendLessons = await prisma.lesson.findMany({
    where: {
      startTime: { gte: trendBuckets[0].dayStart, lt: trendBuckets[trendBuckets.length - 1].dayEnd },
    },
    select: { startTime: true, status: true },
  });

  for (const ls of trendLessons) {
    const t = new Date(ls.startTime).getTime();
    const bucket = trendBuckets.find((b) => t >= b.dayStart.getTime() && t < b.dayEnd.getTime());
    if (!bucket) continue;
    if (ls.status !== 'CANCELLED') bucket.planned += 1;
    if (ls.status === 'COMPLETED') bucket.actual += 1;
  }

  const monthlyTrend = trendBuckets.map(({ label, planned, actual }) => ({ label, planned, actual }));

  return {
    kpis: {
      activeEnrollments,
      todayLessons,
      completedLessons,
      conversionRate,
      firstAttemptPassRate,
      fleetAvailability,
      totalVehicles: vehicles.length,
      availableVehicles,
    },
    finance: {
      schoolRevenue,
      gstCollected,
      govtFees,
      totalPaid,
      outstandingDues,
      vehicleOperatingCost,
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
    fleetSummary: fleetSummary.map((v) => ({
      id: v.id,
      vehicleCode: v.vehicleCode,
      name: v.name,
      type: v.type,
      status: v.status,
      breakdowns: v._count.breakdowns,
      lessonsCount: v._count.lessons,
      utilization: Math.min(100, Math.max(10, v._count.lessons * 18)),
    })),
  };
}

module.exports = { getDashboardAnalytics };
