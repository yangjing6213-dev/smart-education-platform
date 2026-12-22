import { isStaffStartDate } from "@student-care/contracts";
import { createHash, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import {
  isRecord,
  isTrustedIdentity,
  isTrustedMembership,
  type TrustedAuthResult,
  type TrustedMembership,
} from "@student-care/auth";
import type {
  AccountCenterRecord,
  AccountUpdateResult,
  ApiHttpRequest,
  InviteAuthOperations,
  InviteLoginResult,
  ManagedAccountAccessScope,
  ManagedAccountDetailResult,
  ManagedAccountEditCommand,
  ManagedAccountEditResult,
  ManagedAccountCreateInput,
  ManagedAccountRecord,
  ManagedAccountStatusInput,
  ProfileChangeRecord,
} from "./api-tokens.js";
import {
  InMemoryInviteAccountStore,
  type InviteAccountStore,
} from "./invite-account.store.js";
import { InMemoryInviteSessionStore, type InviteSessionStore } from "./invite-session-store.js";

const PASSWORD_HASH_ALGORITHM = "scrypt";
const SCRYPT_COST = 16_384;
const SCRYPT_BLOCK_SIZE = 8;
const SCRYPT_PARALLELISM = 1;
const PASSWORD_KEY_BYTES = 64;
const SESSION_LIFETIME_MS = 8 * 60 * 60 * 1000;
const DUMMY_SALT = Buffer.from("invite-auth-dummy-salt", "utf8");
const OWNER_CAPABILITIES = [
  "health:review", "health:supplement", "health:publish", "health:revoke",
  "notice:revoke", "task:cancel", "library:summary", "students:transfer:request", "feedback:read",
] as const;

export interface PersistedAccountOwner {
  readonly tenant_id: string;
  readonly actor_id: string;
}

export interface InviteAccountConfiguration {
  readonly username: string;
  readonly password_hash: string;
  readonly identity: { readonly actor_id: string; readonly display_name: string };
  readonly memberships: readonly TrustedMembership[];
  readonly binding_student_ids?: readonly string[];
}

interface PasswordHashParts {
  readonly salt: Buffer;
  readonly derivedKey: Buffer;
}

function derivePasswordKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      PASSWORD_KEY_BYTES,
      {
        N: SCRYPT_COST,
        r: SCRYPT_BLOCK_SIZE,
        p: SCRYPT_PARALLELISM,
        maxmem: 64 * 1024 * 1024,
      },
      (error, key) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(Buffer.from(key));
      },
    );
  });
}

function parsePasswordHash(value: string): PasswordHashParts | undefined {
  const parts = value.split("$");
  if (
    parts.length !== 6 ||
    parts[0] !== PASSWORD_HASH_ALGORITHM ||
    parts[1] !== String(SCRYPT_COST) ||
    parts[2] !== String(SCRYPT_BLOCK_SIZE) ||
    parts[3] !== String(SCRYPT_PARALLELISM) ||
    !/^[A-Za-z0-9_-]+$/.test(parts[4] ?? "") ||
    !/^[A-Za-z0-9_-]+$/.test(parts[5] ?? "")
  ) {
    return undefined;
  }
  const salt = Buffer.from(parts[4] ?? "", "base64url");
  const derivedKey = Buffer.from(parts[5] ?? "", "base64url");
  if (salt.length !== 16 || derivedKey.length !== PASSWORD_KEY_BYTES) return undefined;
  return { salt, derivedKey };
}

function normalizedUsername(value: string): string | undefined {
  const trimmed = value.trim();
  // PostgreSQL text represents Unicode scalar values other than NUL.
  if (!trimmed || (trimmed.includes(String.fromCharCode(0)) || /[\uD800-\uDFFF]/u.test(trimmed))) return undefined;
  return trimmed.toLowerCase();
}

