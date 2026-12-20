const prisma = require('../config/prisma');
const { ApiError } = require('../middleware/errorHandler');
const bookingService = require('./bookingService');
const leaveService = require('./leaveService');
const { getGroqConfig } = require('./aiAnalyticsService');

const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';

const ALLOWED_INTENTS = new Set([
  'GET_NEXT_LESSON',
  'GET_SCHEDULE_SUMMARY',
  'ACKNOWLEDGE_LESSON',
  'START_SESSION',
  'COMPLETE_SESSION',
  'REPORT_INCIDENT',
  'SEND_MESSAGE',
  'CHECK_VEHICLE_STATUS',
  'SUBMIT_LEAVE',
  'NAVIGATE',
  'ANSWER_ONLY',
]);

const ALLOWED_ROUTES = new Set([
  '/',
  '/enquiries',
  '/learners',
  '/scheduling',
  '/instructor',
  '/routes',
  '/training',
  '/licences',
  '/fleet',
  '/leaves',
  '/finance',
  '/assistant',
  '/profile',
  '/config',
]);

async function notifyStaff(title, message) {
  const staffUsers = await prisma.user.findMany({
    where: {
      isActive: true,
      OR: [{ role: 'ADMIN' }, { role: 'EMPLOYEE', subRole: { in: ['STAFF', 'HR'] } }],
    },
    select: { id: true },
  });
  if (staffUsers.length === 0) return;
  await prisma.notification.createMany({
    data: staffUsers.map((u) => ({
      userId: u.id,
      channel: 'IN_APP',
      title,
      message,
    })),
  });
}

