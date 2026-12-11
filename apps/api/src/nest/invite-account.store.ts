import type { TrustedMembership } from "@student-care/auth";
import type { IdentityCapability } from "@student-care/contracts";
import type {
  AccountCenterRecord,
  AccountUpdateResult,
  ManagedAccountAccessScope,
  ManagedAccountDetailResult,
  ManagedAccountEditCommand,
  ManagedAccountEditResult,
  ManagedAccountAssignment,
  ManagedAccountRecord,
  ManagedAccountRole,
  ProfileChangeRecord,
} from "./api-tokens.js";
import type { InviteAccountConfiguration } from "./invite-auth.service.js";
import type { InviteSessionStore } from "./invite-session-store.js";

export interface StoredInviteAccount extends AccountCenterRecord {
  readonly normalized_username: string;
  readonly password_hash: string;
  readonly memberships: readonly TrustedMembership[];
}

export interface InviteAccountStore {
  initialize(accounts: readonly InviteAccountConfiguration[]): Promise<void>;
  findByActorId(actorId: string): Promise<StoredInviteAccount | undefined>;
  readStaffStartDate?(actorId: string, tenantId: string): Promise<string | null | undefined>;
  findByUsername(normalizedUsername: string): Promise<StoredInviteAccount | undefined>;
  listManagedAccounts(scope: ManagedAccountAccessScope): Promise<readonly ManagedAccountRecord[]>;
  getManagedAccount?(scope: ManagedAccountAccessScope, targetActorId: string): Promise<ManagedAccountDetailResult>;
  editManagedAccount?(input: ManagedAccountEditCommand & { readonly now: Date }): Promise<ManagedAccountEditResult>;
  createManagedAccount(input: {
    readonly actor_id: string;
    readonly username: string;
    readonly normalized_username: string;
    readonly display_name: string;
    readonly password_hash: string;
    readonly campus_id?: string | undefined;
    readonly class_refs?: ManagedAccountAssignment["class_refs"];
    readonly guardian?: ManagedAccountAssignment["guardian"];
    readonly staff_start_date?: ManagedAccountAssignment["staff_start_date"];
    readonly role: ManagedAccountRole;
    readonly scope: ManagedAccountAccessScope;
    readonly now: Date;
  }): Promise<{ readonly result: AccountUpdateResult; readonly account?: ManagedAccountRecord }>;
  updateManagedAccountStatus(input: {
    readonly target_actor_id: string;
    readonly status: "ACTIVE" | "SUSPENDED" | "REVOKED";
    readonly scope: ManagedAccountAccessScope;
    readonly now: Date;
  }): Promise<AccountUpdateResult>;
  updateProfile(actorId: string, displayName: string): Promise<AccountUpdateResult>;
  updateUsername(
    actorId: string,
    username: string,
    normalizedUsername: string,
    now: Date,
  ): Promise<AccountUpdateResult>;
  updatePassword(actorId: string, passwordHash: string, now: Date): Promise<AccountUpdateResult>;
  countRecentReauthFailures(actorId: string, since: Date): Promise<number>;
  recordFailedReauth(actorId: string, now: Date): Promise<void>;
  logoutAll(actorId: string, now: Date): Promise<void>;
  createProfileChangeRequest(
    actorId: string,
    tenantId: string,
    displayName: string,
    now: Date,
  ): Promise<{ readonly result: AccountUpdateResult; readonly request?: ProfileChangeRecord }>;
  listProfileChangeRequests(tenantId: string,campusIds?: readonly string[]): Promise<readonly ProfileChangeRecord[]>;
  reviewProfileChangeRequest(input: {
    readonly requestId: string;
    readonly tenantId: string;
    readonly campusIds?: readonly string[];
    readonly reviewerId: string;
    readonly expectedVersion: number;
    readonly approved: boolean;
    readonly now: Date;
  }): Promise<AccountUpdateResult>;
}

interface MemoryAccount {
  actorId: string;
  username: string;
  normalizedUsername: string;
  passwordHash: string;
  displayName: string;
  memberships: readonly TrustedMembership[];
  accountStatus: AccountCenterRecord["account_status"];
  staffStartDate?: { tenantId: string; date: string | null };
}