function allowedNewUsername(value: string): string | undefined {
  const trimmed = value.trim();
  return [...trimmed].length >= 6 && normalizedUsername(trimmed) !== undefined ? trimmed : undefined;
}

function validNewPassword(password: string): boolean {
  return /[A-Za-z]/.test(password) && /[0-9]/.test(password);
}

async function passwordMatches(password: string, passwordHash: string): Promise<boolean> {
  const parts = parsePasswordHash(passwordHash);
  if (parts === undefined) return false;
  const candidate = await derivePasswordKey(password, parts.salt);
  return timingSafeEqual(candidate, parts.derivedKey);
}

function cleanDisplayName(value: string): string | undefined {
  const cleaned = value.trim();
  return cleaned.length > 0 && cleaned.length <= 80 ? cleaned : undefined;
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function validAccountConfiguration(value: unknown): value is InviteAccountConfiguration {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, [
      "username",
      "password_hash",
      "identity",
      "memberships",
      "binding_student_ids",
    ]) ||
    (value.binding_student_ids !== undefined &&
      (!Array.isArray(value.binding_student_ids) ||
        value.binding_student_ids.length > 100 ||
        !value.binding_student_ids.every(
          (id) =>
            typeof id === "string" &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id),
        ) ||
        new Set(value.binding_student_ids.map((id) => id.toLowerCase())).size !==
          value.binding_student_ids.length)) ||
    typeof value.username !== "string" ||
    normalizedUsername(value.username) !== value.username ||
    typeof value.password_hash !== "string" ||
    parsePasswordHash(value.password_hash) === undefined ||
    !isRecord(value.identity) ||
    !hasOnlyKeys(value.identity, ["actor_id", "display_name"]) ||
    !isTrustedIdentity(value.identity) ||
    !Array.isArray(value.memberships) ||
    value.memberships.length === 0 ||
    value.memberships.length > 20 ||
    !value.memberships.every(
      (membership) =>
        isRecord(membership) &&
        hasOnlyKeys(membership, ["tenant_id", "campus_ids", "status", "capabilities"]) &&
        isTrustedMembership(membership),
    )
  ) {
    return false;
  }
  return value.memberships.some((membership) => membership.status === "ACTIVE");
}

function validatedAccounts(values: readonly unknown[]): readonly InviteAccountConfiguration[] {
  if (values.length > 100 || !values.every(validAccountConfiguration)) {
    throw new Error("Invite account configuration is invalid.");
  }
  const usernames = new Set<string>();
  const actorIds = new Set<string>();
  for (const account of values) {
    if (usernames.has(account.username) || actorIds.has(account.identity.actor_id)) {
      throw new Error("Invite account configuration is invalid.");
    }
    usernames.add(account.username);
    actorIds.add(account.identity.actor_id);
  }
  return values.map((account) => ({
    username: account.username,
    password_hash: account.password_hash,
    identity: { ...account.identity },
    ...(account.binding_student_ids === undefined
      ? {}
      : { binding_student_ids: [...account.binding_student_ids] }),
    memberships: account.memberships.map((membership) => ({
      tenant_id: membership.tenant_id,
      campus_ids: [...membership.campus_ids],
      status: membership.status,
      capabilities: [...membership.capabilities],
    })),
  }));
}

export function parseInviteAccountsJson(
  value: string | undefined,
): readonly InviteAccountConfiguration[] {
  if (value === undefined || value.trim().length === 0) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) throw new Error("Invalid format.");
    return validatedAccounts(parsed);
  } catch {
    throw new Error("Invite account configuration is invalid.");
  }
}

export async function createInvitePasswordHash(password: string): Promise<string> {
  if (!password) throw new Error("Invite passwords must not be empty.");
  const salt = randomBytes(16);
  const derivedKey = await derivePasswordKey(password, salt);
  return [
    PASSWORD_HASH_ALGORITHM,
    String(SCRYPT_COST),
    String(SCRYPT_BLOCK_SIZE),
    String(SCRYPT_PARALLELISM),
    salt.toString("base64url"),
    derivedKey.toString("base64url"),
  ].join("$");
}

