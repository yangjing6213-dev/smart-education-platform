export const CAMPUS_NAMES = ["四小校区", "滨海校区", "八小校区", "五小校区", "后港校区"] as const;
export const CARE_TYPES = { BOARDING: "住宿", LUNCH: "午托", LUNCH_DINNER: "午晚托" } as const;
export const GENDERS = { MALE: "男", FEMALE: "女", UNDISCLOSED: "未填写" } as const;
export const WORK_STATUSES = { NORMAL: "正常", ON_LEAVE: "休假", INACTIVE: "离岗" } as const;
export interface DirectoryContact {
  name: string;
  phone: string;
}
export interface FamilyContact extends DirectoryContact {
  relation: string;
}
export interface DirectoryStudentInput {
  name: string;
  age: number | null;
  gender: keyof typeof GENDERS;
  school: string;
  grade: string;
  class_ref: string;
  care_type: keyof typeof CARE_TYPES;
  contacts: FamilyContact[];
  emergency_contact: DirectoryContact;
  record_status: "ACTIVE" | "ARCHIVED";
  version: number;
}
export interface DirectoryStaffInput {
  education: string;
  phone: string;
  emergency_contact: DirectoryContact;
  work_status: keyof typeof WORK_STATUSES;
  classes: string[];
  version: number;
}
export interface GuardianReview {
  campus_id: string;
  student_id: string;
  student_name: string;
  class_ref: string;
  student_version: number;
  username: string;
  display_name: string;
  phone: string;
  relation: string;
}
export function guardianReview(
  student: Pick<DirectoryStudent, "id" | "name" | "class_ref" | "version">,
  campus: string, username: string, displayName: string, phone: string, relation: string,
): GuardianReview {
  return {
    campus_id: campus, student_id: student.id, student_name: student.name,
    class_ref: student.class_ref, student_version: student.version,
    username: username.trim(), display_name: displayName.trim(), phone: phone.trim(), relation: relation.trim(),
  };
}
export interface GuardianLink {
  review: GuardianReview;
  student_id: string;
  relation: string;
  phone: string;
  confirmed: true;
}
export interface BoundGuardian extends FamilyContact {
  contact_order?: number;
  actor_id: string;
  account_status: "ACTIVE" | "SUSPENDED" | "REVOKED";
}
export interface DirectoryStudent extends DirectoryStudentInput {
  id: string;
  attendance_status: "NORMAL" | "LEAVE";
  bound_guardians: BoundGuardian[];
}
export interface DirectoryStaff extends DirectoryStaffInput {
  actor_id: string;
  name: string;
  classes: string[];
  account_status: string;
}
export interface CampusChoice {
  id: string;
  tenant_id: string;
  name: string;
}
export interface CampusCatalog {
  campuses: CampusChoice[];
  selected_id: string;
}
export interface DirectoryPayload {
  campus: CampusChoice;
  classes: {
    name: string;
    display_name?: string;
    status: "ACTIVE" | "ARCHIVED";
    version: number;
  }[];
  transfer_classes?: { name: string; display_name?: string }[];
  students: DirectoryStudent[];
  staff: DirectoryStaff[];
  guardian_contact?: { phone: string; version: number; emergency_contact?: DirectoryContact };
}
export const directoryObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
export const directoryUuid = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(v);
const text = (v: unknown, max: number, empty = false): v is string =>
  typeof v === "string" &&
  v === v.trim() &&
  (empty || v.length > 0) &&
  v.length <= max &&
  ![...v].some((c) => c.charCodeAt(0) < 32 || c === "<" || c === ">");
export const directoryPhone = (v: unknown): v is string =>
  typeof v === "string" && v === v.trim() && (v === "" || /^[+0-9][0-9 ()-]{4,29}$/u.test(v));
const version = (v: unknown): v is number =>
  Number.isSafeInteger(v) && Number(v) >= 0 && Number(v) < 2147483647;