interface ManagedAccountAuditEvent {
  readonly actor_id: string;
  readonly subject_id: string;
  readonly tenant_id: string;
  readonly role: ManagedAccountRole;
  readonly action: "CREATED" | "SUSPENDED" | "RESTORED" | "REVOKED";
  readonly created_at: Date;
}

interface MemorySecurityEvent {
  readonly actorId: string;
  readonly eventType: string;
  readonly outcome: string;
  readonly createdAt: Date;
}

interface MemoryProfileChange extends ProfileChangeRecord {
  readonly actorId: string;
  readonly created: Date;
  status: ProfileChangeRecord["status"];
  version: number;
  reviewedAt?: string;
}

function profileRecord(value: MemoryProfileChange): ProfileChangeRecord {
  return {
    id: value.id,
    actor_id: value.actor_id,
    display_name: value.display_name,
    tenant_id: value.tenant_id,
    status: value.status,
    version: value.version,
    created_at: value.created_at,
    ...(value.reviewedAt === undefined ? {} : { reviewed_at: value.reviewedAt }),
  };
}

function canManageMembership(memberships: readonly TrustedMembership[], tenantId: string): boolean {
  return memberships.some(
    (membership) =>
      membership.tenant_id === tenantId &&
      membership.status === "ACTIVE" &&
      membership.capabilities.includes("memberships:manage"),
  );
}

function isOrganizationMember(memberships: readonly TrustedMembership[], tenantId: string): boolean {
  return memberships.some(
    (membership) => membership.tenant_id === tenantId && membership.status === "ACTIVE",
  );
}

function canRequestOrganizationNameChange(
  memberships: readonly TrustedMembership[],
  tenantId: string,
): boolean {
  return memberships.some(
    (membership) =>
      membership.tenant_id === tenantId &&
      membership.status === "ACTIVE" &&
      (membership.capabilities.includes("care:write") ||
        membership.capabilities.includes("daily:create") ||
        membership.capabilities.includes("memberships:manage")),
  );
}

const ROLE_CAPABILITIES: Readonly<Record<ManagedAccountRole, readonly IdentityCapability[]>> = {
  GUARDIAN: ["identity:read", "memberships:read", "binding:apply", "binding:read", "care:read", "leave:read", "leave:apply", "attendance:read", "learning:summary"],
  STAFF: ["supply:read", "supply:create", "supply:submit", "supply:claim", "identity:read", "memberships:read", "care:read", "care:write", "daily:read", "daily:create", "daily:submit", "attendance:write", "leave:read", "leave:review", "feedback:read", "feedback:create", "feedback:submit", "task:read", "task:claim", "task:start", "task:complete", "library:read"],
  INSTITUTION_ADMIN: ["supply:read", "supply:review", "identity:read", "memberships:read", "memberships:manage", "content:write", "content:publish", "binding:review", "care:review", "care:publish", "daily:read", "daily:review", "feedback:read", "feedback:review", "feedback:publish", "fees:manage", "learning:institution-setting", "library:manage", "notice:review", "notice:publish", "attendance:review", "leave:review", "students:transfer:review", "task:read", "task:assign", "task:check"],
};

export function managedAccountCapabilities(role: ManagedAccountRole): readonly IdentityCapability[] {
  return ROLE_CAPABILITIES[role];
}

export function managedAccountRoleFromMembership(
  membership: Pick<TrustedMembership, "capabilities">,
): ManagedAccountRole | undefined {
  if (membership.capabilities.includes("memberships:manage")) return "INSTITUTION_ADMIN";
  if (
    membership.capabilities.includes("binding:apply") ||
    membership.capabilities.includes("learning:summary") ||
    membership.capabilities.includes("leave:apply")
  ) return "GUARDIAN";
  if (
    membership.capabilities.includes("care:write") ||
    membership.capabilities.includes("daily:create")
  ) return "STAFF";
  return undefined;
}