export function loginInput(value: unknown): { username: string; password: string } | undefined {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => key !== "username" && key !== "password")
  ) {
    return undefined;
  }
  const input = value as Record<string, unknown>;
  if (
    typeof input.username !== "string" ||
    !input.username.trim() ||
    typeof input.password !== "string" ||
    !input.password
  ) {
    return undefined;
  }
  return { username: input.username, password: input.password };
}

export class InviteAuthService implements InviteAuthOperations {
  private readonly accountsByActorId: ReadonlyMap<string, InviteAccountConfiguration>;
  private readonly accountStore: InviteAccountStore;
  private initialization: Promise<void> | undefined;

  public constructor(
    accounts: readonly InviteAccountConfiguration[],
    private readonly now: () => Date = () => new Date(),
    private readonly sessions: InviteSessionStore = new InMemoryInviteSessionStore(),
    accountStore?: InviteAccountStore,
    private readonly owner?: PersistedAccountOwner,
    private readonly globalAccountMode = false,
  ) {
    const validated = validatedAccounts(accounts);
    this.accountsByActorId = new Map(
      validated.map((account) => [account.identity.actor_id, account]),
    );
    this.accountStore = accountStore ?? new InMemoryInviteAccountStore(this.sessions);
  }

  public login(username: string, password: string): Promise<InviteLoginResult> {
    return this.signIn(username, password);
  }

  public loginPlatformOwner(
    username: string,
    password: string,
    isOwner: (actorId: string) => Promise<boolean>,
  ): Promise<InviteLoginResult> {
    return this.signIn(username, password, isOwner);
  }

  private async signIn(
    username: string,
    password: string,
    isOwner?: (actorId: string) => Promise<boolean>,
  ): Promise<InviteLoginResult> {
    const platformOwner = isOwner !== undefined;
    if (this.accountsByActorId.size === 0 && !this.owner && !this.globalAccountMode) return { ok: false, reason: "AUTH_NOT_CONFIGURED" };
    await this.ensureInitialized();

    const normalized = normalizedUsername(username);
    const stored = normalized === undefined ? undefined : await this.accountStore.findByUsername(normalized);
    if (
      stored === undefined ||
      (!platformOwner && !this.globalAccountMode && stored.memberships.length === 0) ||
      stored.account_status !== "ACTIVE"
    ) {
      await derivePasswordKey(password, DUMMY_SALT);
      return { ok: false, reason: "INVALID_CREDENTIALS" };
    }

    if (!(await passwordMatches(password, stored.password_hash)) || (isOwner && !(await isOwner(stored.actor_id)))) {
      return { ok: false, reason: "INVALID_CREDENTIALS" };
    }

    const now = this.now().getTime();
    await this.sessions.deleteExpired(new Date(now));
    const expiresAt = now + SESSION_LIFETIME_MS;
    const accessToken = randomBytes(32).toString("base64url");
    const created = await this.sessions.create({
      tokenHash: this.hashToken(accessToken, platformOwner),
      actorId: stored.actor_id,
      expiresAt: new Date(expiresAt),
    });
    if (!created) return { ok: false, reason: "INVALID_CREDENTIALS" };
    return {
      ok: true,
      access_token: accessToken,
      expires_at: new Date(expiresAt).toISOString(),
    };
  }

  public getTrustedAuthResult(request: ApiHttpRequest): Promise<TrustedAuthResult | undefined> {
    return this.trustedSession(request, false);
  }

  public getTrustedPlatformOwnerAuthResult(
    request: ApiHttpRequest,
  ): Promise<TrustedAuthResult | undefined> {
    return this.trustedSession(request, true);
  }

