export const MEMBERSHIP_STATUSES = ["ACTIVE", "SUSPENDED", "REVOKED", "INVITED"] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const IDENTITY_CAPABILITIES = [
  "identity:read",
  "memberships:read",
  "memberships:manage",
  "binding:apply",
  "binding:read",
  "binding:review",
  "content:write",
  "content:publish",
  "care:write",
  "care:review",
  "care:publish",
  "care:read",
  "daily:read",
  "daily:create",
  "daily:submit",
  "daily:review",
  "feedback:read",
  "feedback:create",
  "feedback:submit",
  "feedback:review",
  "feedback:publish",
  "fees:manage",
  "learning:summary",
  "learning:institution-setting",
  "health:create",
  "health:submit",
  "health:review",
  "health:supplement",
  "health:publish",
  "health:revoke",
  "notice:create",
  "notice:submit",
  "notice:review",
  "notice:publish",
  "notice:revoke",
  "attendance:write",
  "attendance:review",
  "attendance:read",
  "leave:apply",
  "leave:review",
  "leave:read",
  "students:transfer:request",
  "students:transfer:review",
  "supply:read",
  "supply:create",
  "supply:submit",
  "supply:claim",
  "supply:review",
  "task:read",
  "library:read",
  "library:manage",
  "library:summary",
  "task:assign",
  "task:claim",
  "task:start",
  "task:complete",
  "task:check",
  "task:cancel",
] as const;
export type IdentityCapability = (typeof IDENTITY_CAPABILITIES)[number];

export interface MembershipDto {
  readonly tenant_id: string;
  readonly campus_ids: readonly string[];
  readonly status: MembershipStatus;
  readonly capabilities: readonly IdentityCapability[];
}

export interface MeDto {
  readonly actor_id: string;
  readonly display_name: string;
}

export interface MeResponseDto extends MeDto {
  readonly memberships: readonly MembershipDto[];
}

export interface AccountCenterDto extends MeDto {
  readonly staff_start_date?: string | null;
  readonly username: string;
  readonly account_status: "ACTIVE" | "SUSPENDED" | "REVOKED";
  readonly memberships: readonly MembershipDto[];
}

export interface ProfileChangeRequestDto {
  readonly id: string;
  readonly actor_id: string;
  readonly display_name: string;
  readonly tenant_id: string;
  readonly status: "PENDING" | "APPROVED" | "REJECTED";
  readonly version: number;
  readonly created_at: string;
  readonly reviewed_at?: string;
}

export type MembershipsResponseDto = readonly MembershipDto[];

export function isStaffStartDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^(?:19|20)\d\d-\d\d-\d\d$/u.test(value)) return false;
  const day = new Date(value + "T00:00:00Z");
  return Number.isFinite(day.valueOf()) && day.toISOString().slice(0, 10) === value;
}