function withinCampusScope(
  target: readonly string[],
  manager: readonly string[],
): boolean {
  if (manager.length === 0) return true;
  return target.length > 0 && target.every((campusId) => manager.includes(campusId));
}

function validManagerScope(
  account: MemoryAccount | undefined,
  scope: ManagedAccountAccessScope,
): boolean {
  return account?.accountStatus === "ACTIVE" && scope.capabilities.includes("memberships:manage") &&
    account.memberships.some((membership) => membership.tenant_id === scope.tenant_id &&
      membership.status === "ACTIVE" && membership.capabilities.includes("memberships:manage") &&
      JSON.stringify([...membership.campus_ids].sort()) === JSON.stringify([...scope.campus_ids].sort()));
}

function accountRecord(account: MemoryAccount, tenantId: string): ManagedAccountRecord | undefined {
  const membership = account.memberships.find((item) => item.tenant_id === tenantId && item.status === "ACTIVE");
  const role = membership && managedAccountRoleFromMembership(membership);
  return role ? {
    actor_id: account.actorId,
    username: account.username,
    display_name: account.displayName,
    account_status: account.accountStatus,
    role,
  } : undefined;
}

export class InMemoryInviteAccountStore implements InviteAccountStore {
  private readonly accountsByActorId = new Map<string, MemoryAccount>();
  private readonly actorIdByUsername = new Map<string, string>();
  private readonly events: MemorySecurityEvent[] = [];
  private readonly managedAccountAuditEvents: ManagedAccountAuditEvent[] = [];
  private readonly profileChanges = new Map<string, MemoryProfileChange>();

  public constructor(private readonly sessions?: InviteSessionStore) {}

  public async initialize(accounts: readonly InviteAccountConfiguration[]): Promise<void> {
    for (const account of accounts) {
      const actorId = account.identity.actor_id;
      const existing = this.accountsByActorId.get(actorId);
      if (existing) continue;
      const normalizedUsername = account.username.toLowerCase();
      const owner = this.actorIdByUsername.get(normalizedUsername);
      if (owner !== undefined && owner !== actorId) {
        throw new Error("Invite account initialization conflicts with an existing username.");
      }
      const record: MemoryAccount = {
        actorId,
        username: account.username,
        normalizedUsername,
        passwordHash: account.password_hash,
        displayName: account.identity.display_name,
        memberships: account.memberships,
        accountStatus: "ACTIVE",
      };
      this.accountsByActorId.set(actorId, record);
      this.actorIdByUsername.set(normalizedUsername, actorId);
    }
  }

  public async findByActorId(actorId: string): Promise<StoredInviteAccount | undefined> {
    const account = this.accountsByActorId.get(actorId);
    return account === undefined ? undefined : this.toStored(account);
  }

  public async readStaffStartDate(actorId: string, tenantId: string) {
    const account = this.accountsByActorId.get(actorId);
    const staffDate = account?.staffStartDate;
    if (account?.accountStatus === "ACTIVE" && staffDate?.tenantId === tenantId &&
      account.memberships.some(membership => membership.tenant_id === tenantId && membership.status === "ACTIVE"))
      return staffDate.date;
  }

  public async findByUsername(normalizedUsername: string): Promise<StoredInviteAccount | undefined> {
    const actorId = this.actorIdByUsername.get(normalizedUsername);
    return actorId === undefined ? undefined : this.findByActorId(actorId);
  }

  public async listManagedAccounts(scope: ManagedAccountAccessScope): Promise<readonly ManagedAccountRecord[]> {
    const manager = this.accountsByActorId.get(scope.actor_id);
    if (!validManagerScope(manager, scope)) return [];
    return [...this.accountsByActorId.values()]
      .filter((account) => account.accountStatus !== "REVOKED" && account.memberships.some((membership) =>
        membership.tenant_id === scope.tenant_id && membership.status === "ACTIVE" &&
        withinCampusScope(membership.campus_ids, scope.campus_ids)))
      .map((account) => accountRecord(account, scope.tenant_id))
      .filter((account): account is ManagedAccountRecord => account !== undefined)
      .sort((left, right) => left.username.localeCompare(right.username));
  }