  private async trustedSession(
    request: ApiHttpRequest,
    platformOwner: boolean,
  ): Promise<TrustedAuthResult | undefined> {
    const token = this.readBearerToken(request);
    if (token === undefined) return undefined;
    const tokenHash = this.hashToken(token, platformOwner);
    if (!this.accountsByActorId.size && !this.owner && !this.globalAccountMode) {
      await this.sessions.delete(tokenHash);
      return undefined;
    }
    await this.ensureInitialized();
    const session = await this.sessions.find(tokenHash);
    if (session === undefined) return undefined;

    const now = this.now();
    if (session.expiresAt <= now) {
      await this.sessions.delete(tokenHash);
      return undefined;
    }
    const stored = await this.accountStore.findByActorId(session.actorId);
    // Static invitation settings must never resurrect a removed membership.
    const memberships = stored?.memberships;
    if (stored === undefined || memberships === undefined || (!platformOwner && !this.globalAccountMode && memberships.length === 0) || stored.account_status !== "ACTIVE") {
      await this.sessions.delete(tokenHash);
      return undefined;
    }
    return {
      trusted: true,
      session: {
        trusted: true,
        status: "ACTIVE",
        actor_id: session.actorId,
        expires_at: session.expiresAt.toISOString(),
      },
      identity: { actor_id: session.actorId, display_name: stored.display_name },
      memberships: platformOwner ? [] : memberships.map((membership) =>
        this.owner?.actor_id === session.actorId && this.owner.tenant_id === membership.tenant_id &&
        membership.status === "ACTIVE" && membership.capabilities.includes("memberships:manage")
          ? { ...membership, capabilities: [...new Set([...membership.capabilities, ...OWNER_CAPABILITIES])] }
          : membership),
    };
  }

  public async logout(request: ApiHttpRequest): Promise<void> {
    const token = this.readBearerToken(request);
    if (token !== undefined) await this.sessions.delete(this.hashToken(token));
  }

  public async logoutPlatformOwner(request: ApiHttpRequest): Promise<void> {
    const token = this.readBearerToken(request);
    if (token !== undefined) await this.sessions.delete(this.hashToken(token, true));
  }

  public async logoutAll(request: ApiHttpRequest): Promise<void> {
    await this.ensureInitialized();
    const token = this.readBearerToken(request);
    if (token === undefined) return;
    const session = await this.sessions.find(this.hashToken(token));
    if (session === undefined || session.expiresAt <= this.now()) return;
    await this.accountStore.logoutAll(session.actorId, this.now());
  }

  public async getAccount(actorId: string, tenantId?: string): Promise<AccountCenterRecord | undefined> {
    await this.ensureInitialized();
    const account = await this.accountStore.findByActorId(actorId);
    if (account === undefined) return undefined;
    const startDate = tenantId ? await this.accountStore.readStaffStartDate?.(actorId, tenantId) : undefined;
    return {
      actor_id: account.actor_id,
      username: account.username,
      display_name: account.display_name,
      account_status: account.account_status,
      ...(startDate === undefined ? {} : { staff_start_date: startDate }),
    };
  }

  public async updateProfile(actorId: string, displayName: string): Promise<AccountUpdateResult> {
    await this.ensureInitialized();
    const cleaned = cleanDisplayName(displayName);
    if (cleaned === undefined) return { ok: false, reason: "PROFILE_INVALID" };
    return this.accountStore.updateProfile(actorId, cleaned);
  }

  public async changeUsername(
    actorId: string,
    currentPassword: string,
    newUsername: string,
  ): Promise<AccountUpdateResult> {
    await this.ensureInitialized();
    const username = allowedNewUsername(newUsername);
    if (username === undefined) return { ok: false, reason: "USERNAME_INVALID" };
    const verified = await this.verifyCurrentPassword(actorId, currentPassword);
    if (!verified.ok) return verified;
    return this.accountStore.updateUsername(actorId, username, username.toLowerCase(), this.now());
  }

