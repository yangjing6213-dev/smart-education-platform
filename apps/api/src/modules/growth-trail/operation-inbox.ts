import {
  OPERATION_AUDIT_ACTIONS,
  OPERATION_AUDIT_SOURCES,
  type IdentityCapability,
  type OperationMessage,
  type TrailFeed,
} from "@student-care/contracts";
import { Prisma } from "../../generated/prisma/client.js";
import { campusAuditSources } from "../audit/prisma-operation-audit.service.js";
import {homeworkEvents} from "./homework-access.js";
import { visible, type Viewer } from "./access.js";

type Kind = OperationMessage["kind"];
type Sql = Prisma.Sql;
const sql = Prisma.sql;
const raw = Prisma.raw;
const yes = raw("TRUE");
const no = raw("FALSE");
const pageSize = 50;
const kindFor: Partial<Record<keyof typeof OPERATION_AUDIT_SOURCES, Kind>> = {
  ACCOUNT: "account",
  DIRECTORY: "account",
  SUPPLY: "supply",
  PICKUP: "pickup",
  DAILY: "report",
  BINDING: "binding",
  CHILD_MONTHLY: "monthly",
  CLASS_MONTHLY: "monthly",
  GROWTH: "care",
};
const captions: Record<string, string> = {
  ARRIVAL: "学生考勤",
  HOMEWORK: "课后作业",
  TEACHER_CORRECTION: "考勤异常",
  TEACHER_LEAVE: "教师请假",
  TEACHER_PUNCH: "教师打卡",
  LEAVE: "学生请假",
  HANDOVER: "接送核验",
  HEALTH: "健康消息",
  TEACHER_RULE: "考勤规则",
  TEACHER_SCHEDULE: "教师排班",
  TEACHER_ENROLL: "教师考勤",
  MONTHLY_RECEIPT: "月报知悉",
  NOTICE_RECEIPT: "通知确认",
  HEALTH_RECEIPT: "健康记录知悉",
  FEE_ENTRY: "学园缴费",
  LEARNING_SUMMARY: "孩子学习摘要",
  PICKUP_ISSUE: "接送凭证",
  PICKUP_AUTHORIZATION: "接送授权",
  COMMUNITY: "机构介绍",
  NOTICE: "学园通知",
  TASK: "工作任务",
  LIBRARY: "校区文件",
  BINDING_APPLICATION: "关系申请",
};
const actions: Record<string, string> = {
  MIGRATED: "已导入历史记录",
  ARRIVED: "已登记到校",
  ARRIVAL_WITHDRAWN: "已撤销到校登记",
  CORRECTION_REQUESTED: "已申请纠错",
  CORRECTION_APPROVED: "纠错申请已通过",
  CORRECTION_RETURNED: "纠错申请已退回",
  DEPARTED: "已登记离校",
  PICKUP_DEPARTED: "已核验离校",
  PUNCH: "已打卡",
  ENROLLED: "已登记",
  COMPLETED: "已完成",
  SUBMITTED: "已提交",
  CONFIRMED: "已通过",
  RETURNED: "已退回",
  DRAFT: "已保存草稿",
  ACTIVE: "已启用",
  REVOKED: "已撤销",
  PUBLISHED: "已发布",
  ASSIGNED: "已分配",
  CLAIMED: "已领取",
  IN_PROGRESS: "进行中",
  CANCELLED: "已取消",
  EXCEPTION_PENDING: "异常待处理",
  EXPIRED: "已过期",
  UPDATED: "已更新",
  ACKNOWLEDGED: "已知悉",
  CHARGE: "已登记应缴",
  PAYMENT: "已登记缴费",
  REFUND: "已登记退款",
  ISSUED: "已生成",
  APPROVED: "审核通过",
  PENDING: "待审核",
  PUBLISH: "已发布",
  CHECKED: "已核对",
};
function title(source: string, action: string): string {
  if(source==="HOMEWORK"){
    if(action==="SUBMITTED")return "作业批阅 · 家长已交回作业";
    if(action==="RESUBMITTED")return "作业批阅 · 家长再次交回作业";
    if(action==="DONE")return "作业批阅 · 已完成";
    if(action==="REVISE")return "作业批阅 · 需订正";
    if(action==="CORRECTED")return "作业批阅 · 老师已更正";
  }
  if (source === "SUPPLY" && action === "CONFIRM") return "物资申请审核通过";
  if (source === "SUPPLY" && action === "OUT_OF_STOCK") return "物资申请审核未通过";
  const label =
    captions[source] ??
    OPERATION_AUDIT_SOURCES[source as keyof typeof OPERATION_AUDIT_SOURCES] ??
    "校区业务";
  return (
    label +
    " · " +
    (actions[action] ??
      OPERATION_AUDIT_ACTIONS[action as keyof typeof OPERATION_AUDIT_ACTIONS] ??
      "状态已更新")
  );
}