  public async createManagedAccount(input: {
    readonly actor_id: string;
    readonly username: string;
    readonly normalized_username: string;
    readonly display_name: string;
    readonly password_hash: string;
    readonly campus_id?: string | undefined;
    readonly class_refs?: ManagedAccountAssignment["class_refs"];
    readonly guardian?: ManagedAccountAssignment["guardian"];
    readonly staff_start_date?: ManagedAccountAssignment["staff_start_date"];
    readonly role: ManagedAccountRole;
    readonly scope: ManagedAccountAccessScope;
    readonly now: Date;
  }): Promise<{ readonly result: AccountUpdateResult; readonly account?: ManagedAccountRecord }> {
    const manager = this.accountsByActorId.get(input.scope.actor_id);
    if (!validManagerScope(manager, input.scope)) return { result: { ok: false, reason: "FORBIDDEN_SCOPE" } };
    if (this.actorIdByUsername.has(input.normalized_username)) return { result: { ok: false, reason: "USERNAME_TAKEN" } };
    const membership: TrustedMembership = {
      tenant_id: input.scope.tenant_id,
      campus_ids: input.campus_id ? [input.campus_id] : [...input.scope.campus_ids],
      status: "ACTIVE",
      capabilities: managedAccountCapabilities(input.role),
    };
    const account: MemoryAccount = {
      actorId: input.actor_id,
      username: input.username,
      normalizedUsername: input.normalized_username,
      passwordHash: input.password_hash,
      displayName: input.display_name,
      memberships: [membership],
      accountStatus: "ACTIVE",
      ...(input.role === "STAFF" ? { staffStartDate: { tenantId: input.scope.tenant_id, date: input.staff_start_date ?? null } } : {}),
    };
    if (this.accountsByActorId.has(account.actorId)) return { result: { ok: false, reason: "ACCOUNT_NOT_FOUND" } };
    this.accountsByActorId.set(account.actorId, account);
    this.actorIdByUsername.set(account.normalizedUsername, account.actorId);
    this.managedAccountAuditEvents.push({ actor_id: input.scope.actor_id, subject_id: account.actorId, tenant_id: input.scope.tenant_id, role: input.role, action: "CREATED", created_at: input.now });
    return {
      result: { ok: true },
      account: {
        actor_id: account.actorId,
        username: account.username,
        display_name: account.displayName,
        account_status: account.accountStatus,
        role: input.role,
      },
    };
  }

  public async updateManagedAccountStatus(input: {
    readonly target_actor_id: string;
    readonly status: "ACTIVE" | "SUSPENDED" | "REVOKED";
    readonly scope: ManagedAccountAccessScope;
    readonly now: Date;
  }): Promise<AccountUpdateResult> {
    const manager = this.accountsByActorId.get(input.scope.actor_id);
    const target = this.accountsByActorId.get(input.target_actor_id);
    if (!validManagerScope(manager, input.scope)) return { ok: false, reason: "FORBIDDEN_SCOPE" };
    if (!target || target.accountStatus === "REVOKED") return { ok: false, reason: "ACCOUNT_NOT_FOUND" };
    if (input.status !== "ACTIVE" && input.target_actor_id === input.scope.actor_id) return { ok: false, reason: "CANNOT_DISABLE_SELF" };
    const targetMembership = target.memberships.find((membership) => membership.tenant_id === input.scope.tenant_id && membership.status === "ACTIVE");
    if (!targetMembership || !withinCampusScope(targetMembership.campus_ids, input.scope.campus_ids)) return { ok: false, reason: "FORBIDDEN_SCOPE" };
    if (input.status !== "ACTIVE") {
      if (target.memberships.some((membership) => (membership.status === "ACTIVE" || membership.status === "SUSPENDED") &&
        (membership.tenant_id !== input.scope.tenant_id || !withinCampusScope(membership.campus_ids, input.scope.campus_ids)))) {
        return { ok: false, reason: "ACCOUNT_SCOPE_CONFLICT" };
      }
      const targetRole = managedAccountRoleFromMembership(targetMembership);
      if (targetRole === "INSTITUTION_ADMIN") {
        const otherAdmins = [...this.accountsByActorId.values()].filter((account) => account.actorId !== target.actorId &&
          account.accountStatus === "ACTIVE" && account.memberships.some((membership) => membership.tenant_id === input.scope.tenant_id &&
            membership.status === "ACTIVE" && managedAccountRoleFromMembership(membership) === "INSTITUTION_ADMIN"));
        if (otherAdmins.length === 0) return { ok: false, reason: "LAST_ADMIN_REQUIRED" };
      }
      target.accountStatus = input.status;
      await this.sessions?.deleteByActor?.(target.actorId);
    } else {
      if (target.accountStatus !== "SUSPENDED") return { ok: false, reason: "ACCOUNT_NOT_FOUND" };
      target.accountStatus = "ACTIVE";
    }
    this.managedAccountAuditEvents.push({ actor_id: input.scope.actor_id, subject_id: target.actorId, tenant_id: input.scope.tenant_id,
      role: managedAccountRoleFromMembership(targetMembership) ?? "STAFF", action: input.status === "ACTIVE" ? "RESTORED" : input.status, created_at: input.now });
    return { ok: true };
  }