function formatTimeShort(dt) {
  return new Date(dt).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function ensureCanOperateLesson(user, lesson) {
  if (user.role === 'ADMIN' || user.subRole === 'STAFF' || user.subRole === 'HR') return true;
  if (user.subRole === 'INSTRUCTOR' && user.instructorProfile?.id === lesson.instructorId) return true;
  return false;
}

/**
 * Loads concise, RBAC-scoped context needed to resolve spoken references
 * like "my active lesson", "my next lesson", "Aarav's lesson", or "Car 7".
 */
async function buildVoiceContext(user) {
  const isStaff = user.role === 'ADMIN' || user.subRole === 'STAFF' || user.subRole === 'HR';
  const isInstructor = user.subRole === 'INSTRUCTOR';

  if (isStaff || isInstructor) {
    const whereLesson = isInstructor
      ? { instructorId: user.instructorProfile?.id || '__none__' }
      : {};
    const [lessons, vehicles] = await Promise.all([
      prisma.lesson.findMany({
        where: { ...whereLesson, status: { in: ['SCHEDULED', 'COMPLETED'] } },
        include: {
          learner: { include: { user: { select: { name: true } } } },
          instructor: { include: { user: { select: { name: true } } } },
          vehicle: { select: { id: true, vehicleCode: true, name: true, status: true } },
          route: { select: { name: true } },
          enrollment: { select: { course: { select: { name: true } }, remainingLessons: true } },
        },
        orderBy: { startTime: 'asc' },
        take: 25,
      }),
      prisma.vehicle.findMany({
        select: { id: true, vehicleCode: true, name: true, status: true },
        orderBy: { vehicleCode: 'asc' },
      }),
    ]);

    const activeLesson = lessons.find((l) => l.status === 'SCHEDULED' && l.actualStartTime && !l.actualEndTime) || null;
    const scheduled = lessons.filter((l) => l.status === 'SCHEDULED');

    return {
      role: user.role,
      subRole: user.subRole,
      name: user.name,
      activeLesson: activeLesson
        ? {
            id: activeLesson.id,
            code: activeLesson.lessonCode,
            learner: activeLesson.learner.user.name,
            vehicle: activeLesson.vehicle.vehicleCode,
            vehicleId: activeLesson.vehicle.id,
            startTime: activeLesson.startTime,
          }
        : null,
      scheduledLessons: scheduled.slice(0, 10).map((l) => ({
        id: l.id,
        code: l.lessonCode,
        learner: l.learner.user.name,
        instructor: l.instructor.user.name,
        vehicle: l.vehicle.vehicleCode,
        vehicleName: l.vehicle.name,
        vehicleId: l.vehicle.id,
        route: l.route?.name || 'Standard',
        startTime: l.startTime,
        durationMin: l.durationMin,
        acknowledged: Boolean(l.acknowledgedAt),
        started: Boolean(l.actualStartTime),
      })),
      vehicles,
    };
  }

  // USER (LEARNER / PARENT)
  const learnerIds =
    user.subRole === 'LEARNER'
      ? (user.learnerProfile?.id ? [user.learnerProfile.id] : [])
      : (user.linkedLearners?.map((l) => l.id) || []);

  const lessons = await prisma.lesson.findMany({
    where: { learnerId: { in: learnerIds }, status: 'SCHEDULED' },
    include: {
      learner: { include: { user: { select: { name: true } } } },
      instructor: { include: { user: { select: { name: true } } } },
      vehicle: { select: { vehicleCode: true, name: true } },
      enrollment: { select: { remainingLessons: true, totalLessons: true, course: { select: { name: true } } } },
    },
    orderBy: { startTime: 'asc' },
    take: 5,
  });

  return {
    role: user.role,
    subRole: user.subRole,
    name: user.name,
    scheduledLessons: lessons.map((l) => ({
      id: l.id,
      code: l.lessonCode,
      learner: l.learner.user.name,
      instructor: l.instructor.user.name,
      vehicle: l.vehicle.vehicleCode,
      vehicleName: l.vehicle.name,
      startTime: l.startTime,
      remainingLessons: l.enrollment?.remainingLessons ?? null,
    })),
    vehicles: [],
  };
}

/**
 * Asks Groq to classify a spoken driving command into ONE strict JSON intent.
 */
async function classifyVoiceCommand(transcript, context) {
  const { apiKey, model, configured } = getGroqConfig();
  if (!configured) {
    throw new ApiError(503, 'GROQ_API_KEY is not configured in server/.env.');
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const systemPrompt = `You are "Gear", a hands-free voice co-pilot inside FirstGear Driving School ERP (Pune).
Drivers and instructors speak to you while hands-busy or teaching in a car.
Convert the user's spoken transcript into a SINGLE valid JSON object. Output ONLY raw JSON (no markdown, no explanation).

Today's date: ${todayIso}
User context (use ONLY real IDs and names from here):
${JSON.stringify(context)}

Allowed JSON schema:
{
  "intent": "GET_NEXT_LESSON" | "GET_SCHEDULE_SUMMARY" | "ACKNOWLEDGE_LESSON" | "START_SESSION" | "COMPLETE_SESSION" | "REPORT_INCIDENT" | "SEND_MESSAGE" | "CHECK_VEHICLE_STATUS" | "SUBMIT_LEAVE" | "NAVIGATE" | "ANSWER_ONLY",
  "lessonId": string | null,
  "vehicleId": string | null,
  "incidentType": "BREAKDOWN" | "DELAY" | "LEARNER_ABSENT" | "ROUTE_ISSUE" | "ACCIDENT" | "OTHER" | null,
  "description": string | null,
  "messageType": "UPDATE" | "RESCHEDULE_REQUEST" | "VEHICLE_ISSUE" | "ATTENDANCE" | null,
  "feedbackNote": string | null,
  "skillName": string | null,
  "rating": number | null,
  "startDate": string | null,
  "endDate": string | null,
  "reason": string | null,
  "route": "/" | "/enquiries" | "/learners" | "/scheduling" | "/instructor" | "/routes" | "/training" | "/licences" | "/fleet" | "/leaves" | "/finance" | "/assistant" | "/profile" | "/config" | null,
  "spokenReply": string
}

Rules:
- Keep "spokenReply" very short (1-2 clear sentences), safe for hands-free listening while driving.
- If the user says "start lesson/session", pick active/first scheduled lessonId and intent "START_SESSION".
- If the user says "complete/finish lesson/session" optionally with feedback/skill rating (e.g. "hill start 4"), use "COMPLETE_SESSION".
- If the user says "acknowledge", use "ACKNOWLEDGE_LESSON".
- If the user reports a delay, breakdown, puncture, traffic jam, absent learner, or route issue, use "REPORT_INCIDENT" with matching incidentType and clear description.
- If the user wants to tell office staff something (e.g. "tell office I'll be late"), use "SEND_MESSAGE" or "REPORT_INCIDENT".
- If the user says "apply leave" / "request leave" with dates, compute ISO dates relative to ${todayIso} and use "SUBMIT_LEAVE".
- If the user says "open <page>" / "go to <page>", use "NAVIGATE" with matching route.
- For learners/parents asking about schedule or remaining lessons, use "GET_NEXT_LESSON" or "ANSWER_ONLY" (never allow them to start/complete sessions or report breakdowns).
- NEVER fabricate lessonIds, vehicleIds, or names not in the context.`;

  const resp = await fetch(GROQ_CHAT_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: transcript },
      ],
      temperature: 0.1,
      max_tokens: 450,
    }),
  });

  if (!resp.ok) {
    const errBody = await resp.json().catch(() => ({}));
    throw new ApiError(502, errBody?.error?.message || `Groq voice parsing failed (${resp.status}).`);
  }

  const json = await resp.json();
  const raw = String(json?.choices?.[0]?.message?.content || '').trim();
  const cleaned = raw.replace(/^```(?:json)?\s*\n?/i, '').replace(/\n?```\s*$/, '').trim();

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return { intent: 'ANSWER_ONLY', spokenReply: raw.slice(0, 220) || 'Sorry, I did not catch that command.' };
  }

  if (!ALLOWED_INTENTS.has(parsed.intent)) {
    parsed.intent = 'ANSWER_ONLY';
  }
  return parsed;
}