// Apply the source service's capabilities before considering actor, relationship or class.
function canReceive(v: Viewer, source: string): boolean {
  const has = (...caps: IdentityCapability[]) => caps.some((cap) => v.capabilities?.includes(cap));
  const staff = v.role === "staff",
    parent = v.role === "parent";
  if (v.role === "admin" && has("memberships:manage")) return true;
  switch (source) {
    case "ACCOUNT":
    case "DIRECTORY":
      return has("identity:read", "memberships:manage", "binding:read");
    case "BINDING":
    case "BINDING_APPLICATION":
      return parent ? has("binding:apply", "binding:read") : has("binding:review");
    case "SUPPLY":
      return (
        has("supply:read") &&
        (staff
          ? has("supply:create") && has("supply:submit") && has("supply:claim")
          : has("supply:review"))
      );
    case "ARRIVAL":
      return parent ? has("attendance:read") : has("attendance:write", "attendance:review");
    case "PICKUP":
    case "HANDOVER":
    case "PICKUP_AUTHORIZATION":
    case "PICKUP_ISSUE":
      return parent
        ? has("binding:read") && has("binding:apply")
        : has("attendance:write", "attendance:review");
    case "LEAVE":
      return has(parent ? "leave:read" : "leave:review");
    case "TEACHER_CORRECTION":
    case "TEACHER_LEAVE":
    case "TEACHER_PUNCH":
    case "TEACHER_RULE":
    case "TEACHER_SCHEDULE":
    case "TEACHER_ENROLL":
      return staff && !!v.capabilities?.length;
    case "GROWTH":
      return parent ? has("care:read") : has("care:write", "care:review", "care:publish");
    case "HOMEWORK":
      return has(parent ? "care:read" : "care:write");
    case "CHILD_MONTHLY":
    case "MONTHLY_RECEIPT":
      return parent ? has("binding:read") : has("feedback:read", "feedback:review");
    case "CLASS_MONTHLY":
      return staff && has("feedback:read");
    case "LEARNING_SUMMARY":
      return parent ? has("learning:summary") : has("care:write");
    case "HEALTH":
    case "HEALTH_RECEIPT":
      return parent ? has("binding:read") : has("health:create", "health:review");
    case "NOTICE":
    case "NOTICE_RECEIPT":
      return parent ? has("binding:read") : has("notice:create", "notice:review");
    case "FEES":
    case "FEE_ENTRY":
      return parent ? has("binding:read") : has("fees:manage");
    case "DAILY":
      return has("daily:read", "daily:review");
    case "TASK":
      return has("task:read", "task:assign", "task:check");
    case "LIBRARY":
      return has("library:read", "library:manage");
    case "TRANSFER":
      return has("students:transfer:request", "students:transfer:review");
    case "MEAL":
    case "CONTENT":
    case "INSTITUTION":
    case "COMMUNITY":
      return has("content:write", "content:publish");
    default:
      return false;
  }
}