  public getManagedAccountAuditEvents(): readonly ManagedAccountAuditEvent[] {
    return this.managedAccountAuditEvents.map((event) => ({ ...event }));
  }

  public async updateProfile(actorId: string, displayName: string): Promise<AccountUpdateResult> {
    const account = this.accountsByActorId.get(actorId);
    if (!account) return { ok: false, reason: "ACCOUNT_NOT_FOUND" };
    account.displayName = displayName;
    this.recordEvent(actorId, "PROFILE_UPDATED", "SUCCESS", new Date());
    return { ok: true };
  }

  public async updateUsername(
    actorId: string,
    username: string,
    normalizedUsername: string,
    now: Date,
  ): Promise<AccountUpdateResult> {
    const account = this.accountsByActorId.get(actorId);
    if (!account) return { ok: false, reason: "ACCOUNT_NOT_FOUND" };
    const owner = this.actorIdByUsername.get(normalizedUsername);
    if (owner !== undefined && owner !== actorId) {
      return { ok: false, reason: "USERNAME_TAKEN" };
    }
    this.actorIdByUsername.delete(account.normalizedUsername);
    account.username = username;
    account.normalizedUsername = normalizedUsername;
    this.actorIdByUsername.set(normalizedUsername, actorId);
    await this.sessions?.deleteByActor?.(actorId);
    this.recordEvent(actorId, "USERNAME_UPDATED", "SUCCESS", now);
    return { ok: true };
  }

  public async updatePassword(
    actorId: string,
    passwordHash: string,
    now: Date,
  ): Promise<AccountUpdateResult> {
    const account = this.accountsByActorId.get(actorId);
    if (!account) return { ok: false, reason: "ACCOUNT_NOT_FOUND" };
    account.passwordHash = passwordHash;
    await this.sessions?.deleteByActor?.(actorId);
    this.recordEvent(actorId, "PASSWORD_UPDATED", "SUCCESS", now);
    return { ok: true };
  }

  public async countRecentReauthFailures(actorId: string, since: Date): Promise<number> {
    return this.events.filter(
      (event) =>
        event.actorId === actorId &&
        event.eventType === "CREDENTIAL_REAUTH_FAILED" &&
        event.createdAt >= since,
    ).length;
  }

  public async recordFailedReauth(actorId: string, now: Date): Promise<void> {
    this.recordEvent(actorId, "CREDENTIAL_REAUTH_FAILED", "FAILED", now);
  }

  public async logoutAll(actorId: string, now: Date): Promise<void> {
    await this.sessions?.deleteByActor?.(actorId);
    this.recordEvent(actorId, "LOGOUT_ALL", "SUCCESS", now);
  }

