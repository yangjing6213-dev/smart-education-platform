import {
  ATTENDANCE_SLOTS,
  type AttendanceCorrection,
  type AttendanceDay,
  type AttendanceExceptionView,
  type AttendanceRuleInput,
  type AttendanceSlotDefinition,
  type AttendanceSlotRecord,
} from "@student-care/contracts";
import { businessDate, businessTime, dateShift, statusAt } from "./rules.js";

export interface Assignment {
  teacher_id: string;
  name: string;
  campus_id: string;
  campus_name: string;
  from_at: Date;
  until_at: Date | null;
  start_date: string | null;
  user_status: string;
}
export interface Rule {
  id: string;
  campus_id: string;
  payload: AttendanceRuleInput & { removed?: true };
}
export interface Exception extends AttendanceExceptionView {
  campus_id: string;
}
export interface Fact {
  teacher_id: string;
  campus_id: string;
  date: string;
  campus_name: string;
  teacher_name: string;
  rule_id: string;
  definition: AttendanceSlotDefinition & { requires_review?: boolean };
  original_at: Date | null;
  source: "WEB" | "MINI" | null;
}
export interface StatusEvent {
  teacher_id: string;
  action: string;
  at: Date;
}
export interface Snapshot {
  assignments: Assignment[];
  rules: Rule[];
  exceptions: Exception[];
  facts: Fact[];
  corrections: AttendanceCorrection[];
  leaves?: { teacher_id: string; campus_id: string; start_at: string; end_at: string }[];
  events: StatusEvent[];
}
export interface Planned {
  row: AttendanceSlotRecord;
  rule: Rule;
  definition: AttendanceSlotDefinition;
}
export interface Projection {
  days: AttendanceDay[];
  bySlot: Map<string, Planned>;
}
interface SlotOwner {
  rule: Rule;
  def: AttendanceSlotDefinition;
  campusName: string;
  review: boolean;
  exempt: boolean;
  endedAt: number | null;
}
export function slotKey(teacher: string, date: string, slot: string) {
  return teacher + "/" + date + "/" + slot;
}
function group<T>(rows: T[], key: (v: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    const values = groups.get(k) ?? [];
    values.push(row);
    groups.set(k, values);
  }
  return groups;
}
function isEnabledAt(member: Assignment, events: StatusEvent[], instant: number) {
  const last = events.find((e) => e.at.getTime() <= instant);
  if (last) return last.action === "RESTORED";
  if (events.length) return events[events.length - 1]!.action === "SUSPENDED";
  return member.user_status === "ACTIVE";
}
export function effectiveRules(rows: Rule[]): Rule[] {
  // Input is newest-first within each campus and effective date.
  const dates = new Set<string>();
  return rows.filter(({ campus_id, payload }) => {
    const key = campus_id + "/" + payload.effective_date;
    if (dates.has(key)) return false;
    dates.add(key);
    return payload.removed !== true;
  });
}

export function scheduledSlots(
  rows: Pick<Exception, "teacher_id" | "slots" | "schedule_override">[],
  teacher: string | null,
  rule: AttendanceRuleInput,
  date: string,
) {
  const personal = teacher === null ? undefined : rows.find(row => row.teacher_id === teacher);
  const campus = rows.find(row => row.teacher_id === null);
  const active = rule.slots.filter(slot => slot.enabled);
  if (personal?.schedule_override === "WORK") return active.map(slot => slot.slot);
  if (personal?.schedule_override === "REST") return [];
  if (personal && personal.schedule_override !== "DEFAULT") return personal.slots;
  if (campus) return campus.slots;
  const weekday = new Date(date + "T00:00:00Z").getUTCDay() || 7;
  return rule.weekdays.includes(weekday) ? active.map(slot => slot.slot) : [];
}