function exact(v: unknown, keys: string[]): v is Record<string, unknown> {
  return (
    directoryObject(v) &&
    Object.keys(v).every((k) => keys.includes(k)) &&
    keys.every((k) => Object.prototype.hasOwnProperty.call(v, k))
  );
}
export function isDirectoryContact(v: unknown): v is DirectoryContact {
  return (
    exact(v, ["name", "phone"]) &&
    text(v.name, 80, true) &&
    directoryPhone(v.phone) &&
    Boolean(v.name) === Boolean(v.phone)
  );
}
function family(v: unknown): v is FamilyContact {
  return (
    exact(v, ["name", "phone", "relation"]) &&
    text(v.relation, 40) &&
    text(v.name, 80) &&
    directoryPhone(v.phone) &&
    Boolean(v.phone)
  );
}
function keys<T extends object>(obj: T, v: unknown): v is keyof T {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(obj, v);
}
export function parseDirectoryStudentInput(v: unknown): DirectoryStudentInput | undefined {
  if (
    !exact(v, [
      "name",
      "age",
      "gender",
      "school",
      "grade",
      "class_ref",
      "care_type",
      "contacts",
      "emergency_contact",
      "record_status",
      "version",
    ]) ||
    !text(v.name, 80) ||
    (v.age !== null && (!Number.isInteger(v.age) || Number(v.age) < 0 || Number(v.age) > 120)) ||
    !keys(GENDERS, v.gender) ||
    !text(v.school, 120, true) ||
    !text(v.grade, 40, true) ||
    !text(v.class_ref, 80) ||
    !keys(CARE_TYPES, v.care_type) ||
    !Array.isArray(v.contacts) ||
    v.contacts.length > 6 ||
    !v.contacts.every(family) ||
    !isDirectoryContact(v.emergency_contact) ||
    !["ACTIVE", "ARCHIVED"].includes(String(v.record_status)) ||
    !version(v.version)
  )
    return;
  return {
    name: v.name,
    age: v.age === null ? null : Number(v.age),
    gender: v.gender,
    school: v.school,
    grade: v.grade,
    class_ref: v.class_ref,
    care_type: v.care_type,
    contacts: v.contacts,
    emergency_contact: v.emergency_contact,
    record_status: v.record_status as "ACTIVE" | "ARCHIVED",
    version: v.version,
  };
}
export function parseDirectoryStaffInput(v: unknown): DirectoryStaffInput | undefined {
  if (
    !exact(v, ["education", "phone", "emergency_contact", "work_status", "classes", "version"]) ||
    !text(v.education, 80, true) ||
    !directoryPhone(v.phone) ||
    !isDirectoryContact(v.emergency_contact) ||
    !keys(WORK_STATUSES, v.work_status) ||
    !Array.isArray(v.classes) ||
    v.classes.length > 30 ||
    !v.classes.every((c) => text(c, 80)) ||
    new Set(v.classes).size !== v.classes.length ||
    !version(v.version)
  )
    return;
  return {
    education: v.education,
    phone: v.phone,
    emergency_contact: v.emergency_contact,
    work_status: v.work_status,
    classes: v.classes,
    version: v.version,
  };
}
export function parseGuardianLink(v: unknown, account?: object): GuardianLink | undefined {
  if (
    !exact(v, ["student_id", "relation", "phone", "confirmed", "review"]) ||
    !directoryUuid(v.student_id) || !text(v.relation, 40) ||
    !directoryPhone(v.phone) || !v.phone || v.confirmed !== true
  ) return;
  const r = v.review;
  if (
    !exact(r, ["campus_id", "student_id", "student_name", "class_ref", "student_version",
      "username", "display_name", "phone", "relation"]) ||
    r.student_id !== v.student_id || r.phone !== v.phone || r.relation !== v.relation ||
    !directoryUuid(r.campus_id) || !text(r.student_name, 80) || !text(r.class_ref, 80) ||
    !version(r.student_version) || !text(r.username, 128) || !text(r.display_name, 80) ||
    (account !== undefined && (!directoryObject(account) || r.campus_id !== account.campus_id ||
      r.username !== account.username || r.display_name !== account.display_name))
  ) return;
  return {
    student_id: v.student_id, relation: v.relation, phone: v.phone, confirmed: true,
    review: { campus_id: r.campus_id, student_id: v.student_id, student_name: r.student_name,
      class_ref: r.class_ref, student_version: r.student_version, username: r.username,
      display_name: r.display_name, relation: v.relation, phone: v.phone },
  };
}
export function parseCampusCatalog(v: unknown): CampusCatalog | undefined {
  if (
    !directoryObject(v) ||
    !Array.isArray(v.campuses) ||
    v.campuses.length > 100 ||
    !directoryUuid(v.selected_id)
  )
    return;
  const campuses: CampusChoice[] = [];
  for (const c of v.campuses) {
    if (
      !directoryObject(c) ||
      !directoryUuid(c.id) ||
      !directoryUuid(c.tenant_id) ||
      !text(c.name, 120)
    )
      return;
    campuses.push({ id: c.id, tenant_id: c.tenant_id, name: c.name });
  }
  if (
    !campuses.some((c) => c.id === v.selected_id) ||
    new Set(campuses.map((c) => c.id)).size !== campuses.length
  )
    return;
  return { campuses, selected_id: v.selected_id };
}
export function parseDirectoryPayload(v: unknown): DirectoryPayload | undefined {
  if (
    !directoryObject(v) ||
    !directoryObject(v.campus) ||
    !Array.isArray(v.classes) ||
    !Array.isArray(v.students) ||
    !Array.isArray(v.staff)
  )
    return;
  const catalog = parseCampusCatalog({ campuses: [v.campus], selected_id: v.campus.id });
  if (!catalog) return;
  const classes: DirectoryPayload["classes"] = [],
    students: DirectoryStudent[] = [],
    staff: DirectoryStaff[] = [];
  for (const c of v.classes) {
    if (
      !directoryObject(c) ||
      !text(c.name, 80) ||
      !["ACTIVE", "ARCHIVED"].includes(String(c.status)) ||
      !version(c.version)
    )
      return;
    if (c.display_name !== undefined && !text(c.display_name, 80)) return;
    classes.push({
      name: c.name,
      ...(c.display_name ? { display_name: c.display_name as string } : {}),
      status: c.status as "ACTIVE" | "ARCHIVED",
      version: c.version,
    });
  }
  for (const s of v.students) {
    if (!directoryObject(s)) return;
    const base = parseDirectoryStudentInput({
      name: s.name,
      age: s.age,
      gender: s.gender,
      school: s.school,
      grade: s.grade,
      class_ref: s.class_ref,
      care_type: s.care_type,
      contacts: s.contacts,
      emergency_contact: s.emergency_contact,
      record_status: s.record_status,
      version: s.version,
    });
    if (
      !base ||
      !directoryUuid(s.id) ||
      !["NORMAL", "LEAVE"].includes(String(s.attendance_status)) ||
      !Array.isArray(s.bound_guardians)
    )
      return;
    const guardians: BoundGuardian[] = [];
    for (const g of s.bound_guardians) {
      if (
        !directoryObject(g) ||
        !directoryUuid(g.actor_id) ||
        (g.contact_order !== undefined && (typeof g.contact_order !== "number" || !Number.isSafeInteger(g.contact_order) || g.contact_order < 1)) ||
        !text(g.name, 80) ||
        !directoryPhone(g.phone) ||
        !text(g.relation, 40, true) ||
        !["ACTIVE", "SUSPENDED", "REVOKED"].includes(String(g.account_status))
      )
        return;
      guardians.push({
        actor_id: g.actor_id,
        ...(typeof g.contact_order === "number" ? { contact_order: g.contact_order } : {}),
        name: g.name,
        phone: g.phone,
        relation: g.relation,
        account_status: g.account_status as BoundGuardian["account_status"],
      });
    }
    students.push({
      ...base,
      id: s.id,
      attendance_status: s.attendance_status as "NORMAL" | "LEAVE",
      bound_guardians: guardians,
    });
  }
  for (const s of v.staff) {
    if (!directoryObject(s)) return;
    const base = parseDirectoryStaffInput({
      education: s.education,
      phone: s.phone,
      emergency_contact: s.emergency_contact,
      work_status: s.work_status,
      classes: s.classes,
      version: s.version,
    });
    if (
      !base ||
      !directoryUuid(s.actor_id) ||
      !text(s.name, 80) ||
      !Array.isArray(s.classes) ||
      !s.classes.every((c) => text(c, 80)) ||
      typeof s.account_status !== "string"
    )
      return;
    staff.push({
      ...base,
      actor_id: s.actor_id,
      name: s.name,
      classes: s.classes,
      account_status: s.account_status,
    });
  }
  let guardian_contact: DirectoryPayload["guardian_contact"];
  if (v.guardian_contact !== undefined) {
    if (
      !directoryObject(v.guardian_contact) ||
      !directoryPhone(v.guardian_contact.phone) ||
      (v.guardian_contact.emergency_contact !== undefined && !isDirectoryContact(v.guardian_contact.emergency_contact)) ||
      !version(v.guardian_contact.version)
    )
      return;
    guardian_contact = {
      phone: v.guardian_contact.phone, version: v.guardian_contact.version,
      ...(v.guardian_contact.emergency_contact ? { emergency_contact: v.guardian_contact.emergency_contact } : {}),
    };
  }
  if (
    v.transfer_classes !== undefined &&
    (!Array.isArray(v.transfer_classes) ||
      !v.transfer_classes.every(
        (c) =>
          directoryObject(c) &&
          text(c.name, 80) &&
          (c.display_name === undefined || text(c.display_name, 80)),
      ))
  )
    return;
  return {
    campus: catalog.campuses[0]!,
    ...(v.transfer_classes
      ? {
          transfer_classes: v.transfer_classes as NonNullable<DirectoryPayload["transfer_classes"]>,
        }
      : {}),
    classes,
    students,
    staff,
    ...(guardian_contact ? { guardian_contact } : {}),
  };
}