  public async changePassword(
    actorId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<AccountUpdateResult> {
    await this.ensureInitialized();
    if (!validNewPassword(newPassword)) {
      return { ok: false, reason: "PASSWORD_INVALID" };
    }
    const verified = await this.verifyCurrentPassword(actorId, currentPassword);
    if (!verified.ok) return verified;
    const passwordHash = await createInvitePasswordHash(newPassword);
    return this.accountStore.updatePassword(actorId, passwordHash, this.now());
  }

  public async listManagedAccounts(
    scope: ManagedAccountAccessScope,
  ): Promise<readonly ManagedAccountRecord[]> {
    await this.ensureInitialized();
    if (!this.canManageAccounts(scope)) return [];
    return this.accountStore.listManagedAccounts(scope);
  }

  public async createManagedAccount(input: ManagedAccountCreateInput): Promise<{
    readonly result: AccountUpdateResult;
    readonly account?: ManagedAccountRecord;
  }> {
    await this.ensureInitialized();
    if (!this.canManageAccounts(input.scope)) {
      return { result: { ok: false, reason: "FORBIDDEN_SCOPE" } };
    }
    const username = allowedNewUsername(input.username);
    if (username === undefined) return { result: { ok: false, reason: "USERNAME_INVALID" } };
    const displayName = cleanDisplayName(input.display_name);
    if (displayName === undefined) return { result: { ok: false, reason: "PROFILE_INVALID" } };
    if (!validNewPassword(input.password)) {
      return { result: { ok: false, reason: "PASSWORD_INVALID" } };
    }
    if (!("GUARDIAN" === input.role || "STAFF" === input.role || "INSTITUTION_ADMIN" === input.role)) {
      return { result: { ok: false, reason: "MANAGED_ACCOUNT_ROLE_INVALID" } };
    }
    if (input.staff_start_date !== undefined && (input.role !== "STAFF" || !isStaffStartDate(input.staff_start_date)))
      return { result: { ok: false, reason: "PROFILE_INVALID" } };
    const passwordHash = await createInvitePasswordHash(input.password);
    const result = await this.accountStore.createManagedAccount({
      actor_id: randomUUID(),
      username,
      normalized_username: username.toLowerCase(),
      display_name: displayName,
      password_hash: passwordHash,
      role: input.role,
      campus_id: input.campus_id,
      class_refs: input.class_refs,
      guardian: input.guardian,
      staff_start_date: input.staff_start_date,
      scope: input.scope,
      now: this.now(),
    });
    return result;
  }

  public async updateManagedAccountStatus(input: ManagedAccountStatusInput): Promise<AccountUpdateResult> {
    await this.ensureInitialized();
    if (!this.canManageAccounts(input.scope)) return { ok: false, reason: "FORBIDDEN_SCOPE" };
    if (this.owner && input.scope.tenant_id === this.owner.tenant_id && input.target_actor_id === this.owner.actor_id && input.status !== "ACTIVE") {
      return { ok: false, reason: "CANNOT_DISABLE_SELF" };
    }
    return this.accountStore.updateManagedAccountStatus({ ...input, now: this.now() });
  }

  public async getManagedAccount(scope: ManagedAccountAccessScope, targetActorId: string): Promise<ManagedAccountDetailResult> {
    await this.ensureInitialized();
    if (!this.canManageAccounts(scope)) return { result: { ok: false, reason: "FORBIDDEN_SCOPE" } };
    if (targetActorId === scope.actor_id || (scope.tenant_id === this.owner?.tenant_id && targetActorId === this.owner.actor_id)) return { result: { ok: false, reason: "CANNOT_EDIT_SELF" } };
    return this.accountStore.getManagedAccount?.(scope, targetActorId) ?? { result: { ok: false, reason: "ACCOUNT_EDIT_UNAVAILABLE" } };
  }

  public async editManagedAccount(input: ManagedAccountEditCommand): Promise<ManagedAccountEditResult> {
    await this.ensureInitialized();
    if (!this.canManageAccounts(input.scope)) return { result: { ok: false, reason: "FORBIDDEN_SCOPE" } };
    if (input.target_actor_id === input.scope.actor_id || (input.scope.tenant_id === this.owner?.tenant_id && input.target_actor_id === this.owner.actor_id)) return { result: { ok: false, reason: "CANNOT_EDIT_SELF" } };
    const name = cleanDisplayName(input.display_name);
    if (name === undefined) return { result: { ok: false, reason: "PROFILE_INVALID" } };
    return this.accountStore.editManagedAccount?.({ ...input, display_name: name, now: this.now() }) ?? { result: { ok: false, reason: "ACCOUNT_EDIT_UNAVAILABLE" } };
  }

  public async createProfileChangeRequest(
    actorId: string,
    tenantId: string,
    displayName: string,
  ): Promise<{ readonly result: AccountUpdateResult; readonly request?: ProfileChangeRecord }> {
    await this.ensureInitialized();
    const cleaned = cleanDisplayName(displayName);
    if (cleaned === undefined) return { result: { ok: false, reason: "PROFILE_INVALID" } };
    return this.accountStore.createProfileChangeRequest(actorId, tenantId, cleaned, this.now());
  }

  public async listProfileChangeRequests(tenantId: string,campusIds?: readonly string[]): Promise<readonly ProfileChangeRecord[]> {
    await this.ensureInitialized();
    return this.accountStore.listProfileChangeRequests(tenantId,campusIds);
  }

  public async reviewProfileChangeRequest(input: {
    readonly requestId: string;
    readonly tenantId: string;
    readonly campusIds?: readonly string[];
    readonly reviewerId: string;
    readonly expectedVersion: number;
    readonly approved: boolean;
  }): Promise<AccountUpdateResult> {
    await this.ensureInitialized();
    return this.accountStore.reviewProfileChangeRequest({ ...input, now: this.now() });
  }

  private canManageAccounts(scope: ManagedAccountAccessScope): boolean {
    return scope.capabilities.includes("memberships:manage") &&
      (!this.owner || (this.globalAccountMode && scope.tenant_id !== this.owner.tenant_id) || (this.owner.actor_id === scope.actor_id && this.owner.tenant_id === scope.tenant_id));
  }

  public async verifyCurrentPassword(
    actorId: string,
    currentPassword: string,
  ): Promise<AccountUpdateResult> {
    await this.ensureInitialized();
    const now = this.now();
    if ((await this.accountStore.countRecentReauthFailures(actorId, new Date(now.getTime() - 15 * 60_000))) >= 5) {
      return { ok: false, reason: "RATE_LIMITED" };
    }
    const account = await this.accountStore.findByActorId(actorId);
    if (account === undefined || account.account_status !== "ACTIVE") {
      return { ok: false, reason: "ACCOUNT_NOT_FOUND" };
    }
    if (!(await passwordMatches(currentPassword, account.password_hash))) {
      await this.accountStore.recordFailedReauth(actorId, now);
      return { ok: false, reason: "CURRENT_PASSWORD_INVALID" };
    }
    return { ok: true };
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initialization) {
      this.initialization = this.accountStore.initialize([...this.accountsByActorId.values()]).catch((error: unknown) => {
        this.initialization = undefined;
        throw error;
      });
    }
    await this.initialization;
  }

  private readBearerToken(request: ApiHttpRequest): string | undefined {
    const header = request.headers.authorization;
    if (typeof header !== "string") return undefined;
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(header);
    return match?.[1];
  }

  private hashToken(token: string, platformOwner = false): string {
    // The original hash remains valid for existing institution and Mini Program sessions.
    return createHash("sha256").update(platformOwner ? "platform-owner\0" + token : token).digest("hex");
  }
}