export function project(s: Snapshot, month: string, now: Date): Projection {
  const today = businessDate(now),
    current = businessTime(now),
    cutoff = dateShift(today, -7);
  const groupRules = group(effectiveRules(s.rules), (x) => x.campus_id),
    groups = group(s.assignments, (x) => x.teacher_id),
    events = group(s.events, (x) => x.teacher_id),
    exceptions = group(s.exceptions, (x) => x.campus_id + "/" + x.date),
    leaves = group(s.leaves ?? [], (x) => x.teacher_id + "/" + x.campus_id),
    corrections = group(s.corrections, (x) => slotKey(x.teacher_id, x.date, x.slot));
  const facts = new Map(s.facts.map((f) => [slotKey(f.teacher_id, f.date, f.definition.slot), f]));
  const bySlot = new Map<string, Planned>(),
    days: AttendanceDay[] = [];
  const rulesById = new Map(s.rules.map((r) => [r.id, r]));
  for (const f of s.facts) if (!groups.has(f.teacher_id)) groups.set(f.teacher_id, []);
  const daysInMonth = new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0),
  ).getUTCDate();
  for (const [teacher, members] of groups) {
    const changes = events.get(teacher) ?? [];
    for (let n = 1; n <= daysInMonth; n++) {
      const date = month + "-" + String(n).padStart(2, "0"),
        weekday = new Date(date + "T00:00:00Z").getUTCDay() || 7;
      const day: AttendanceDay = {
        teacher_id: teacher,
        teacher_name: members[0]?.name ?? "老师",
        date,
        slots: [],
      };
      for (const slot of ATTENDANCE_SLOTS) {
        const key = slotKey(teacher, date, slot),
          fact = facts.get(key);
        let selected: SlotOwner | undefined;
        if (fact) {
          const rule = rulesById.get(fact.rule_id);
          if (rule) {
            selected = {
              rule,
              def: fact.definition,
              campusName: fact.campus_name,
              review: fact.definition.requires_review === true,
              exempt: false,
              endedAt: null,
            };
            day.teacher_name = fact.teacher_name;
          }
        } else {
          let incoming: SlotOwner | undefined;
          for (const m of members) {
            if (!m.start_date || m.start_date > date) continue;
            const rule = groupRules.get(m.campus_id)?.find((r) => r.payload.effective_date <= date);
            if (!rule || rule.payload.enabled === false) continue;
            const def = rule.payload.slots.find((x) => x.slot === slot);
            if (!def) continue;
            const start = Date.parse(date + "T" + def.open + ":00+08:00"),
              end = Date.parse(date + "T" + def.close + ":59.999+08:00");
            const joined = m.from_at.getTime();
            if (
              joined > end ||
              (m.until_at && m.until_at.getTime() <= start) ||
              !isEnabledAt(m, changes, Math.max(start, joined))
            )
              continue;
            const overrides = exceptions.get(m.campus_id + "/" + date) ?? [];
            const normallyDue = def.enabled && rule.payload.weekdays.includes(weekday),
              due = scheduledSlots(overrides, teacher, rule.payload, date).includes(slot);
            if (!normallyDue && !due) continue;
            if (joined > start) {
              // A new hire does not inherit an open window. A transfer may need manual reconciliation.
              if (
                !incoming &&
                due &&
                members.some(
                  (previous) =>
                    previous.campus_id !== m.campus_id &&
                    previous.from_at < m.from_at &&
                    previous.until_at &&
                    previous.until_at.getTime() >= start &&
                    previous.until_at.getTime() <= end,
                )
              ) {
                incoming = {
                  rule,
                  def,
                  campusName: m.campus_name,
                  review: true,
                  exempt: false,
                  endedAt: m.until_at?.getTime() ?? null,
                };
              }
              continue;
            }
            const review =
              Boolean(m.until_at && m.until_at.getTime() <= end) ||
              changes.some(
                (e) => e.at.getTime() > start && e.at.getTime() <= end && e.action === "SUSPENDED",
              );
            if (selected) {
              if (selected.endedAt === null || selected.endedAt > m.from_at.getTime())
                selected.review = true;
              continue;
            }
            selected = {
              rule,
              def,
              campusName: m.campus_name,
              review,
              exempt: !due,
              endedAt: m.until_at?.getTime() ?? null,
            };
          }
          selected ??= incoming;
        }
        if (!selected) continue;
        const { rule, def, review, campusName } = selected;
        const history = corrections.get(key) ?? [],
          approved = history.find((x) => x.status === "APPROVED");
        const actual =
          approved?.actual_time ?? (fact?.original_at ? businessTime(fact.original_at) : null);
        // Apply only to an unpunched target at the approved campus. Preserve original
        // punches, approved corrections and unresolved campus ownership reviews.
        const target = date + "T" + def.target;
        const exempt = selected.exempt || (!actual && !review &&
          leaves.get(teacher + "/" + rule.campus_id)?.some(
            period => period.start_at <= target && target <= period.end_at));
        const elapsed = date < today || (date === today && current > def.close);
        const started = date < today || (date === today && current >= def.open);
        const status = actual
          ? statusAt(def, actual)
          : exempt
            ? "EXEMPT"
            : review
              ? "REVIEW"
              : elapsed
                ? "MISSING"
                : "PENDING";
        const row: AttendanceSlotRecord = {
          slot,
          campus_id: rule.campus_id,
          campus_name: campusName,
          target: def.target,
          open: def.open,
          close: def.close,
          status,
          actual_time: actual,
          onsite_time: fact?.original_at ? businessTime(fact.original_at) : null,
          onsite_source: fact?.source ?? null,
          source: approved ? "MANUAL" : (fact?.source ?? null),
          can_correct:
            !exempt && started && date >= cutoff && !history.some((x) => x.status === "PENDING"),
        };
        bySlot.set(key, { row, rule, definition: def });
        day.slots.push(row);
      }
      if (day.slots.length) days.push(day);
    }
  }
  return { days, bySlot };
}
