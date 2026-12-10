const directoryObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const directoryUuid = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(v);

export interface ManagedAccountEditInput {
  display_name: string;
  campus_id: string;
  class_refs?: string[];
  revision: string;
}
export interface ManagedAccountEditDetail {
  actor_id: string;
  username: string;
  display_name: string;
  account_status: "ACTIVE" | "SUSPENDED";
  role: "STAFF" | "GUARDIAN" | "INSTITUTION_ADMIN";
  campus_id: string;
  class_refs: string[];
  revision: string;
  campus_change_allowed: boolean;
  campus_choices: {
    id: string;
    name: string;
    class_refs: string[];
    class_labels?: Record<string, string>;
  }[];
}
export interface ManagedAccountEditReceipt {
  updated: true;
  actor_id: string;
  campus_id: string;
  sessions_revoked: true;
}
const text = (v: unknown, max: number): v is string =>
  typeof v === "string" && v.trim().length > 0 && v.length <= max && !v.includes("\0");
const revision = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/u.test(v);
function classes(v: unknown, max: number): v is string[] {
  return (
    Array.isArray(v) &&
    v.length <= max &&
    v.every((c) => text(c, 80) && c === c.trim()) &&
    new Set(v).size === v.length
  );
}
export function parseManagedAccountEditInput(v: unknown): ManagedAccountEditInput | undefined {
  if (
    !directoryObject(v) ||
    !Object.keys(v).every((k) =>
      ["display_name", "campus_id", "class_refs", "revision"].includes(k),
    ) ||
    !text(v.display_name, 80) ||
    !directoryUuid(v.campus_id) ||
    (v.class_refs !== undefined && !classes(v.class_refs, 30)) ||
    !revision(v.revision)
  )
    return;
  return {
    display_name: v.display_name.trim(),
    campus_id: v.campus_id,
    ...(Array.isArray(v.class_refs) ? { class_refs: [...v.class_refs] } : {}),
    revision: v.revision,
  };
}
export function parseManagedAccountEditDetail(v: unknown): ManagedAccountEditDetail | undefined {
  if (
    !directoryObject(v) ||
    !directoryUuid(v.actor_id) ||
    typeof v.username !== "string" ||
    !v.username.trim() ||
    !text(v.display_name, 80) ||
    !["ACTIVE", "SUSPENDED"].includes(String(v.account_status)) ||
    !["STAFF", "GUARDIAN", "INSTITUTION_ADMIN"].includes(String(v.role)) ||
    !directoryUuid(v.campus_id) ||
    !classes(v.class_refs, 30) ||
    !revision(v.revision) ||
    typeof v.campus_change_allowed !== "boolean" ||
    !Array.isArray(v.campus_choices) ||
    !v.campus_choices.length ||
    v.campus_choices.length > 100
  )
    return;
  const choices: ManagedAccountEditDetail["campus_choices"] = [];
  for (const c of v.campus_choices) {
    if (
      !directoryObject(c) ||
      !directoryUuid(c.id) ||
      !text(c.name, 120) ||
      !classes(c.class_refs, 1000)
    )
      return;
    if (
      c.class_labels !== undefined &&
      (!directoryObject(c.class_labels) ||
        !Object.entries(c.class_labels).every(
          ([ref, label]) => (c.class_refs as string[]).includes(ref) && text(label, 80),
        ))
    )
      return;
    choices.push({
      id: c.id,
      name: c.name,
      class_refs: [...c.class_refs],
      ...(c.class_labels ? { class_labels: c.class_labels as Record<string, string> } : {}),
    });
  }
  if (
    !choices.some((c) => c.id === v.campus_id) ||
    new Set(choices.map((c) => c.id)).size !== choices.length
  )
    return;
  return {
    actor_id: v.actor_id,
    username: v.username,
    display_name: v.display_name,
    account_status: v.account_status as ManagedAccountEditDetail["account_status"],
    role: v.role as ManagedAccountEditDetail["role"],
    campus_id: v.campus_id,
    class_refs: [...v.class_refs],
    revision: v.revision,
    campus_change_allowed: v.campus_change_allowed,
    campus_choices: choices,
  };
}
export function parseManagedAccountEditReceipt(v: unknown): ManagedAccountEditReceipt | undefined {
  if (
    !directoryObject(v) ||
    v.updated !== true ||
    !directoryUuid(v.actor_id) ||
    !directoryUuid(v.campus_id) ||
    v.sessions_revoked !== true
  )
    return;
  return { updated: true, actor_id: v.actor_id, campus_id: v.campus_id, sessions_revoked: true };
}