  public async createProfileChangeRequest(
    actorId: string,
    tenantId: string,
    displayName: string,
    now: Date,
  ): Promise<{ readonly result: AccountUpdateResult; readonly request?: ProfileChangeRecord }> {
    const account = this.accountsByActorId.get(actorId);
    if (!account) return { result: { ok: false, reason: "ACCOUNT_NOT_FOUND" } };
    if (!canRequestOrganizationNameChange(account.memberships, tenantId)) {
      return { result: { ok: false, reason: "FORBIDDEN_SCOPE" } };
    }
    if (
      [...this.profileChanges.values()].some(
        (request) =>
          request.actor_id === actorId &&
          request.tenant_id === tenantId &&
          request.status === "PENDING",
      )
    ) {
      return { result: { ok: false, reason: "PROFILE_CHANGE_PENDING" } };
    }
    const request: MemoryProfileChange = {
      id: crypto.randomUUID(),
      actorId,
      actor_id: actorId,
      display_name: displayName,
      tenant_id: tenantId,
      status: "PENDING",
      version: 1,
      created: now,
      created_at: now.toISOString(),
    };
    this.profileChanges.set(request.id, request);
    this.recordEvent(actorId, "PROFILE_CHANGE_REQUESTED", "SUCCESS", now);
    return { result: { ok: true }, request: profileRecord(request) };
  }

  public async listProfileChangeRequests(tenantId: string,campusIds?: readonly string[]): Promise<readonly ProfileChangeRecord[]> {
    return [...this.profileChanges.values()]
      .filter((request) => request.tenant_id === tenantId && request.status === "PENDING" && (campusIds===undefined || Boolean(this.accountsByActorId.get(request.actorId)?.memberships.some(m=>m.tenant_id===tenantId&&m.status==="ACTIVE"&&m.campus_ids.some(id=>campusIds.includes(id))))))
      .sort((left, right) => left.created.getTime() - right.created.getTime())
      .map(profileRecord);
  }

  public async reviewProfileChangeRequest(input: {
    readonly requestId: string;
    readonly tenantId: string;
    readonly campusIds?: readonly string[];
    readonly reviewerId: string;
    readonly expectedVersion: number;
    readonly approved: boolean;
    readonly now: Date;
  }): Promise<AccountUpdateResult> {
    const reviewer = this.accountsByActorId.get(input.reviewerId);
    if (!reviewer || !canManageMembership(reviewer.memberships, input.tenantId)) {
      return { ok: false, reason: "FORBIDDEN_SCOPE" };
    }
    const request = this.profileChanges.get(input.requestId);
    if (!request || request.tenant_id !== input.tenantId || (input.campusIds!==undefined && !this.accountsByActorId.get(request.actorId)?.memberships.some(m=>m.tenant_id===input.tenantId&&m.status==="ACTIVE"&&m.campus_ids.some(id=>input.campusIds!.includes(id))))) {
      return { ok: false, reason: "PROFILE_CHANGE_NOT_FOUND" };
    }
    if (request.status !== "PENDING" || request.version !== input.expectedVersion) {
      return { ok: false, reason: "PROFILE_CHANGE_CONFLICT" };
    }
    const target = this.accountsByActorId.get(request.actorId);
    if (!target || !isOrganizationMember(target.memberships, input.tenantId)) {
      return { ok: false, reason: "FORBIDDEN_SCOPE" };
    }
    request.status = input.approved ? "APPROVED" : "REJECTED";
    request.version += 1;
    request.reviewedAt = input.now.toISOString();
    if (input.approved) {
      target.displayName = request.display_name;
      this.recordEvent(target.actorId, "PROFILE_UPDATED", "SUCCESS", input.now);
    }
    this.recordEvent(input.reviewerId, "PROFILE_CHANGE_REVIEWED", "SUCCESS", input.now);
    return { ok: true };
  }

  private toStored(account: MemoryAccount): StoredInviteAccount {
    return {
      actor_id: account.actorId,
      username: account.username,
      normalized_username: account.normalizedUsername,
      password_hash: account.passwordHash,
      display_name: account.displayName,
      account_status: account.accountStatus,
      memberships: account.memberships,
    };
  }

  private recordEvent(actorId: string, eventType: string, outcome: string, createdAt: Date): void {
    this.events.push({ actorId, eventType, outcome, createdAt });
  }
}
