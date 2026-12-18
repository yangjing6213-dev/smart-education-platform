import { applyTeacherLeave, listTeacherLeaves, reviewTeacherLeave } from "./leaves.js";
import { knownDbConflict } from "../transaction-conflict.js";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  DEFAULT_ATTENDANCE_RADIUS_M,
  type AdminAttendanceView,
  type AttendanceCorrection,
  type AttendanceExceptionInput,
  type AttendanceExceptionView,
  type TeacherCalendarDayChange,
  type AttendanceRuleInput,
  type StaffAttendanceView,
  type TeacherPunchInput,
} from "@student-care/contracts";
import {
  businessDate,
  businessTime,
  checkLocation,
  dateShift,
  intervalContains,
  record,
  reject,
  ruleInput,
  summarize,
  validDate,
  validSlot,
  validText,
  validTime,
  validUuid,
  validateOverride,
} from "./rules.js";
import {
  effectiveRules,
  project,
  scheduledSlots,
  slotKey,
  type Assignment,
  type Exception,
  type Fact,
  type Planned,
  type Rule,
  type Snapshot,
  type StatusEvent,
} from "./projection.js";

type Tx = Prisma.TransactionClient;
export interface TeacherAttendanceContext {
  tenant: string;
  campus: string;
  actor: string;
  manager: boolean;
  allowedCampuses?: string[];
}
export type Operation = "read" | "punch" | "correct" | "review" | "rules" | "enroll" | "exception" | "leave" | "leaveReview";