export interface DirectoryClassTeacher { actor_id: string; name: string }
export interface DirectoryClassRow {
  ref: string;
  name: string;
  version: number;
  status: "ACTIVE" | "ARCHIVED";
  teachers: DirectoryClassTeacher[];
  assignment_revision?: string;
  students: number;
  normal: number;
  on_leave: number;
  withdrawn: number;
}
export interface DirectoryClassList {
  campus: CampusChoice;
  classes: DirectoryClassRow[];
  teacher_choices?: DirectoryClassTeacher[];
}
export function directoryClassLabel(data: Pick<DirectoryPayload, "classes">, ref: string): string {
  return data.classes.find((c) => c.name === ref)?.display_name ?? ref;
}
export function parseDirectoryClassList(v: unknown): DirectoryClassList | undefined {
  if (!directoryObject(v) || !directoryObject(v.campus) || !Array.isArray(v.classes)) return;
  const campus = parseCampusCatalog({ campuses: [v.campus], selected_id: v.campus.id })
    ?.campuses[0];
  if (!campus) return;
  const rows: DirectoryClassRow[] = [];
  for (const c of v.classes) {
    if (
      !directoryObject(c) ||
      !text(c.ref, 80) ||
      !text(c.name, 80) ||
      !version(c.version) ||
      c.version === 0 ||
      !["ACTIVE", "ARCHIVED"].includes(String(c.status)) ||
      (c.assignment_revision !== undefined && (typeof c.assignment_revision !== "string" || !/^[a-f0-9]{64}$/.test(c.assignment_revision))) ||
      !Array.isArray(c.teachers) ||
      !c.teachers.every(
        (t) => directoryObject(t) && directoryUuid(t.actor_id) && text(t.name, 80),
      ) ||
      ![c.students, c.normal, c.on_leave, c.withdrawn].every(
        (n) => Number.isSafeInteger(n) && Number(n) >= 0,
      ) ||
      Number(c.normal) + Number(c.on_leave) !== c.students ||
      rows.some((r) => r.ref === c.ref)
    )
      return;
    rows.push(c as unknown as DirectoryClassRow);
  }
  const choices = v.teacher_choices;
  if (choices !== undefined && (!Array.isArray(choices) || !choices.every(
    (item) => directoryObject(item) && directoryUuid(item.actor_id) && text(item.name, 80),
  ) || new Set(choices.map((item) => item.actor_id)).size !== choices.length)) return;
  return { campus, classes: rows, ...(choices ? { teacher_choices: choices as DirectoryClassTeacher[] } : {}) };
}
