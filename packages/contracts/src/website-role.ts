export type WebsiteRole = "parent" | "staff" | "admin";

export const WEBSITE_SERVICES = [
  { role: "parent", href: "/web/parent/home", label: "成长记录", capabilities: ["care:read"] },
  { role: "parent", href: "/web/parent/growth-trail", label: "今日成长轨迹", capabilities: ["care:read"] },
  { role: "parent", href: "/web/parent/homework", label: "课后作业", capabilities: ["care:read"] },
  {
    role: "parent",
    href: "/web/parent/learning",
    label: "学习摘要",
    capabilities: ["binding:read"],
  },
  {
    role: "parent",
    href: "/web/parent/monthly",
    label: "月度反馈",
    capabilities: ["binding:read"],
  },
  { role: "parent", href: "/web/parent/fees", label: "费用与流水", capabilities: ["binding:read"] },
  {
    role: "parent",
    href: "/web/parent/leave",
    label: "请假申请",
    capabilities: ["binding:read", "leave:apply", "leave:read"],
  },
  {
    role: "parent",
    href: "/web/parent/binding",
    label: "关系绑定与授权",
    capabilities: ["binding:apply", "binding:read"],
  },
  {
    role: "parent",
    href: "/web/parent/pickup",
    label: "接送授权",
    capabilities: ["binding:apply", "binding:read"],
  },
  {
    role: "staff",
    href: "/web/staff/students",
    label: "班级名单",
    capabilities: ["care:write"],
  },
  { role: "staff", href: "/web/staff/arrivals", label: "登记到校", capabilities: ["care:write", "attendance:write"] },
  { role: "staff", href: "/web/staff/supplies", label: "物资申请", capabilities: ["supply:read", "supply:create", "supply:submit", "supply:claim"] },
  { role: "staff", href: "/web/staff/attendance", label: "考勤管理", capabilities: [] },
  { role: "staff", href: "/web/staff/workbench", label: "老师工作台", capabilities: ["task:read"] },
  { role: "staff", href: "/web/staff/leave", label: "请假审核", capabilities: ["leave:review"] },
  {
    role: "staff",
    href: "/web/staff/resources",
    label: "教学资源",
    capabilities: ["library:read"],
  },
  { role: "staff", href: "/web/staff/guides", label: "新老师指南", capabilities: ["library:read"] },
  {
    role: "staff",
    href: "/web/staff/binding",
    label: "关系审核",
    capabilities: ["binding:review"],
  },
  { role: "staff", href: "/web/staff/care", label: "发布成长记录", capabilities: ["care:write"] },
  { role: "staff", href: "/web/staff/growth-trail", label: "今日成长轨迹", capabilities: ["care:write"] },
  { role: "staff", href: "/web/staff/homework", label: "发布作业", capabilities: ["care:write"] },
  {
    role: "staff",
    href: "/web/staff/care-review",
    label: "成长记录审核",
    capabilities: ["care:review"],
  },
  {
    role: "staff",
    href: "/web/staff/daily",
    label: "工作日报",
    capabilities: ["daily:read", "daily:create", "daily:submit"],
  },
  {
    role: "staff",
    href: "/web/staff/monthly",
    label: "班级月度总结",
    capabilities: ["feedback:read"],
  },
  {
    role: "staff",
    href: "/web/staff/child-monthly",
    label: "孩子个人月报",
    capabilities: ["feedback:read"],
  },
  {
    role: "staff",
    href: "/web/staff/pickup",
    label: "接送核验",
    capabilities: ["attendance:write"],
  },
  { role: "admin", href: "/admin/institution", label: "机构管理工作台", capabilities: [] },
] as const;