// Each branch names an existing campus record. Only fixed, source-controlled identifiers enter raw SQL.
export async function readOperationInbox(
  tx: Prisma.TransactionClient,
  v: Viewer,
  offset: number,
  includeCampus = false,
): Promise<TrailFeed> {
  const admin = v.role === "admin",
    staff = v.role === "staff",
    parent = v.role === "parent";
  const compound = (field: string, target: string) =>
    raw(
      `(${field}.tenant_id,${field}.campus_id,${field}.id)=(e.tenant_id,e.campus_id,e.${target})`,
    );
  const assigned = (field: string) =>
    v.classes.length ? sql`${raw(field)} IN (${Prisma.join(v.classes.map((c) => c.ref))})` : no;
  const bound = (student: string, relationship?: string) =>
    sql`EXISTS (SELECT 1 FROM guardian_relationships g JOIN binding_applications b
      ON (b.tenant_id,b.campus_id,b.id,b.applicant_user_id)=(g.tenant_id,g.campus_id,g.binding_application_id,g.guardian_user_id)
      JOIN students child ON (child.tenant_id,child.campus_id,child.id)=(g.tenant_id,g.campus_id,g.student_id)
      WHERE g.tenant_id=e.tenant_id AND g.campus_id=e.campus_id AND g.guardian_user_id=${v.actorId}::uuid
        AND g.student_id=${raw(student)} AND g.status='ACTIVE' AND b.status='APPROVED' AND g.released_at IS NULL AND child.status='ACTIVE'
        ${relationship ? sql`AND g.id=${raw(relationship)}` : Prisma.empty})`;
  const teacherStudent = (student: string) => sql`EXISTS (SELECT 1 FROM students child WHERE
    (child.tenant_id,child.campus_id,child.id)=(e.tenant_id,e.campus_id,${raw(student)})
    AND child.status='ACTIVE' AND ${assigned("child.class_ref")})`;

  const parts: Sql[] = [];
  function add(
    source: string,
    kind: Kind,
    from: Sql,
    key: string,
    time: string,
    action: string,
    where: Sql,
  ) {
    if (!canReceive(v, source)) return;
    const when = raw(time);
    const retention =
      source === "FEES" || source === "FEE_ENTRY"
        ? raw("interval '1 year'")
        : raw("interval '6 months'");
    parts.push(sql`(SELECT md5(e.tenant_id::text || '/' || e.campus_id::text || '/' || ${source}::text || '/' || (${raw(key)})::text) id,
      ${source}::text AS source, ${kind}::text AS kind, (${raw(action)})::text AS action, ${when} AS at,
      ${source === "HOMEWORK" ? raw("e.id::text") : raw("NULL::text")} AS target
      FROM ${from} WHERE e.tenant_id=${v.tenantId}::uuid AND e.campus_id=${v.campusId}::uuid
        AND ${when} >= current_timestamp - ${retention} AND (${where})
      ORDER BY at DESC,id DESC LIMIT ${offset + pageSize + 1})`);
  }
  for (const s of campusAuditSources) {
    const actor = raw("e." + s.actor);
    const own = sql`${actor}::text=${s.user ? v.actorId : v.member}`;
    let recipient: Sql = no;
    // Preserve the corresponding workflow's visibility for decisions made by a different member.
    if (staff && s.source === "SUPPLY")
      recipient = sql`EXISTS (SELECT 1 FROM supply_requests d WHERE ${compound("d", s.target)}
      AND d.created_by_membership_id=${v.member}::uuid AND (d.class_ref IS NULL OR ${assigned("d.class_ref")}))`;
    if (staff && s.source === "DAILY")
      recipient = sql`EXISTS (SELECT 1 FROM staff_daily_reports d WHERE ${compound("d", s.target)}
      AND d.discarded_at IS NULL AND d.created_by_membership_id=${v.member}::uuid AND ${assigned("d.class_ref")}
      AND NOT EXISTS (SELECT 1 FROM unnest(d.covered_class_refs) AS covered(ref)
        WHERE NOT (${assigned("covered.ref")})))`;
    if (s.source === "CHILD_MONTHLY" && (parent || staff))
      recipient = sql`EXISTS (SELECT 1 FROM child_monthly_reports d WHERE ${compound("d", s.target)}
      AND d.discarded_at IS NULL AND ${
        parent
          ? sql`e.action='PUBLISH' AND d.status='PUBLISHED' AND d.publication_version>0
        AND d.reviewed_by_membership_id IS NOT NULL AND ${bound("d.student_id")}`
          : teacherStudent("d.student_id")
      })`;
    if (s.source === "CLASS_MONTHLY" && staff) {
      const canReview = v.capabilities?.some(cap => cap === "feedback:review" || cap === "feedback:publish");
      recipient = sql`EXISTS (SELECT 1 FROM monthly_feedback_reports d WHERE ${compound("d", s.target)}
        AND d.discarded_at IS NULL AND ${assigned("d.class_ref")}
        AND ${canReview ? yes : sql`d.created_by_membership_id=${v.member}::uuid`})`;
    }
    if (s.source === "BINDING" && !admin)
      recipient = sql`EXISTS (SELECT 1 FROM guardian_relationships d
      WHERE ${compound("d", s.target)} AND ${parent ? sql`d.guardian_user_id=${v.actorId}::uuid` : teacherStudent("d.student_id")})`;
    if (s.source === "GROWTH" && !admin)
      recipient = sql`EXISTS (SELECT 1 FROM care_records d WHERE ${compound("d", s.target)} AND
      ${parent ? sql`e.action='PUBLISHED' AND d.published AND d.status='CONFIRMED' AND ${bound("d.student_id")}` : assigned("d.class_ref")})`;
    if (s.source === "FEES" && parent)
      recipient = sql`EXISTS (SELECT 1 FROM fee_documents d WHERE ${compound("d", s.target)}
      AND d.status IN ('AVAILABLE','PAID') AND ${bound("d.student_id")})`;
    if (s.source === "ACCOUNT" && !admin) recipient = sql`e.subject_id::text=${v.actorId}`;
    if (staff && s.source === "PICKUP")
      recipient = sql`EXISTS (SELECT 1 FROM pickup_exceptions d WHERE ${compound("d", s.target)} AND ${assigned("d.class_ref")})`;
    if (staff && s.source === "TRANSFER")
      recipient = sql`EXISTS (SELECT 1 FROM student_transfer_requests d WHERE ${compound("d", s.target)} AND
      (${assigned("d.source_class_ref")} OR ${assigned("d.destination_class_ref")}))`;
    const scoped = recipient !== no && s.source !== "ACCOUNT";
    const key = s.composite
      ? "e." + s.target + "::text || '/' || e." + s.version + "::text"
      : "e.id";
    add(
      s.source,
      kindFor[s.source] ?? "other",
      raw(s.table + " e"),
      key,
      "e." + s.time,
      "e.action",
      admin ? yes : scoped ? recipient : sql`${own} OR ${recipient}`,
    );
  }
  const R = raw;
  // Start with exact historic transitions. For pre-upgrade records without a
  // captured revision only the current state and its actual timestamp are known.
  const history = (source: string, table: string) => {
    const snapshot =
      source === "LIBRARY"
        ? "(SELECT min(l.published_at) FROM staff_library_campus_files l WHERE (l.tenant_id,l.campus_id,l.item_id)=(r.tenant_id,r.campus_id,r.id))"
        : "r.updated_at";
    const snapshotClass = ["NOTICE", "TASK", "LIBRARY"].includes(source)
      ? "r.class_ref"
      : "NULL::varchar";
    const snapshotMember = source === "TASK" ? "r.assignee_membership_id" : "NULL::uuid";
    return sql`(SELECT h.tenant_id,h.campus_id,h.entity_id AS id,h.version,h.state,h.occurred_at AS event_at,
        h.class_ref AS event_class,h.recipient_membership_id AS event_member FROM operational_message_events h
        WHERE h.tenant_id=${v.tenantId}::uuid AND h.campus_id=${v.campusId}::uuid AND h.source=${source}
      UNION ALL SELECT r.tenant_id,r.campus_id,r.id,r.version,r.status::text,${raw(snapshot)},${raw(snapshotClass)},${raw(snapshotMember)}
        FROM ${raw(table)} r WHERE r.tenant_id=${v.tenantId}::uuid AND r.campus_id=${v.campusId}::uuid
          AND NOT EXISTS (SELECT 1 FROM operational_message_events h WHERE
            (h.tenant_id,h.campus_id,h.entity_id,h.version,h.state)=(r.tenant_id,r.campus_id,r.id,r.version,r.status::text) AND h.source=${source})) e
        JOIN ${raw(table)} d ON (d.tenant_id,d.campus_id,d.id)=(e.tenant_id,e.campus_id,e.id)`;
  };
  const historyId = "e.id::text || '/' || e.version || '/' || e.state";
  add(
    "ARRIVAL",
    "arrival",
    R(
      "attendance_record_revisions e JOIN attendance_records d ON (d.tenant_id,d.campus_id,d.id)=(e.tenant_id,e.campus_id,e.attendance_record_id)",
    ),
    "e.attendance_record_id::text || '/' || e.version",
    "e.updated_at",
    "e.action",
    parent
      ? sql`e.action IN ('ARRIVED','DEPARTED') AND ${bound("d.student_id")}`
      : admin
        ? yes
        : assigned("d.class_ref"),
  );
  if(!admin&&canReceive(v,"HOMEWORK"))parts.push(homeworkEvents(v,offset+pageSize+1));
  // The audience snapshot stops new or unrelated families from receiving old assignments.
  add(
    "HOMEWORK",
    "homework",
    R("growth_trail_notes e"),
    "e.id",
    "e.published_at",
    "'PUBLISH'",
    sql`EXISTS (SELECT 1 FROM growth_trail_notes n WHERE n.id=e.id AND ${visible(v, "homework")})`,
  );
  if (!parent) {
    const own = admin ? yes : sql`e.teacher_id=${v.actorId}::uuid`;
    add(
      "TEACHER_RULE",
      "attendance",
      R("teacher_attendance_rules e"),
      "e.id",
      "e.created_at",
      "'UPDATED'",
      yes,
    );
    add(
      "TEACHER_SCHEDULE",
      "attendance",
      R("teacher_attendance_exceptions e"),
      "e.id",
      "e.created_at",
      "'UPDATED'",
      sql`e.schedule_override IS NOT NULL AND (e.teacher_id IS NULL OR ${own})`,
    );
    add(
      "TEACHER_ENROLL",
      "attendance",
      sql`(SELECT h.tenant_id,h.campus_id,h.entity_id AS teacher_id,h.version,h.state,h.occurred_at AS event_at
        FROM operational_message_events h JOIN teacher_attendance_enrollments d
          ON (d.tenant_id,d.campus_id,d.teacher_id)=(h.tenant_id,h.campus_id,h.entity_id)
        WHERE h.source='TEACHER_ENROLL' AND h.tenant_id=${v.tenantId}::uuid AND h.campus_id=${v.campusId}::uuid
        UNION ALL SELECT d.tenant_id,d.campus_id,d.teacher_id,1,'ENROLLED',d.created_at
          FROM teacher_attendance_enrollments d WHERE d.tenant_id=${v.tenantId}::uuid AND d.campus_id=${v.campusId}::uuid
            AND NOT EXISTS (SELECT 1 FROM operational_message_events h WHERE h.source='TEACHER_ENROLL'
              AND (h.tenant_id,h.campus_id,h.entity_id)=(d.tenant_id,d.campus_id,d.teacher_id))) e`,
      "e.teacher_id::text || '/' || e.version",
      "e.event_at",
      "e.state",
      own,
    );
    add(
      "TEACHER_CORRECTION",
      "attendance",
      R("teacher_attendance_corrections e"),
      "e.id::text || '/create'",
      "e.created_at",
      "'PENDING'",
      own,
    );
    add(
      "TEACHER_CORRECTION",
      "attendance",
      R("teacher_attendance_corrections e"),
      "e.id::text || '/decision'",
      "e.reviewed_at",
      "e.status",
      own,
    );
    add(
      "TEACHER_LEAVE",
      "teacherLeave",
      R("teacher_leave_requests e"),
      "e.id::text || '/create'",
      "e.created_at",
      "'PENDING'",
      own,
    );
    add(
      "TEACHER_LEAVE",
      "teacherLeave",
      R("teacher_leave_requests e"),
      "e.id::text || '/decision'",
      "e.reviewed_at",
      "e.status",
      own,
    );
    add(
      "TEACHER_PUNCH",
      "attendance",
      R("teacher_attendance_facts e"),
      "e.teacher_id::text || '/' || e.day || '/' || e.slot",
      "e.original_at",
      "'PUNCH'",
      own,
    );
    add(
      "TASK",
      "other",
      history("TASK", "work_tasks"),
      historyId,
      "e.event_at",
      "e.state",
      admin
        ? yes
        : sql`${assigned("d.class_ref")} AND ${assigned("e.event_class")} AND (d.created_by_membership_id=${v.member}::uuid
        OR (e.event_member=${v.member}::uuid AND d.assignee_membership_id=${v.member}::uuid))`,
    );
    add(
      "LIBRARY",
      "library",
      history("LIBRARY", "staff_library_items"),
      historyId,
      "e.event_at",
      "e.state",
      admin
        ? yes
        : sql`
      e.state='PUBLISHED' AND d.status='PUBLISHED' AND d.expires_on >= (now() AT TIME ZONE 'Asia/Shanghai')::date
      AND (e.event_class IS NULL OR ${assigned("e.event_class")}) AND (d.scope='CAMPUS' OR ${assigned("d.class_ref")})`,
    );
  }
  add(
    "LEAVE",
    "leave",
    R(
      "leave_request_revisions e JOIN leave_requests d ON (d.tenant_id,d.campus_id,d.id)=(e.tenant_id,e.campus_id,e.leave_request_id)",
    ),
    "e.leave_request_id::text || '/' || e.version",
    "e.updated_at",
    "e.status",
    admin
      ? yes
      : staff
        ? teacherStudent("d.student_id")
        : sql`d.requester_user_id=${v.actorId}::uuid AND ${bound("d.student_id", "d.guardian_relationship_id")}`,
  );
  add(
    "HANDOVER",
    "pickup",
    R("pickup_records e"),
    "e.id",
    "e.occurred_at",
    "'COMPLETED'",
    admin
      ? yes
      : staff
        ? sql`e.checked_by_membership_id=${v.member}::uuid AND ${teacherStudent("e.student_id")}`
        : bound("e.student_id", "e.guardian_relationship_id"),
  );
  if (!staff)
    add(
      "PICKUP_AUTHORIZATION",
      "pickup",
      history("PICKUP_AUTHORIZATION", "pickup_authorizations"),
      historyId,
      "e.event_at",
      "e.state",
      admin
        ? yes
        : sql`d.guardian_user_id=${v.actorId}::uuid AND ${bound("d.student_id", "d.guardian_relationship_id")}`,
    );
  add(
    "HEALTH",
    "health",
    history("HEALTH", "health_incidents"),
    historyId,
    "e.event_at",
    "e.state",
    admin
      ? yes
      : staff
        ? teacherStudent("d.student_id")
        : sql`e.state='PUBLISHED' AND d.published AND d.status='PUBLISHED' AND
      d.guardian_user_id=${v.actorId}::uuid AND ${bound("d.student_id", "d.guardian_relationship_id")}`,
  );
  const noticeScope = sql`(e.event_class IS NULL OR ${assigned("e.event_class")})
    AND (d.target='INSTITUTION' OR ${assigned("d.class_ref")})`;
  const publishedNotice = sql`e.state='PUBLISHED' AND d.published AND d.status='PUBLISHED'`;
  add(
    "NOTICE",
    "notice",
    history("NOTICE", "notices"),
    historyId,
    "e.event_at",
    "e.state",
    admin
      ? yes
      : staff
        ? sql`${noticeScope} AND (d.created_by_membership_id=${v.member}::uuid OR (${publishedNotice}))`
        : v.classes.length
          ? sql`${noticeScope} AND ${publishedNotice}`
          : no,
  );
  add(
    "BINDING_APPLICATION",
    "binding",
    history("BINDING_APPLICATION", "binding_applications"),
    historyId,
    "e.event_at",
    "e.state",
    admin
      ? yes
      : parent
        ? sql`d.applicant_user_id=${v.actorId}::uuid`
        : teacherStudent("d.student_candidate_ref"),
  );
  if (!staff) {
    add(
      "FEE_ENTRY",
      "other",
      R(
        "fee_ledger_entries e JOIN fee_documents d ON (d.tenant_id,d.campus_id,d.id)=(e.tenant_id,e.campus_id,e.document_id)",
      ),
      "e.id",
      "e.created_at",
      "e.entry_type",
      admin ? yes : sql`d.status IN ('AVAILABLE','PAID') AND ${bound("e.student_id")}`,
    );
    add(
      "PICKUP_ISSUE",
      "pickup",
      R(
        "pickup_credentials e JOIN pickup_authorizations d ON (d.tenant_id,d.campus_id,d.id)=(e.tenant_id,e.campus_id,e.authorization_id)",
      ),
      "e.id",
      "e.created_at",
      "'ISSUED'",
      admin
        ? yes
        : sql`d.guardian_user_id=${v.actorId}::uuid AND ${bound("d.student_id", "d.guardian_relationship_id")}`,
    );
  }
  add(
    "LEARNING_SUMMARY",
    "report",
    R("parent_learning_summary_snapshots e"),
    "e.id",
    "e.reviewed_at",
    "'UPDATED'",
    admin ? yes : staff ? teacherStudent("e.student_id") : bound("e.student_id"),
  );
  add(
    "MONTHLY_RECEIPT",
    "monthly",
    R(
      "child_monthly_receipts e JOIN child_monthly_reports d ON (d.tenant_id,d.campus_id,d.id)=(e.tenant_id,e.campus_id,e.report_id)",
    ),
    "e.report_id::text || '/' || e.guardian_relationship_id || '/' || e.guardian_relationship_version || '/' || e.publication_version",
    "e.acknowledged_at",
    "'ACKNOWLEDGED'",
    admin
      ? yes
      : staff
        ? teacherStudent("d.student_id")
        : sql`d.status='PUBLISHED' AND d.discarded_at IS NULL AND d.publication_version=e.publication_version
      AND e.guardian_user_id=${v.actorId}::uuid AND ${bound("e.student_id", "e.guardian_relationship_id")}`,
  );
  add(
    "HEALTH_RECEIPT",
    "health",
    R(
      "health_incident_receipts e JOIN health_incidents d ON (d.tenant_id,d.campus_id,d.id)=(e.tenant_id,e.campus_id,e.incident_id)",
    ),
    "e.incident_id::text || '/' || e.version",
    "e.updated_at",
    "e.status",
    sql`e.status='ACKNOWLEDGED' AND ${
      admin
        ? yes
        : staff
          ? teacherStudent("d.student_id")
          : sql`d.published AND d.version=e.version AND d.guardian_user_id=${v.actorId}::uuid AND ${bound("d.student_id", "d.guardian_relationship_id")}`
    }`,
  );
  add(
    "NOTICE_RECEIPT",
    "notice",
    R(
      "notice_receipts e JOIN notices d ON (d.tenant_id,d.campus_id,d.id)=(e.tenant_id,e.campus_id,e.notice_id)",
    ),
    "e.notice_id::text || '/' || e.guardian_user_id || '/' || e.version",
    "e.updated_at",
    "e.status",
    sql`e.status='ACKNOWLEDGED' AND ${
      admin
        ? yes
        : staff
          ? sql`d.created_by_membership_id=${v.member}::uuid AND (d.target='INSTITUTION' OR ${assigned("d.class_ref")})`
          : v.classes.length
            ? sql`d.published AND d.version=e.version AND e.guardian_user_id=${v.actorId}::uuid AND (d.target='INSTITUTION' OR ${assigned("d.class_ref")})`
            : no
    }`,
  );
  const base = { role: v.role, scope: v.scope, ...(includeCampus ? { campusId: v.campusId } : {}), classes: [], records: [] };
  if (!parts.length) return { ...base, more: false, messages: [] };
  const rows = await tx.$queryRaw<
    { id: string; kind: Kind; source: string; action: string; at: Date; target: string | null }[]
  >`SELECT * FROM
    (${Prisma.join(parts, " UNION ALL ")}) events ORDER BY at DESC,id DESC OFFSET ${offset} LIMIT ${pageSize + 1}`;
  return {
    ...base,
    more: rows.length > pageSize,
    messages: rows.slice(0, pageSize).map((r) => ({
      id: r.id,
      kind: r.kind,
      ...(r.source === "HOMEWORK" && r.target ? { target: r.target } : {}),
      title: title(r.source, r.action),
      at: r.at.toISOString(),
    })),
  };
}
