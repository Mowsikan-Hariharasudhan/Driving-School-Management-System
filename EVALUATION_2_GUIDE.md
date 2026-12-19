# Team VelocityX — Evaluation 2 Technical Code Walkthrough Guide

> **Event:** Makeathon 3.0 × Odoo Hackathon, Kochi  
> **Project:** FirstGear Driving School Management System (ERP)  
> **Stack:** React.js (Vite) → Express.js REST API → Prisma ORM → PostgreSQL 18

---

## 1. Architecture & Request Flow

```text
React.js (http://localhost:5173)
  └── src/services/api.js  (attaches JWT Bearer token)
        ↓ HTTP /api/*
Express.js (http://localhost:5000)
  ├── src/index.js               (mounts middleware & domain routers)
  ├── src/middleware/auth.js     (JWT verify + 3-category RBAC)
  ├── src/routes/*.js            (Zod input validation + HTTP handlers)
  ├── src/services/*.js          (pure business logic + Prisma transactions)
  └── src/middleware/errorHandler.js (Zod/Prisma/ApiError → clean JSON)
        ↓ Prisma Client
PostgreSQL 18 (database: firstgear_dsms)
```

---

## 2. Three-Category RBAC (Jury Clarification)

Implemented in `server/prisma/schema.prisma` (`UserRole`, `UserSubRole`) and enforced on the backend in `server/src/middleware/auth.js`:

| Top-Level `role` | Sub-Role (`subRole`) | Scope |
|---|---|---|
| `ADMIN` | `OWNER` | Full ERP access, Configuration, Analytics |
| `EMPLOYEE` | `STAFF` | Enquiries, Enrollment, Scheduling, Fleet, Finance, RTO |
| `EMPLOYEE` | `HR` | Leave approval/rejection, Staff schedules |
| `EMPLOYEE` | `INSTRUCTOR` | Own lessons, Skill feedback, Submit leave requests |
| `USER` | `LEARNER` | Own progress, lessons, practice tests, licence status, invoices |
| `USER` | `PARENT` | Strictly linked child learner's permitted records (`parentUserId`) |

**Key helper:** `canAccessLearner(user, learnerId)` in `server/src/middleware/auth.js` prevents horizontal privilege escalation (verified by Test #12 returning `403`).

---

## 3. Critical Business Logic Walkthrough

### A. Conflict-Safe Booking (`server/src/services/bookingService.js` → `createLessonBooking`)
1. Wrapped in `prisma.$transaction(async (tx) => { ... }, { isolationLevel: 'Serializable' })` so concurrent requests cannot race.
2. Checks vehicle operational status (`vehicle.status !== 'AVAILABLE'` → `409`).
3. Checks instructor vehicle specialization (`canTeachCar` / `canTeachScooter`).
4. Derives exact lesson duration (`30m` scooter, `45m` car, `60m` refresher) from the enrolled course.
5. Validates school operating hours (`6 AM – 8 PM`) and instructor shift hours.
6. Checks **ONLY `APPROVED` leave** (`PENDING` leave never blocks availability).
7. Applies exact interval overlap detection for BOTH instructor and vehicle:
   ```js
   startTime: { lt: requestedEnd },
   endTime:   { gt: requestedStart }
   ```
8. Creating a booking **never** deducts a lesson (`lessonConsumed: false`).

### B. Idempotent Lesson Completion (`completeLesson`)
- Checks `if (lesson.status === 'COMPLETED' && lesson.lessonConsumed)` → returns immediately with `alreadyCompleted: true` (no double deduction!).
- Otherwise updates `status: 'COMPLETED', lessonConsumed: true` and decrements `enrollment.remainingLessons` by exactly `1` (or increments `extraLessonsUsed` when course balance reaches `0`).
- Upserts structured `SkillProgress` ratings inside the same transaction.

### C. Late Cancellation Rule (`cancelLesson`)
- Computes `hoursUntilStart = (startTime - now) / (1000 * 60 * 60)`.
- If `< config.lateCancelHours` (default `3h`), sets `isLateCancel: true` and consumes exactly `1` lesson (guarded by `!lesson.lessonConsumed`).

### D. Trainer Leave Workflow (`server/src/services/leaveService.js`)
- `submitLeaveRequest` creates a `PENDING` record.
- `reviewLeaveRequest` lets HR/Admin set `APPROVED` or `REJECTED`.
- On `APPROVED`, it queries all overlapping `SCHEDULED` lessons and returns them in `affectedLessons` **without deleting them**, and logs an in-app notification.

### E. Licence 30-Day Wait & 6-Month Expiry (`server/src/services/licenceService.js`)
- `computeLicenceDates(llIssuedAt, 30, 6)` computes `eligibleAt` and `expiresAt`.
- `bookRtoTest` blocks any test date `< eligibleAt` or `> expiresAt` with HTTP `400`.
- `recordTestResult` handles `PASS` (review request + next course offer) and `FAIL` (retake flow).

### F. Fleet Breakdown & Fine Tracing (`server/src/services/fleetService.js`)
- `reportBreakdown` marks vehicle `BREAKDOWN`, finds all upcoming `SCHEDULED` lessons, creates a `VehicleBreakdown` row, and logs simulated WhatsApp alerts to affected learners.
- `logTrafficFine` looks up the overlapping lesson for `(vehicleId, occurredAt)` and automatically assigns `instructorId`.

### G. Decimal-Safe GST & Separate Govt Fees (`server/src/services/paymentService.js`)
- Uses `Prisma.Decimal` for all money math (zero floating-point rounding bugs).
- `gstAmount = schoolFee * gstRatePercent / 100`.
- `totalAmount = schoolFee + gstAmount + govtFee` — **government licence fee is strictly separated from school revenue and NOT taxed with GST**.
- `receiptRef` has a `@unique` DB constraint to prevent duplicate payment entries.

---

## 4. Team Ownership Map

- **Naren (Product & Systems Architect):** `analyticsService.js`, `DashboardPage.jsx`, `ConfigPage.jsx`, module boundaries & API contracts.
- **Indiresh (Frontend & UI Engineer):** `client/src/index.css` (Odoo-inspired design system), `Layout.jsx`, `Charts.jsx`, `KpiCard.jsx`, and all page views.
- **Mowsikan (Backend & Business Logic Engineer):** `bookingService.js`, `leaveService.js`, `licenceService.js`, `fleetService.js`, `paymentService.js`, and Express routes.
- **Poovendran (Database & Authentication Engineer):** `server/prisma/schema.prisma`, `seed.js`, `middleware/auth.js`, 3-category RBAC, and DB integrity constraints.

---

## 5. Demo Accounts (Seeded)

| Category | Email | Password |
|---|---|---|
| `ADMIN / OWNER` | `owner@firstgear.in` | `Admin@123` |
| `EMPLOYEE / STAFF` | `staff@firstgear.in` | `Staff@123` |
| `EMPLOYEE / HR` | `hr@firstgear.in` | `Hr@123` |
| `EMPLOYEE / INSTRUCTOR` | `rajesh@firstgear.in` | `Teach@123` |
| `USER / LEARNER` | `aarav@learner.in` | `Learn@123` |
| `USER / PARENT` | `parent.aarav@gmail.com` | `Parent@123` |