export type WebsiteService = {
  readonly href: (typeof WEBSITE_SERVICES)[number]["href"];
  readonly label: string;
};
export type WebsiteIdentity = {
  readonly platformOperations?: boolean;
  readonly noticeAuthor?: boolean;
  readonly role: WebsiteRole;
  readonly campusDirectory?: boolean;
  readonly roleLabel: "老师" | "家长" | "管理员";
  readonly displayName: string;
  readonly workbenchHref: "/web/parent/home" | "/web/staff/workbench" | "/admin/institution";
  readonly services: readonly WebsiteService[];
};

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function resolveWebsiteIdentity(value: unknown): WebsiteIdentity | null {
  if (
    !object(value) ||
    typeof value.actor_id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
      value.actor_id,
    ) ||
    typeof value.display_name !== "string" ||
    !value.display_name.trim() ||
    value.display_name.length > 120 ||
    !Array.isArray(value.memberships)
  )
    return null;
  const memberships = value.memberships.filter(
    (member): member is Record<string, unknown> & { capabilities: string[] } =>
      object(member) &&
      member.status === "ACTIVE" &&
      Array.isArray(member.capabilities) &&
      member.capabilities.every((capability: unknown) => typeof capability === "string"),
  );
  const has = (capability: string) =>
    memberships.some((member) => member.capabilities.includes(capability));
  const admin = [
    "memberships:manage",
    "task:assign",
    "task:check",
    "library:manage",
    "fees:manage",
    "content:publish",
    "daily:review",
    "feedback:review",
  ].some(has);
  const staff = [
    "care:write",
    "daily:create",
    "daily:read",
    "task:read",
    "library:read",
    "binding:review",
    "care:review",
    "leave:review",
    "attendance:write",
    "feedback:read",
  ].some(has);
  const parent = [
    "binding:apply",
    "binding:read",
    "leave:apply",
    "leave:read",
    "care:read",
    "learning:summary",
  ].some(has);
  const role = admin ? "admin" : staff ? "staff" : parent ? "parent" : null;
  if (role === null) return null;
  const services = WEBSITE_SERVICES.filter(
    (destination) =>
      destination.role === role &&
      memberships.some((member) =>
        destination.capabilities.every((capability) => member.capabilities.includes(capability)),
      ),
  ).map(({ href, label }) => ({ href, label }));
  return {
    role,
    ...(role === "staff" && memberships.some(m =>
      m.capabilities.includes("notice:create") && m.capabilities.includes("notice:submit"))
      ? {noticeAuthor:true} : {}),
    displayName: value.display_name,
    services,
    campusDirectory: object(value.features) && value.features.campus_directory === true,
    roleLabel: role === "admin" ? "管理员" : role === "staff" ? "老师" : "家长",
    workbenchHref:
      role === "admin"
        ? "/admin/institution"
        : role === "staff"
          ? "/web/staff/workbench"
          : "/web/parent/home",
  };
}

export function websiteRouteAllowed(role: WebsiteRole, pathname: string): boolean {
  if (pathname === "/web/account" || pathname === "/web/workspace") return true;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return role === "admin";
  if (pathname.startsWith("/web/parent/")) return role === "parent";
  if (pathname.startsWith("/web/staff/")) return role === "staff";
  return false;
}

export const STAFF_CLASS_REQUIRED_MESSAGE = "当前校区尚未分配负责班级，请联系校区管理员。";

// Presentation only. Never replace the API's persisted class and role checks with this result.
export function staffClassAssignmentMissing(identity: unknown, directory: unknown): boolean {
  const resolved = resolveWebsiteIdentity(identity);
  if (resolved?.role !== "staff" || !resolved.campusDirectory || !object(identity) ||
      !Array.isArray(identity.memberships) || !object(directory) || !object(directory.campus) ||
      typeof directory.campus.id !== "string" || typeof directory.campus.tenant_id !== "string" ||
      !Array.isArray(directory.classes) || directory.classes.length !== 0) return false;
  const campus = directory.campus;
  return identity.memberships.some(member => object(member) && member.status === "ACTIVE" &&
    member.tenant_id === campus.tenant_id && Array.isArray(member.campus_ids) &&
    member.campus_ids.includes(campus.id) && Array.isArray(member.capabilities) &&
    member.capabilities.includes("feedback:read"));
}