/**
 * Executes the allowlisted ERP action with full backend RBAC enforcement.
 */
async function executeVoiceCommand(user, transcript) {
  const context = await buildVoiceContext(user);
  const cmd = await classifyVoiceCommand(transcript, context);

  const pickTargetLessonId = () =>
    cmd.lessonId || context.activeLesson?.id || context.scheduledLessons?.[0]?.id || null;

  switch (cmd.intent) {
    case 'GET_NEXT_LESSON': {
      const next = context.activeLesson || context.scheduledLessons?.[0];
      if (!next) {
        return {
          intent: cmd.intent,
          executed: true,
          spokenReply: 'You have no upcoming scheduled lessons right now.',
          actionResult: null,
        };
      }
      const when = formatTimeShort(next.startTime);
      const reply = context.activeLesson
        ? `Your active session is ${next.learner} in ${next.vehicle}, started at ${when}.`
        : `Your next lesson is with ${next.learner} in ${next.vehicle} at ${when}.`;
      return {
        intent: cmd.intent,
        executed: true,
        spokenReply: reply,
        actionResult: next,
      };
    }

    case 'GET_SCHEDULE_SUMMARY': {
      const count = context.scheduledLessons?.length || 0;
      const activeTxt = context.activeLesson ? ` One session is currently active with ${context.activeLesson.learner}.` : '';
      return {
        intent: cmd.intent,
        executed: true,
        spokenReply: `You have ${count} scheduled lesson${count === 1 ? '' : 's'} ahead.${activeTxt}`,
        actionResult: { scheduledCount: count, active: context.activeLesson },
      };
    }

    case 'CHECK_VEHICLE_STATUS': {
      const vList = context.vehicles || [];
      if (vList.length === 0) {
        return {
          intent: cmd.intent,
          executed: false,
          spokenReply: 'Vehicle fleet status is only available for staff and instructors.',
        };
      }
      const match = cmd.vehicleId ? vList.find((v) => v.id === cmd.vehicleId) : null;
      if (match) {
        return {
          intent: cmd.intent,
          executed: true,
          spokenReply: `${match.vehicleCode}, ${match.name}, is currently ${match.status.toLowerCase()}.`,
          actionResult: match,
        };
      }
      const avail = vList.filter((v) => v.status === 'AVAILABLE').length;
      const down = vList.filter((v) => v.status !== 'AVAILABLE').map((v) => `${v.vehicleCode} (${v.status.toLowerCase()})`);
      return {
        intent: cmd.intent,
        executed: true,
        spokenReply: `${avail} of ${vList.length} vehicles are available.${down.length ? ` Unavailable: ${down.join(', ')}.` : ''}`,
        actionResult: { available: avail, total: vList.length },
      };
    }

    case 'ACKNOWLEDGE_LESSON': {
      const lessonId = pickTargetLessonId();
      if (!lessonId) return { intent: cmd.intent, executed: false, spokenReply: 'No scheduled lesson found to acknowledge.' };
      const lesson = await prisma.lesson.findUnique({ where: { id: lessonId } });
      if (!lesson || !ensureCanOperateLesson(user, lesson)) {
        return { intent: cmd.intent, executed: false, spokenReply: 'You are not authorized to acknowledge that lesson.' };
      }
      await prisma.lesson.update({ where: { id: lesson.id }, data: { acknowledgedAt: new Date() } });
      await notifyStaff('Assignment Acknowledged (Voice)', `${user.name} acknowledged ${lesson.lessonCode} via voice assistant.`);
      return {
        intent: cmd.intent,
        executed: true,
        spokenReply: `Done. Lesson ${lesson.lessonCode} acknowledged and office staff notified.`,
        actionResult: { lessonCode: lesson.lessonCode },
      };
    }

    case 'START_SESSION': {
      if (user.role === 'USER') {
        return { intent: cmd.intent, executed: false, spokenReply: 'Only instructors or authorized staff can start a lesson session.' };
      }
      const lessonId = pickTargetLessonId();
      if (!lessonId) return { intent: cmd.intent, executed: false, spokenReply: 'No scheduled lesson found to start.' };
      const lesson = await prisma.lesson.findUnique({
        where: { id: lessonId },
        include: { learner: { include: { user: { select: { name: true } } } } },
      });
      if (!lesson || !ensureCanOperateLesson(user, lesson)) {
        return { intent: cmd.intent, executed: false, spokenReply: 'You are not authorized to start that session.' };
      }
      if (lesson.status !== 'SCHEDULED') {
        return { intent: cmd.intent, executed: false, spokenReply: `Lesson ${lesson.lessonCode} is ${lesson.status.toLowerCase()} and cannot be started.` };
      }
      await prisma.lesson.update({
        where: { id: lesson.id },
        data: { actualStartTime: lesson.actualStartTime || new Date(), acknowledgedAt: lesson.acknowledgedAt || new Date() },
      });
      await notifyStaff('Session Started (Voice)', `${user.name} started lesson ${lesson.lessonCode} hands-free.`);
      return {
        intent: cmd.intent,
        executed: true,
        spokenReply: `Session started for ${lesson.learner.user.name}, lesson ${lesson.lessonCode}. Drive safely!`,
        actionResult: { lessonId: lesson.id, lessonCode: lesson.lessonCode, started: true },
      };
    }

    case 'COMPLETE_SESSION': {
      if (user.role === 'USER') {
        return { intent: cmd.intent, executed: false, spokenReply: 'Only instructors or staff can complete a lesson.' };
      }
      const lessonId = pickTargetLessonId();
      if (!lessonId) return { intent: cmd.intent, executed: false, spokenReply: 'No lesson found to complete.' };
      const lesson = await prisma.lesson.findUnique({ where: { id: lessonId } });
      if (!lesson || !ensureCanOperateLesson(user, lesson)) {
        return { intent: cmd.intent, executed: false, spokenReply: 'You are not authorized to complete that lesson.' };
      }
      const skills =
        cmd.skillName && cmd.rating
          ? [{ skillName: cmd.skillName, rating: Math.max(1, Math.min(5, Number(cmd.rating))), note: cmd.feedbackNote || 'Logged via voice' }]
          : [];
      const res = await bookingService.completeLesson(lesson.id, {
        feedbackNote: cmd.feedbackNote || 'Completed hands-free via voice assistant',
        skills,
      });
      await notifyStaff('Session Completed (Voice)', `${user.name} completed ${lesson.lessonCode}.`);
      const balTxt = res.enrollment ? ` Remaining balance is ${res.enrollment.remainingLessons} lessons.` : '';
      const skillTxt = skills.length ? ` Saved ${skills[0].skillName} as ${skills[0].rating} out of 5.` : '';
      return {
        intent: cmd.intent,
        executed: true,
        spokenReply: res.alreadyCompleted
          ? `Lesson ${lesson.lessonCode} was already completed. No extra lesson deducted.`
          : `Lesson ${lesson.lessonCode} marked complete.${skillTxt}${balTxt}`,
        actionResult: { lessonCode: lesson.lessonCode, remainingLessons: res.enrollment?.remainingLessons ?? null },
      };
    }

    case 'REPORT_INCIDENT': {
      if (user.role === 'USER') {
        return { intent: cmd.intent, executed: false, spokenReply: 'Only instructors or staff can log operational incident reports.' };
      }
      const instructorId = user.instructorProfile?.id;
      const targetLessonId = pickTargetLessonId();
      const targetLesson = targetLessonId
        ? await prisma.lesson.findUnique({ where: { id: targetLessonId }, select: { id: true, instructorId: true, vehicleId: true, lessonCode: true } })
        : null;
      const resolvedInstructorId = instructorId || targetLesson?.instructorId || (await prisma.instructorProfile.findFirst({ select: { id: true } }))?.id;
      if (!resolvedInstructorId) {
        return { intent: cmd.intent, executed: false, spokenReply: 'No instructor profile found to attach this incident.' };
      }
      const allowedTypes = ['BREAKDOWN', 'DELAY', 'LEARNER_ABSENT', 'ROUTE_ISSUE', 'ACCIDENT', 'OTHER'];
      const incidentType = allowedTypes.includes(cmd.incidentType) ? cmd.incidentType : 'DELAY';
      const desc = cmd.description || transcript;
      const incident = await prisma.incidentReport.create({
        data: {
          lessonId: targetLesson?.id || null,
          vehicleId: cmd.vehicleId || targetLesson?.vehicleId || null,
          instructorId: resolvedInstructorId,
          type: incidentType,
          description: desc,
        },
      });
      await notifyStaff(`Voice Alert: ${incidentType}`, `${user.name} reported via voice: ${desc}`);
      return {
        intent: cmd.intent,
        executed: true,
        spokenReply: `Alert sent. Reported ${incidentType.toLowerCase().replace('_', ' ')} and notified office staff immediately.`,
        actionResult: { incidentId: incident.id, type: incidentType },
      };
    }

    case 'SEND_MESSAGE': {
      if (user.role === 'USER') {
        return { intent: cmd.intent, executed: false, spokenReply: 'Assignment messaging is available for instructors and office staff.' };
      }
      const lessonId = pickTargetLessonId();
      if (!lessonId) return { intent: cmd.intent, executed: false, spokenReply: 'No lesson found to attach that message to.' };
      const lesson = await prisma.lesson.findUnique({
        where: { id: lessonId },
        include: { instructor: { include: { user: { select: { id: true } } } } },
      });
      if (!lesson || !ensureCanOperateLesson(user, lesson)) {
        return { intent: cmd.intent, executed: false, spokenReply: 'You are not authorized to message on that assignment.' };
      }
      const body = cmd.description || cmd.feedbackNote || transcript;
      const mType = ['UPDATE', 'RESCHEDULE_REQUEST', 'VEHICLE_ISSUE', 'ATTENDANCE'].includes(cmd.messageType)
        ? cmd.messageType
        : 'UPDATE';
      await prisma.assignmentMessage.create({
        data: {
          lessonId: lesson.id,
          senderId: user.id,
          senderName: user.name,
          senderRole: user.subRole || user.role,
          messageType: mType,
          body,
        },
      });
      if (user.subRole === 'INSTRUCTOR') {
        await notifyStaff(`${mType} · ${lesson.lessonCode} (Voice)`, `${user.name}: ${body}`);
      } else {
        await prisma.notification.create({
          data: {
            userId: lesson.instructor.user.id,
            channel: 'IN_APP',
            title: `Update on ${lesson.lessonCode}`,
            message: `${user.name}: ${body}`,
          },
        });
      }
      return {
        intent: cmd.intent,
        executed: true,
        spokenReply: `Message sent on lesson ${lesson.lessonCode}.`,
        actionResult: { lessonCode: lesson.lessonCode, messageType: mType },
      };
    }

    case 'SUBMIT_LEAVE': {
      if (user.subRole !== 'INSTRUCTOR' || !user.instructorProfile?.id) {
        return { intent: cmd.intent, executed: false, spokenReply: 'Only instructors can apply for trainer leave via voice.' };
      }
      const sDate = cmd.startDate ? new Date(cmd.startDate) : new Date(Date.now() + 86400000);
      const eDate = cmd.endDate ? new Date(cmd.endDate) : sDate;
      const reason = cmd.reason || transcript;
      await leaveService.submitLeaveRequest({
        instructorId: user.instructorProfile.id,
        startDate: sDate.toISOString(),
        endDate: eDate.toISOString(),
        reason,
      });
      await notifyStaff('Leave Request (Voice)', `${user.name} requested leave: ${reason}`);
      return {
        intent: cmd.intent,
        executed: true,
        spokenReply: `Leave request submitted as pending for ${sDate.toDateString()}. HR has been notified.`,
        actionResult: { startDate: sDate, endDate: eDate },
      };
    }

    case 'NAVIGATE': {
      const target = ALLOWED_ROUTES.has(cmd.route) ? cmd.route : null;
      if (!target) {
        return { intent: 'ANSWER_ONLY', executed: false, spokenReply: 'Sorry, I could not find that page.' };
      }
      return {
        intent: cmd.intent,
        executed: true,
        navigateTo: target,
        spokenReply: cmd.spokenReply || `Opening ${target.replace('/', '') || 'dashboard'}.`,
        actionResult: { route: target },
      };
    }

    default:
      return {
        intent: 'ANSWER_ONLY',
        executed: true,
        spokenReply: cmd.spokenReply || 'Okay.',
        actionResult: null,
      };
  }
}

module.exports = { executeVoiceCommand };
