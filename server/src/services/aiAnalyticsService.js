const prisma = require('../config/prisma');
const { ApiError } = require('../middleware/errorHandler');
const { getDashboardAnalytics } = require('./analyticsService');
const { computeLicenceDates } = require('./licenceService');
const { getConfig } = require('./bookingService');

const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';

function getGroqConfig() {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  const model = (process.env.GROQ_MODEL || 'openai/gpt-oss-120b').trim();
  return { apiKey, model, configured: Boolean(apiKey) };
}

/**
 * Strips markdown code fences if the LLM wraps OpenUI Lang output inside ```...```.
 */
function sanitizeOpenUIOutput(raw) {
  let text = String(raw || '').trim();
  const fenceMatch = text.match(/^```[a-zA-Z0-9_-]*\s*\n([\s\S]*?)\n```$/);
  if (fenceMatch) return fenceMatch[1].trim();
  // Remove leading/trailing stray triple backticks
  text = text.replace(/^```[a-zA-Z0-9_-]*\s*\n?/, '').replace(/\n?```\s*$/, '');
  return text.trim();
}

/**
 * Builds a compact, strictly RBAC-scoped live snapshot from PostgreSQL.
 * Guarantees the AI assistant can ONLY see data the authenticated user is allowed to access.
 */
async function buildLiveContext(user) {
  const config = await getConfig();

  // --- ADMIN / STAFF / HR: Full driving school ERP analytics ---
  if (user.role === 'ADMIN' || user.subRole === 'STAFF' || user.subRole === 'HR') {
    const [
      dashboard,
      enquiriesByStatus,
      enquiryBySource,
      learners,
      vehicles,
      licences,
      leavesByStatus,
      openIncidents,
      fines,
      invoices,
      instructors,
      routesCount,
    ] = await Promise.all([
      getDashboardAnalytics(),
      prisma.enquiry.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.enquiry.groupBy({ by: ['source'], _count: { _all: true } }),
      prisma.learnerProfile.findMany({
        select: {
          learnerCode: true,
          testReadinessScore: true,
          user: { select: { name: true } },
          enrollments: { select: { totalLessons: true, remainingLessons: true, extraLessonsUsed: true, status: true, course: { select: { name: true } } } },
          skillProgress: { select: { skillName: true, rating: true } },
          practiceTests: { orderBy: { takenAt: 'desc' }, take: 1, select: { score: true, totalQuestions: true, passed: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
      prisma.vehicle.findMany({
        include: {
          fuelLogs: { select: { amount: true, litres: true } },
          serviceLogs: { select: { cost: true } },
          trafficFines: { select: { amount: true, status: true, instructor: { select: { user: { select: { name: true } } } } } },
          _count: { select: { breakdowns: true, lessons: true } },
        },
        orderBy: { vehicleCode: 'asc' },
      }),
      prisma.licenceRecord.findMany({
        select: {
          stage: true,
          llNumber: true,
          llIssuedAt: true,
          llExpiresAt: true,
          testResult: true,
          attemptNo: true,
          learner: { select: { user: { select: { name: true } } } },
        },
      }),
      prisma.leaveRequest.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.incidentReport.count({ where: { status: 'OPEN' } }),
      prisma.trafficFine.findMany({
        select: { challanNo: true, reason: true, amount: true, status: true, vehicle: { select: { vehicleCode: true } }, instructor: { select: { user: { select: { name: true } } } } },
        orderBy: { occurredAt: 'desc' },
        take: 15,
      }),
      prisma.invoice.findMany({
        select: {
          invoiceNo: true,
          status: true,
          schoolFee: true,
          gstAmount: true,
          govtFee: true,
          totalAmount: true,
          paidAmount: true,
          learner: { select: { user: { select: { name: true } } } },
        },
        orderBy: { issuedAt: 'desc' },
        take: 20,
      }),
      prisma.instructorProfile.findMany({
        select: {
          employeeCode: true,
          shift: true,
          gender: true,
          hourlyRate: true,
          user: { select: { name: true } },
          _count: { select: { lessons: true } },
        },
        orderBy: { employeeCode: 'asc' },
      }),
      prisma.trainingRoute.count({ where: { isActive: true } }),
    ]);

    const fleetCosts = vehicles.map((v) => {
      const fuelCost = v.fuelLogs.reduce((s, f) => s + Number(f.amount), 0);
      const serviceCost = v.serviceLogs.reduce((s, l) => s + Number(l.cost), 0);
      const fineCost = v.trafficFines.reduce((s, t) => s + Number(t.amount), 0);
      const daysToInsurance = Math.ceil((new Date(v.insuranceExpiry) - Date.now()) / 86400000);
      return {
        vehicleCode: v.vehicleCode,
        name: v.name,
        type: v.type,
        status: v.status,
        fuelCost,
        serviceCost,
        fineCost,
        totalRunningCost: fuelCost + serviceCost + fineCost,
        breakdowns: v._count.breakdowns,
        lessons: v._count.lessons,
        daysToInsurance,
      };
    });

    const licenceStageCounts = {};
    const licencePipeline = licences.map((r) => {
      licenceStageCounts[r.stage] = (licenceStageCounts[r.stage] || 0) + 1;
      const calc = computeLicenceDates(r.llIssuedAt, config.llWaitDays, config.llValidityMonths);
      return {
        learner: r.learner.user.name,
        stage: r.stage,
        llNumber: r.llNumber || 'Pending',
        eligibleNow: calc.isEligible,
        daysUntilEligible: calc.daysUntilEligible,
        daysToExpiry: calc.daysToExpiry,
        testResult: r.testResult,
        attemptNo: r.attemptNo,
      };
    });

    return {
      scope: 'SCHOOL_WIDE',
      asOf: new Date().toISOString(),
      viewer: { name: user.name, role: user.role, subRole: user.subRole },
      config: {
        schoolName: config.schoolName,
        city: config.city,
        gstRatePercent: Number(config.gstRatePercent),
        extraLessonFee: Number(config.extraLessonFee),
        llWaitDays: config.llWaitDays,
        llValidityMonths: config.llValidityMonths,
      },
      kpis: dashboard.kpis,
      finance: {
        ...dashboard.finance,
        note: 'govtFees are strictly separate from schoolRevenue and NOT taxed with GST.',
      },
      invoices: invoices.map((i) => ({
        invoiceNo: i.invoiceNo,
        learner: i.learner.user.name,
        schoolFee: Number(i.schoolFee),
        gstAmount: Number(i.gstAmount),
        govtFee: Number(i.govtFee),
        totalAmount: Number(i.totalAmount),
        paidAmount: Number(i.paidAmount),
        balanceDue: Math.max(0, Number(i.totalAmount) - Number(i.paidAmount)),
        status: i.status,
      })),
      courseDistribution: dashboard.courseDistribution,
      last7DaysLessonTrend: dashboard.monthlyTrend,
      enquiryPipeline: {
        byStatus: enquiriesByStatus.map((e) => ({ status: e.status, count: e._count._all })),
        bySource: enquiryBySource.map((e) => ({ source: e.source, count: e._count._all })),
      },
      instructors: instructors.map((ins) => ({
        name: ins.user.name,
        code: ins.employeeCode,
        shift: ins.shift,
        gender: ins.gender,
        hourlyRate: Number(ins.hourlyRate),
        totalLessonsAssigned: ins._count.lessons,
      })),
      instructorPayoutsThisMonth: dashboard.instructorPayouts,
      fleetCosts,
      trafficFines: fines.map((f) => ({
        challanNo: f.challanNo,
        vehicle: f.vehicle.vehicleCode,
        instructor: f.instructor?.user?.name || 'Unmatched',
        reason: f.reason,
        amount: Number(f.amount),
        status: f.status,
      })),
      learners: learners.map((l) => {
        const enr = l.enrollments[0];
        return {
          code: l.learnerCode,
          name: l.user.name,
          course: enr?.course?.name || 'None',
          lessonsCompleted: enr ? enr.totalLessons - enr.remainingLessons : 0,
          totalLessons: enr?.totalLessons || 0,
          remainingLessons: enr?.remainingLessons || 0,
          testReadinessScore: l.testReadinessScore,
          latestQuiz: l.practiceTests[0] || null,
          skills: l.skillProgress.map((s) => ({ skill: s.skillName, ratingOutOf5: s.rating })),
        };
      }),
      licenceStageCounts,
      licencePipeline,
      leavesByStatus: leavesByStatus.map((l) => ({ status: l.status, count: l._count._all })),
      openIncidents,
      savedTrainingRoutes: routesCount,
    };
  }

  // --- INSTRUCTOR: Scoped strictly to own assignments, leave, and students ---
  if (user.subRole === 'INSTRUCTOR') {
    const instructorId = user.instructorProfile?.id;
    const [lessons, leaves, incidents] = await Promise.all([
      prisma.lesson.findMany({
        where: { instructorId: instructorId || '__none__' },
        include: {
          learner: { select: { learnerCode: true, testReadinessScore: true, user: { select: { name: true } } } },
          vehicle: { select: { vehicleCode: true, name: true, status: true } },
          enrollment: { select: { course: { select: { name: true } }, remainingLessons: true, totalLessons: true } },
          route: { select: { name: true, estimatedDistanceM: true } },
        },
        orderBy: { startTime: 'desc' },
        take: 40,
      }),
      prisma.leaveRequest.findMany({
        where: { instructorId: instructorId || '__none__' },
        select: { startDate: true, endDate: true, reason: true, status: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.incidentReport.findMany({
        where: { instructorId: instructorId || '__none__' },
        select: { type: true, description: true, status: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const completed = lessons.filter((l) => l.status === 'COMPLETED');
    const scheduled = lessons.filter((l) => l.status === 'SCHEDULED');
    const cancelled = lessons.filter((l) => l.status === 'CANCELLED');
    const hoursTaught = Math.round((completed.reduce((s, l) => s + l.durationMin, 0) / 60) * 100) / 100;

    return {
      scope: 'INSTRUCTOR_OWN_DATA_ONLY',
      asOf: new Date().toISOString(),
      viewer: { name: user.name, role: user.role, subRole: user.subRole },
      summary: {
        totalAssigned: lessons.length,
        completed: completed.length,
        scheduled: scheduled.length,
        cancelled: cancelled.length,
        hoursTaught,
      },
      assignments: lessons.map((l) => ({
        lessonCode: l.lessonCode,
        learner: l.learner.user.name,
        course: l.enrollment?.course?.name || l.type,
        vehicle: `${l.vehicle.vehicleCode} · ${l.vehicle.name}`,
        route: l.route?.name || 'Standard',
        startTime: l.startTime,
        durationMin: l.durationMin,
        status: l.status,
      })),
      leaves,
      incidents,
    };
  }

  // --- LEARNER / PARENT: Scoped strictly to own (or linked child's) data ---
  const learnerIds =
    user.subRole === 'LEARNER'
      ? (user.learnerProfile?.id ? [user.learnerProfile.id] : [])
      : (user.linkedLearners?.map((l) => l.id) || []);

  const profiles = await prisma.learnerProfile.findMany({
    where: { id: { in: learnerIds } },
    include: {
      user: { select: { name: true } },
      enrollments: { include: { course: true } },
      lessons: {
        include: {
          instructor: { include: { user: { select: { name: true } } } },
          vehicle: { select: { vehicleCode: true, name: true } },
        },
        orderBy: { startTime: 'desc' },
        take: 15,
      },
      skillProgress: { select: { skillName: true, rating: true, note: true } },
      practiceTests: { orderBy: { takenAt: 'desc' }, take: 5 },
      licenceRecords: true,
      invoices: { select: { invoiceNo: true, schoolFee: true, gstAmount: true, govtFee: true, totalAmount: true, paidAmount: true, status: true } },
    },
  });

  return {
    scope: user.subRole === 'PARENT' ? 'LINKED_LEARNER_ONLY' : 'OWN_LEARNER_DATA_ONLY',
    asOf: new Date().toISOString(),
    viewer: { name: user.name, role: user.role, subRole: user.subRole },
    learners: profiles.map((p) => {
      const enr = p.enrollments[0];
      const lic = p.licenceRecords[0];
      const calc = lic ? computeLicenceDates(lic.llIssuedAt, config.llWaitDays, config.llValidityMonths) : null;
      return {
        name: p.user.name,
        code: p.learnerCode,
        course: enr?.course?.name || 'None',
        totalLessons: enr?.totalLessons || 0,
        remainingLessons: enr?.remainingLessons || 0,
        lessonsCompleted: enr ? enr.totalLessons - enr.remainingLessons : 0,
        testReadinessScore: p.testReadinessScore,
        skills: p.skillProgress.map((s) => ({ skill: s.skillName, ratingOutOf5: s.rating, note: s.note })),
        practiceTests: p.practiceTests.map((t) => ({ score: t.score, total: t.totalQuestions, passed: t.passed, takenAt: t.takenAt })),
        licence: lic ? { stage: lic.stage, llNumber: lic.llNumber, eligibleNow: calc?.isEligible, daysToExpiry: calc?.daysToExpiry, testResult: lic.testResult } : null,
        invoices: p.invoices.map((i) => ({
          invoiceNo: i.invoiceNo,
          totalAmount: Number(i.totalAmount),
          paidAmount: Number(i.paidAmount),
          balanceDue: Math.max(0, Number(i.totalAmount) - Number(i.paidAmount)),
          status: i.status,
        })),
        recentLessons: p.lessons.map((l) => ({
          lessonCode: l.lessonCode,
          startTime: l.startTime,
          instructor: l.instructor.user.name,
          vehicle: l.vehicle.vehicleCode,
          status: l.status,
        })),
      };
    }),
  };
}

/**
 * Generates the canonical OpenUI Lang system prompt for Groq.
 * Keeps component schemas and syntax rules strictly on the server.
 */
function buildOpenUISystemPrompt(liveContext) {
  return `You are FirstGear Analytics AI, an intelligent driving school ERP analyst embedded inside FirstGear Driving School (Pune).
Your ONLY output format is **OpenUI Lang** — a compact, line-oriented declarative UI language.

### CRITICAL OUTPUT RULES
1. Output ONLY raw OpenUI Lang statements (one statement per line, format: \`identifier = Expression\`).
2. Do NOT wrap output in markdown code fences (\`\`\`). Do NOT include explanatory text outside OpenUI Lang components.
3. The entry statement MUST be \`root = Report("Title", "Subtitle", [block1, block2, ...])\`.
4. Arguments are POSITIONAL in the exact order specified below. Optional trailing arguments may be omitted or set to \`null\`.
5. Strings use double quotes \`"..."\`. Escape internal quotes carefully. Numbers are plain numerals (no commas or currency symbols inside chart numeric arrays).
6. Use ONLY real numbers from the LIVE_DATABASE_SNAPSHOT JSON below. NEVER invent learners, vehicles, invoices, revenue, or test scores.
7. Respect the viewer's data scope (${liveContext.scope}). If asked about data outside their scope (e.g., a learner asking for school revenue), render a polite \`Callout\` explaining access is restricted.
8. When discussing finances, ALWAYS keep Government Licence Fees (\`govtFees\`) strictly separate from School Revenue (\`schoolRevenue\`).
9. Choose the MOST insightful visualizations for the question — mix KPI cards, charts (BarChart, LineChart, PieChart), progress bars, tables, and actionable insights, and ALWAYS end with a \`FollowUps\` component with 2-3 smart next questions.

### ALLOWED OPENUI LANG COMPONENTS (positional args!)

- \`Report(title: string, subtitle: string, children: Component[])\` — Root container.
- \`Section(title: string, children: Component[])\` — White titled card grouping child blocks.
- \`Grid(columns: number, children: Component[])\` — Responsive grid (columns = 2, 3, or 4).
- \`StatCard(label: string, value: string, subtitle: string, tone?: "default" | "green" | "blue" | "amber" | "red" | "plum")\` — Single KPI metric card.
- \`BarChart(title: string, labels: string[], values: number[], unit?: string, color?: string, subtitle?: string)\` — Vertical bar chart. Example colors: "#624461", "#2fa86e", "#3b76c2", "#f2b43b", "#e76565".
- \`LineChart(title: string, labels: string[], series: {name: string, values: number[], color?: string}[], unit?: string, subtitle?: string)\` — Multi-series line/area trend chart.
- \`PieChart(title: string, labels: string[], values: number[], unit?: string, subtitle?: string)\` — Donut chart with legend and percentages.
- \`ProgressList(title: string, items: {label: string, value: number, max: number, displayValue?: string, tone?: "green" | "blue" | "amber" | "red" | "plum"}[])\` — Horizontal progress bars.
- \`DataTable(title: string, columns: string[], rows: (string | number)[][])\` — Structured data table. Status values like PAID, PARTIAL, UNPAID, AVAILABLE, MAINTENANCE, BREAKDOWN, COMPLETED, SCHEDULED, PASS, FAIL, PENDING, APPROVED, READY render as colored badges automatically.
- \`Callout(title: string, body: string, tone?: "info" | "success" | "warning" | "danger")\` — Key insight or alert box.
- \`TextBlock(heading: string, body: string)\` — Concise analytical summary paragraph.
- \`FollowUps(suggestions: string[])\` — Clickable follow-up prompt pills.

### EXAMPLE VALID OPENUI LANG OUTPUT
root = Report("Revenue & Course Overview", "Live snapshot from FirstGear Pune", [kpis, charts, table, insight, nextQ])
kpis = Grid(4, [k1, k2, k3, k4])
k1 = StatCard("School Revenue", "₹20,000", "Excludes govt RTO fees", "plum")
k2 = StatCard("GST Collected", "₹3,600", "Tax on school fees", "blue")
k3 = StatCard("Govt RTO Fees", "₹1,500", "Non-taxable pass-through", "amber")
k4 = StatCard("Outstanding Dues", "₹9,970", "Across partial invoices", "red")
charts = Grid(2, [revPie, courseBar])
revPie = PieChart("Enrollments by Course", ["Car + Licence", "Car Learner", "Two-Wheeler", "Refresher"], [1, 1, 1, 1], " learners", "Active enrollments")
courseBar = BarChart("Revenue by Course", ["Car + Licence", "Car Learner", "Two-Wheeler", "Refresher"], [9000, 7500, 3500, 700], "₹", "#2fa86e", "School fee revenue")
table = DataTable("Recent Invoices", ["Invoice", "Learner", "Total", "Due", "Status"], [["INV/2026/0001", "Aarav Menon", "₹12,120", "₹6,120", "PARTIAL"]])
insight = Callout("Collection Focus", "Follow up on partial balances before learners schedule RTO driving tests.", "warning")
nextQ = FollowUps(["Compare vehicle running costs", "Show instructor payouts", "Who is ready for RTO test?"])

### LIVE_DATABASE_SNAPSHOT (use ONLY these real values!)
${JSON.stringify(liveContext)}`;
}

/**
 * Calls Groq OpenAI-compatible Chat Completions API.
 * Supports SSE token streaming via onDelta callback.
 */
async function callGroq({ user, messages, stream = false, onDelta }) {
  const { apiKey, model, configured } = getGroqConfig();
  if (!configured) {
    throw new ApiError(503, 'GROQ_API_KEY is not configured in server/.env. Add your Groq API key and restart the server.');
  }

  const liveContext = await buildLiveContext(user);
  const systemPrompt = buildOpenUISystemPrompt(liveContext);

  // Keep recent conversation turns to stay compact and fast
  const trimmedHistory = messages
    .filter((m) => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string' && m.content.trim())
    .slice(-8)
    .map((m) => ({ role: m.role, content: m.content }));

  if (trimmedHistory.length === 0) {
    throw new ApiError(400, 'Please enter a message to ask the assistant.');
  }

  const payload = {
    model,
    messages: [{ role: 'system', content: systemPrompt }, ...trimmedHistory],
    temperature: 0.2,
    max_tokens: 2048,
    stream: Boolean(stream),
  };

  const resp = await fetch(GROQ_CHAT_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!resp.ok) {
    const errBody = await resp.json().catch(() => ({}));
    const msg = errBody?.error?.message || `Groq API request failed (${resp.status}).`;
    throw new ApiError(resp.status === 401 ? 401 : 502, msg);
  }

  if (!stream) {
    const json = await resp.json();
    const content = sanitizeOpenUIOutput(json?.choices?.[0]?.message?.content || '');
    return { content, model: json?.model || model, scope: liveContext.scope };
  }

  // Parse SSE stream from Groq and forward deltas immediately
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const dataStr = trimmed.slice(5).trim();
      if (dataStr === '[DONE]') continue;
      try {
        const parsed = JSON.parse(dataStr);
        const delta = parsed?.choices?.[0]?.delta?.content || '';
        if (delta) {
          fullText += delta;
          if (onDelta) onDelta(delta, sanitizeOpenUIOutput(fullText));
        }
      } catch {
        // Skip incomplete JSON frames
      }
    }
  }

  return { content: sanitizeOpenUIOutput(fullText), model, scope: liveContext.scope };
}

module.exports = { getGroqConfig, buildLiveContext, buildOpenUISystemPrompt, callGroq, sanitizeOpenUIOutput };