async function authorized(tx: Tx, c: TeacherAttendanceContext) {
  const members = await tx.membership.findMany({
    where: {
      tenantId: c.tenant,
      userId: c.actor,
      status: "ACTIVE",
      role: c.manager ? "INSTITUTION_ADMIN" : "STAFF",
      user: { status: "ACTIVE" },
    },
    select: {
      campuses: {
        where: { campus: { status: "ACTIVE" } },
        select: { campus: { select: { id: true, name: true } } },
      },
    },
  });
  const allowed = new Map(
    members.flatMap((m) =>
      m.campuses
        .filter(({ campus }) => !c.allowedCampuses || c.allowedCampuses.includes(campus.id))
        .map(({ campus }) => [campus.id, campus.name] as const),
    ),
  );
  if (!allowed.has(c.campus)) reject("FORBIDDEN_SCOPE", 403);
  return allowed;
}
async function snapshot(
  tx: Tx,
  c: TeacherAttendanceContext,
  month: string,
  campuses: string[],
): Promise<Snapshot> {
  const first = month + "-01",
    next = dateShift(
      month +
        "-" +
        new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate(),
      1,
    );
  // Resolve one owner for each teacher/date/slot across a transfer before filtering the response.
  const roster = c.manager
    ? Prisma.sql`AND m.user_id IN (
    SELECT scoped.user_id FROM memberships scoped JOIN membership_campuses sm ON sm.tenant_id=scoped.tenant_id AND sm.membership_id=scoped.id
    WHERE scoped.tenant_id=${c.tenant}::uuid AND scoped.role='STAFF' AND sm.campus_id::text IN (${Prisma.join(campuses)}))`
    : Prisma.sql`AND m.user_id=${c.actor}::uuid`;
  const assignments = await tx.$queryRaw<
    Assignment[]
  >`SELECT m.user_id AS teacher_id,coalesce(a.display_name,'老师') AS name, mc.campus_id,c.name AS campus_name,
    greatest(m.created_at,mc.created_at) AS from_at, CASE WHEN m.status='ACTIVE' THEN NULL ELSE m.updated_at END AS until_at,
    coalesce(e.start_date,c.teacher_attendance_default_from)::text AS start_date, u.status AS user_status FROM memberships m JOIN users u ON u.id=m.user_id
    JOIN membership_campuses mc ON mc.tenant_id=m.tenant_id AND mc.membership_id=m.id JOIN campuses c ON c.tenant_id=mc.tenant_id AND c.id=mc.campus_id
    LEFT JOIN invite_auth_accounts a ON a.user_id=m.user_id LEFT JOIN teacher_attendance_enrollments e ON e.tenant_id=m.tenant_id AND e.teacher_id=m.user_id
    WHERE m.tenant_id=${c.tenant}::uuid AND m.role='STAFF' ${roster}
    ORDER BY from_at,m.id,mc.campus_id`;
  const teacherIds = [...new Set(assignments.map((m) => m.teacher_id))];
  const teacherList = Prisma.join(teacherIds.length ? teacherIds : [""]);
  const campusesToCompute = Prisma.join([
    ...new Set([...campuses, ...assignments.map((m) => m.campus_id)]),
  ]);
  const rules = await tx.$queryRaw<
    Rule[]
  >`SELECT r.id,r.campus_id,r.payload FROM teacher_attendance_rules r WHERE r.tenant_id=${c.tenant}::uuid
    AND r.campus_id::text IN (${campusesToCompute}) ORDER BY r.effective_date DESC,r.created_at DESC,r.id DESC`;
  const exceptions = await tx.$queryRaw<
    Exception[]
  >`SELECT campus_id,teacher_id,day::text AS date,slots,reason,id AS revision,schedule_override FROM teacher_attendance_exceptions
    WHERE tenant_id=${c.tenant}::uuid AND day>=${first}::date AND day<${next}::date
    AND campus_id::text IN (${campusesToCompute}) AND (teacher_id IS NULL OR teacher_id::text IN (${teacherList}))
    ORDER BY created_at DESC,id DESC`;
  const facts = await tx.$queryRaw<
    Fact[]
  >`SELECT f.teacher_id,f.campus_id,c.name AS campus_name,coalesce(a.display_name,'老师') AS teacher_name,f.day::text AS date,
    f.rule_id,f.definition,f.original_at,f.source FROM teacher_attendance_facts f JOIN campuses c ON c.tenant_id=f.tenant_id AND c.id=f.campus_id
    LEFT JOIN invite_auth_accounts a ON a.user_id=f.teacher_id WHERE f.tenant_id=${c.tenant}::uuid AND f.day>=${first}::date AND f.day<${next}::date
    AND f.teacher_id::text IN (${teacherList})`;
  const corrections = await tx.$queryRaw<
    AttendanceCorrection[]
  >`SELECT x.id,x.campus_id,x.teacher_id,coalesce(a.display_name,'老师') AS teacher_name,
    x.day::text AS date,x.slot,x.actual_time,x.reason,x.status,x.review_reason,
    (${c.manager} AND x.status='PENDING' AND x.campus_id=${c.campus}::uuid AND x.teacher_id<>${c.actor}::uuid) AS can_review
    FROM teacher_attendance_corrections x LEFT JOIN invite_auth_accounts a ON a.user_id=x.teacher_id
    WHERE x.tenant_id=${c.tenant}::uuid AND x.day>=${first}::date AND x.day<${next}::date
    AND x.teacher_id::text IN (${teacherList}) ORDER BY x.created_at DESC,x.id DESC`;
  const events = teacherIds.length
    ? await tx.$queryRaw<
        StatusEvent[]
      >`SELECT subject_user_id AS teacher_id,action,created_at AS at FROM managed_account_audit_events
    WHERE tenant_id=${c.tenant}::uuid AND subject_user_id::text IN (${Prisma.join(teacherIds)}) AND action IN ('SUSPENDED','RESTORED') ORDER BY created_at DESC,id DESC`
    : [];
  const leaves = await tx.$queryRaw<NonNullable<Snapshot["leaves"]>>`
    SELECT teacher_id,campus_id,to_char(start_at,'YYYY-MM-DD"T"HH24:MI') AS start_at,
        to_char(end_at,'YYYY-MM-DD"T"HH24:MI') AS end_at
      FROM teacher_leave_requests WHERE tenant_id=${c.tenant}::uuid AND status='APPROVED'
        AND start_at<${next}::date AND end_at>=${first}::date
        AND campus_id::text IN (${campusesToCompute}) AND teacher_id::text IN (${teacherList})`;
  return { assignments, rules, exceptions, facts, corrections, events, leaves };
}
function exposedExceptions(rows: Exception[], campus: string): AttendanceExceptionView[] {
  const seen = new Set<string>();
  return rows
    .filter((x) => {
      const key = x.date + "/" + x.teacher_id;
      if (x.campus_id !== campus || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map(({ date, teacher_id, slots, reason, revision, schedule_override }) => ({
      date, teacher_id, slots, reason, revision, schedule_override: schedule_override ?? undefined,
    }));
}
async function saveFact(tx: Tx, c: TeacherAttendanceContext, plan: Planned, date: string) {
  const definition = { ...plan.definition, requires_review: plan.row.status === "REVIEW" };
  await tx.$executeRaw`INSERT INTO teacher_attendance_facts(tenant_id,campus_id,teacher_id,day,slot,rule_id,definition)
    VALUES(${c.tenant}::uuid,${plan.rule.campus_id}::uuid,${c.actor}::uuid,${date}::date,${plan.row.slot},${plan.rule.id}::uuid,${JSON.stringify(definition)}::jsonb)
    ON CONFLICT(tenant_id,teacher_id,day,slot) DO NOTHING`;
}
export class TeacherAttendanceService {
  constructor(
    private readonly db: PrismaClient,
    private readonly now: () => Date = () => new Date(),
  ) {}
  private async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.db.$transaction(fn, {
          isolationLevel: "Serializable",
          maxWait: 5000,
          timeout: 20000,
        });
      } catch (e) {
        if (!knownDbConflict(e)) throw e;
        if (attempt === 2) reject("CONFLICT", 409);
      }
    }
  }
  async read(
    c: TeacherAttendanceContext,
    month: string,
    all = false,
  ): Promise<AdminAttendanceView | StaffAttendanceView> {
    return this.db.$transaction(
      async (tx) => {
        const allowed = await authorized(tx, c),
          campuses = all && c.manager ? [...allowed.keys()] : [c.campus];
        const data = await snapshot(tx, c, month, campuses),
          now = this.now(),
          today = businessDate(now);
        const { days: allDays, bySlot } = project(data, month, now);
        const days = c.manager
          ? allDays
              .map((d) => ({ ...d, slots: d.slots.filter((r) => campuses.includes(r.campus_id)) }))
              .filter((d) => d.slots.length)
          : allDays;
        const base = {
          today,
          month,
          campus_id: c.campus,
          campus_name: allowed.get(c.campus)!,
          days,
          summary: summarize(days, today),
          corrections: data.corrections.filter((x) => !c.manager || x.campus_id === c.campus),
        };
        if (!c.manager) {
          const current = [...bySlot.values()].find(
            (x) =>
              bySlot.get(slotKey(c.actor, today, x.row.slot)) === x &&
              x.row.campus_id === c.campus &&
              x.row.status === "PENDING" &&
              intervalContains({ ...x.definition, enabled: true }, businessTime(now)),
          );
          const rule =
            current?.rule ??
            effectiveRules(data.rules).find((x) => x.campus_id === c.campus && x.payload.effective_date <= today);
          return {
            ...base,
            current_slot: current?.row.slot ?? null,
            radius_m: rule?.payload.radius_m ?? DEFAULT_ATTENDANCE_RADIUS_M,
            enrolled_from: data.assignments.find((x) => x.start_date)?.start_date ?? null,
          };
        }
        const roster = data.assignments.filter(
          (x) => x.campus_id === c.campus && !x.until_at && x.user_status === "ACTIVE",
        );
        return {
          ...base,
          teachers: [
            ...new Map(
              roster.map((x) => [
                x.teacher_id,
                { id: x.teacher_id, name: x.name, start_date: x.start_date },
              ]),
            ).values(),
          ],
          rules: effectiveRules(data.rules)
            .filter((x) => x.campus_id === c.campus)
            .map((x) => ({ ...x.payload, id: x.id })),
          exceptions: exposedExceptions(data.exceptions, c.campus),
          campus_reports: campuses.map((id) => ({
            campus_id: id,
            campus_name: allowed.get(id)!,
            summary: summarize(
              days.map((d) => ({ ...d, slots: d.slots.filter((r) => r.campus_id === id) })),
              today,
            ),
          })),
        };
      },
      { isolationLevel: "RepeatableRead", maxWait: 5000, timeout: 20000 },
    );
  }
  async listLeaves(c: TeacherAttendanceContext) {
    return this.db.$transaction(async (tx) => {
      await authorized(tx, c);
      return listTeacherLeaves(tx, c);
    }, { isolationLevel: "RepeatableRead" });
  }
  async write(
    c: TeacherAttendanceContext,
    op: Exclude<Operation, "read">,
    b: unknown,
    id?: string,
  ) {
    if (c.manager !== ["review", "rules", "exception", "enroll", "leaveReview"].includes(op))
      reject("FORBIDDEN_SCOPE", 403);
    return this.transaction(async (tx) => {
      await authorized(tx, c);
      const now = this.now(),
        today = businessDate(now);
      if (op === "leave") {
        await applyTeacherLeave(tx, c, b);
      } else if (op === "leaveReview") {
        await reviewTeacherLeave(tx, c, id, b);
      } else if (op === "rules") {
        await this.saveRule(tx, c, b, today);
      } else if (op === "exception" && record(b, ["action", "campus_id", "teacher_id", "month", "changes"]) && b.action === "SAVE_SCHEDULE") {
        await this.saveSchedule(tx, c, b, today);
      } else if (op === "enroll" || op === "exception") {
        await this.schedule(tx, c, op, b, today, now);
      } else if (op === "review") {
        if (
          !validUuid(id) ||
          !record(b, ["decision", "reason"]) ||
          !["APPROVED", "RETURNED"].includes(String(b.decision)) ||
          !validText(b.reason, 300)
        )
          reject("INVALID_INPUT");
        const updated =
          await tx.$executeRaw`UPDATE teacher_attendance_corrections SET status=${String(b.decision)},review_reason=${b.reason.trim()},reviewer_id=${c.actor}::uuid,reviewed_at=${now}
          WHERE tenant_id=${c.tenant}::uuid AND campus_id=${c.campus}::uuid AND id=${id}::uuid AND teacher_id<>${c.actor}::uuid AND status='PENDING'`;
        if (updated !== 1) reject("CONFLICT", 409);
      } else {
        await this.record(tx, c, op, b, now, today);
      }
      return { saved: true as const };
    });
  }
  private async campusRules(tx: Tx, c: TeacherAttendanceContext) {
    return effectiveRules(await tx.$queryRaw<Rule[]>`SELECT id,campus_id,payload FROM teacher_attendance_rules
      WHERE tenant_id=${c.tenant}::uuid AND campus_id=${c.campus}::uuid
      ORDER BY effective_date DESC,created_at DESC,id DESC`);
  }

  private async saveRule(tx: Tx, c: TeacherAttendanceContext, value: unknown, today: string) {
    const current = await this.campusRules(tx, c);
    let next: AttendanceRuleInput & { removed?: true };
    if (
      (record(value, ["action", "rule_id"]) && (value.action === "DELETE" || value.action === "DISABLE")) ||
      (record(value, ["action", "rule_id", "rule"]) && value.action === "EDIT")
    ) {
      if (!validUuid(value.rule_id)) reject("INVALID_INPUT");
      const prior = current.find(row => row.id === value.rule_id);
      if (!prior) reject("CONFLICT", 409);
      const date = prior.payload.effective_date;
      const scheduled = date > today;
      if (!scheduled && (value.action === "DELETE" || current.find(row => row.payload.effective_date <= today)?.id !== prior.id))
        reject("CONFLICT", 409);
      if (value.action === "EDIT") {
        next = ruleInput(value.rule);
        if (scheduled ? next.effective_date !== date : next.effective_date <= today)
          reject("INVALID_INPUT");
      } else {
        next = {
          ...prior.payload,
          effective_date: scheduled ? date : dateShift(today, 1),
          enabled: false,
          ...(value.action === "DELETE" ? { removed: true } : {}),
        };
      }
      if (!scheduled && current.some(row => row.payload.effective_date === next.effective_date))
        reject("CONFLICT", 409);
    } else next = ruleInput(value);

    const date = next.effective_date;
    if (date <= today) reject("INVALID_INPUT");
    const fallback = current.find(row => row.payload.effective_date < date)?.payload;
    const upcoming = current.filter(row => row.payload.effective_date > date).at(-1)?.payload.effective_date;
    const applicable = next.removed ? fallback : next;
    if (applicable && applicable.enabled !== false) {
      const exceptions = await tx.$queryRaw<{ slots: AttendanceExceptionInput["slots"] }[]>`SELECT DISTINCT ON (day,teacher_id) slots
        FROM teacher_attendance_exceptions WHERE tenant_id=${c.tenant}::uuid AND campus_id=${c.campus}::uuid
        AND day>=${date}::date AND day<coalesce(${upcoming ?? null}::date,'infinity'::date)
        ORDER BY day,teacher_id,created_at DESC,id DESC`;
      for (const exception of exceptions) validateOverride(applicable, exception.slots);
    }
    await tx.$executeRaw`INSERT INTO teacher_attendance_rules(tenant_id,campus_id,effective_date,payload,actor_id)
      VALUES(${c.tenant}::uuid,${c.campus}::uuid,${date}::date,${JSON.stringify(next)}::jsonb,${c.actor}::uuid)`;
  }

  private async checkStaff(tx: Tx, c: TeacherAttendanceContext, teacherId: string) {
    const member = await tx.membership.findFirst({
      where: {
        tenantId: c.tenant,
        userId: teacherId,
        status: "ACTIVE",
        role: "STAFF",
        user: { status: "ACTIVE" },
        campuses: { some: { campusId: c.campus } },
      },
      select: { id: true },
    });
    if (!member) reject("FORBIDDEN_SCOPE", 403);
  }

  private async saveSchedule(tx: Tx, c: TeacherAttendanceContext, value: Record<string, unknown>, today: string) {
    if (value.campus_id !== c.campus) reject("CONFLICT", 409);
    if (!validUuid(value.teacher_id) || typeof value.month !== "string" ||
      !/^20\d\d-(?:0[1-9]|1[0-2])$/u.test(value.month) ||
      !Array.isArray(value.changes) || value.changes.length < 1 || value.changes.length > 31)
      reject("INVALID_INPUT");

    const dates = new Set<string>();
    const changes: TeacherCalendarDayChange[] = [];
    for (const input of value.changes) {
      if (!record(input, ["date", "mode", "revision"]) || !validDate(input.date) ||
        !input.date.startsWith(value.month + "-") || input.date <= today || dates.has(input.date) ||
        (input.mode !== "WORK" && input.mode !== "REST" && input.mode !== "DEFAULT") ||
        (input.revision !== null && !validUuid(input.revision))) reject("INVALID_INPUT");
      dates.add(input.date);
      changes.push({ date: input.date, mode: input.mode, revision: input.revision });
    }

    await this.checkStaff(tx, c, value.teacher_id);
    const [enrolled] = await tx.$queryRaw<{ from: string }[]>`SELECT coalesce(e.start_date,a.teacher_attendance_default_from)::text AS "from"
      FROM campuses a LEFT JOIN teacher_attendance_enrollments e ON e.tenant_id=a.tenant_id AND e.teacher_id=${value.teacher_id}::uuid
      WHERE a.tenant_id=${c.tenant}::uuid AND a.id=${c.campus}::uuid`;
    const rules = await this.campusRules(tx, c);
    const existing = await tx.$queryRaw<{ date: string; id: string }[]>`SELECT DISTINCT ON (day) day::text AS date,id
      FROM teacher_attendance_exceptions WHERE tenant_id=${c.tenant}::uuid AND campus_id=${c.campus}::uuid
      AND teacher_id=${value.teacher_id}::uuid AND day::text IN (${Prisma.join(changes.map(change => change.date))})
      ORDER BY day,created_at DESC,id DESC`;
    const revisionByDate = new Map(existing.map(row => [row.date, row.id]));
    for (const change of changes) {
      if ((revisionByDate.get(change.date) ?? null) !== change.revision) reject("CONFLICT", 409);
      const rule = rules.find(row => row.payload.effective_date <= change.date);
      if (!rule || rule.payload.enabled === false || !enrolled || enrolled.from > change.date)
        reject("NOT_SCHEDULED", 409);
      const reason = change.mode === "WORK" ? "老师排班 · 工作日" : change.mode === "REST"
        ? "老师排班 · 休息日" : "老师排班 · 恢复默认";
      await tx.$executeRaw`INSERT INTO teacher_attendance_exceptions
        (tenant_id,campus_id,teacher_id,day,slots,reason,actor_id,schedule_override)
        VALUES(${c.tenant}::uuid,${c.campus}::uuid,${value.teacher_id}::uuid,${change.date}::date,
          '[]'::jsonb,${reason},${c.actor}::uuid,${change.mode})`;
    }
  }

  private async schedule(
    tx: Tx,
    c: TeacherAttendanceContext,
    op: "enroll" | "exception",
    b: unknown,
    today: string,
    now: Date,
  ) {
    if (op === "enroll") {
      if (
        !record(b, ["teacher_id", "start_date"]) ||
        !validUuid(b.teacher_id) ||
        !validDate(b.start_date) ||
        b.start_date <= today
      )
        reject("INVALID_INPUT");
    } else if (
      !record(b, ["date", "teacher_id", "slots", "reason"]) ||
      !validDate(b.date) ||
      b.date < today ||
      (b.teacher_id !== null && !validUuid(b.teacher_id)) ||
      !Array.isArray(b.slots) ||
      !b.slots.every(validSlot) ||
      b.slots.length !== new Set(b.slots).size ||
      !validText(b.reason, 300)
    )
      reject("INVALID_INPUT");
    if (b.teacher_id !== null) await this.checkStaff(tx, c, String(b.teacher_id));
    if (op === "enroll") {
      const n =
        await tx.$executeRaw`INSERT INTO teacher_attendance_enrollments(tenant_id,campus_id,teacher_id,start_date,actor_id)
        VALUES(${c.tenant}::uuid,${c.campus}::uuid,${b.teacher_id}::uuid,${b.start_date}::date,${c.actor}::uuid)
        ON CONFLICT(tenant_id,teacher_id) DO UPDATE SET start_date=excluded.start_date,campus_id=excluded.campus_id,actor_id=excluded.actor_id
        WHERE teacher_attendance_enrollments.start_date>${today}::date`;
      if (!n) reject("CONFLICT", 409);
    } else {
      const input = b as unknown as AttendanceExceptionInput;
      const rule = (await this.campusRules(tx, c)).find(row => row.payload.effective_date <= input.date);
      if (!rule || rule.payload.enabled === false) reject("NOT_SCHEDULED", 409);
      validateOverride(rule.payload, input.slots);
      if (input.date === today) {
        // Only adjust unopened slots; a mid-day leave can still exempt the afternoon.
        const overrides = await tx.$queryRaw<
            Pick<Exception, "teacher_id" | "slots" | "schedule_override">[]
          >`SELECT teacher_id,slots,schedule_override FROM teacher_attendance_exceptions
          WHERE tenant_id=${c.tenant}::uuid AND campus_id=${c.campus}::uuid AND day=${today}::date
          AND (teacher_id IS NULL OR teacher_id=${input.teacher_id}::uuid) ORDER BY created_at DESC,id DESC`;
        const before = scheduledSlots(overrides, input.teacher_id, rule.payload, today);
        if (
          rule.payload.slots.some(
            (s) =>
              s.open <= businessTime(now) &&
              before.includes(s.slot) !== input.slots.includes(s.slot),
          )
        )
          reject("WINDOW_CLOSED", 409);
      }
      await tx.$executeRaw`INSERT INTO teacher_attendance_exceptions(tenant_id,campus_id,teacher_id,day,slots,reason,actor_id)
        VALUES(${c.tenant}::uuid,${c.campus}::uuid,${input.teacher_id}::uuid,${input.date}::date,${JSON.stringify(input.slots)}::jsonb,${input.reason.trim()},${c.actor}::uuid)`;
    }
  }
  private async record(
    tx: Tx,
    c: TeacherAttendanceContext,
    op: "punch" | "correct",
    b: unknown,
    now: Date,
    today: string,
  ) {
    if (op === "punch") {
      if (
        !record(b, ["date", "slot", "latitude", "longitude", "accuracy", "located_at", "source"]) ||
        typeof b.located_at !== "string" ||
        !["WEB", "MINI"].includes(String(b.source)) ||
        typeof b.latitude !== "number" ||
        typeof b.longitude !== "number" ||
        typeof b.accuracy !== "number"
      )
        reject("INVALID_INPUT");
    } else if (
      !record(b, ["date", "slot", "actual_time", "reason"]) ||
      !validTime(b.actual_time) ||
      !validText(b.reason, 300)
    )
      reject("INVALID_INPUT");
    if (!validDate(b.date) || !validSlot(b.slot)) reject("INVALID_INPUT");
    const date = b.date,
      slot = b.slot;
    if (op === "punch" && date !== today) reject("WINDOW_CLOSED", 409);
    if (op === "correct" && (date < dateShift(today, -7) || date > today)) reject("TOO_OLD", 409);
    const data = await snapshot(tx, c, date.slice(0, 7), [c.campus]),
      plan = project(data, date.slice(0, 7), now).bySlot.get(slotKey(c.actor, date, slot));
    if (!plan || plan.row.status === "EXEMPT") reject("NOT_SCHEDULED", 409);
    if (op === "punch") {
      if (plan.row.campus_id !== c.campus) reject("FORBIDDEN_SCOPE", 403);
      if (plan.row.source) return; // A retry reads the first committed receipt, even after the window closed.
      if (plan.row.status === "REVIEW") reject("REVIEW_REQUIRED", 409);
      if (!intervalContains({ ...plan.definition, enabled: true }, businessTime(now)))
        reject("WINDOW_CLOSED", 409);
      const position = b as unknown as TeacherPunchInput;
      const distance = checkLocation(position, plan.rule.payload, now);
      await saveFact(tx, c, plan, date);
      await tx.$executeRaw`UPDATE teacher_attendance_facts SET original_at=${now},source=${position.source},accuracy_m=${position.accuracy},distance_m=${distance}
        WHERE tenant_id=${c.tenant}::uuid AND teacher_id=${c.actor}::uuid AND campus_id=${c.campus}::uuid AND day=${date}::date AND slot=${slot} AND original_at IS NULL`;
    } else {
      if (
        data.corrections.some((x) => x.date === date && x.slot === slot && x.status === "PENDING")
      )
        reject("ALREADY_PENDING", 409);
      if (!plan.row.can_correct || (date === today && String(b.actual_time) > businessTime(now)))
        reject("WINDOW_CLOSED", 409);
      await saveFact(tx, c, plan, date);
      await tx.$executeRaw`INSERT INTO teacher_attendance_corrections(tenant_id,campus_id,teacher_id,day,slot,actual_time,reason)
        VALUES(${c.tenant}::uuid,${plan.row.campus_id}::uuid,${c.actor}::uuid,${date}::date,${slot},${b.actual_time},${String(b.reason).trim()})`;
    }
  }
}
