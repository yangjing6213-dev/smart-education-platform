import { directoryUuid,parseGuardianLink } from "@student-care/contracts";
import { PrismaManagedAccountEditor } from "./prisma-managed-account-editor.js";
import { PrivateDirectory } from "../modules/directory/private-directory.js";
import { bindCreatedGuardian } from "../modules/directory/prisma-campus-directory.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { randomUUID } from "node:crypto";
import type { TrustedMembership } from "@student-care/auth";
import type {
  AccountUpdateResult,
  ManagedAccountAccessScope,
  ManagedAccountEditCommand,
  ManagedAccountAssignment,
  ManagedAccountRecord,
  ManagedAccountRole,
  ProfileChangeRecord,
} from "./api-tokens.js";
import type { InviteAccountConfiguration } from "./invite-auth.service.js";
import {
  managedAccountCapabilities,
  managedAccountRoleFromMembership,
  type InviteAccountStore,
  type StoredInviteAccount,
} from "./invite-account.store.js";

function accountStatus(status: string): StoredInviteAccount["account_status"] {
  if (status === "ACTIVE" || status === "REVOKED") return status;
  return "SUSPENDED";
}

function prismaCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  return typeof error.code === "string" ? error.code : undefined;
}

function isManagedRole(value: string | null): value is ManagedAccountRole {
  return value === "GUARDIAN" || value === "STAFF" || value === "INSTITUTION_ADMIN";
}

function withinCampusScope(target: readonly string[], manager: readonly string[]): boolean {
  return manager.length === 0 || (target.length > 0 && target.every((campusId) => manager.includes(campusId)));
}

function sameCampusScope(left: readonly string[], right: readonly string[]): boolean {
  return JSON.stringify([...left].sort()) === JSON.stringify([...right].sort());
}

function storedMemberships(
  actorId: string,
  rows: readonly { tenantId: string; status: string; role: string | null; campuses: readonly { campusId: string }[] }[],
  fallback: readonly TrustedMembership[],
): readonly TrustedMembership[] {
  return rows.flatMap((row) => {
    if (row.status !== "ACTIVE" && row.status !== "SUSPENDED") return [];
    const campusIds = row.campuses.map((campus) => campus.campusId).sort();
    const role = isManagedRole(row.role) ? row.role : undefined;
    const configured = fallback.find((membership) => membership.tenant_id === row.tenantId &&
      sameCampusScope(membership.campus_ids, campusIds));
    if (role !== undefined || configured !== undefined) {
      const resolvedRole = role ?? managedAccountRoleFromMembership(configured!);
      // Only an explicitly designated, active teacher at this exact campus may draft.
      const designated = role === "STAFF" && row.status === "ACTIVE" && campusIds.length === 1 &&
        configured?.status === "ACTIVE" && configured.capabilities.includes("notice:create") &&
        configured.capabilities.includes("notice:submit");
      return [{
        tenant_id: row.tenantId,
        campus_ids: campusIds,
        status: row.status,
        capabilities: designated ? [...managedAccountCapabilities("STAFF"), "notice:create", "notice:submit"]
          : resolvedRole ? managedAccountCapabilities(resolvedRole) : configured!.capabilities,
      } as TrustedMembership];
    }
    const scopedConfigurations = fallback.filter((membership) =>
      membership.tenant_id === row.tenantId &&
      membership.campus_ids.length > 0 &&
      membership.campus_ids.every((campusId) => campusIds.includes(campusId)));
    if (scopedConfigurations.length) {
      return scopedConfigurations.map((membership) => ({
        tenant_id: row.tenantId,
        campus_ids: [...membership.campus_ids].sort(),
        status: row.status,
        capabilities: membership.capabilities,
      } as TrustedMembership));
    }
    return [{ tenant_id: row.tenantId, campus_ids: campusIds, status: row.status, capabilities: [] } as TrustedMembership];
  });
}

function safeManagedRecord(value: {
  userId: string;
  username: string;
  displayName: string;
  user: { status: string };
}, role: ManagedAccountRole): ManagedAccountRecord {
  return {
    actor_id: value.userId,
    username: value.username,
    display_name: value.displayName,
    account_status: accountStatus(value.user.status),
    role,
  };
}

function profileChangeRecord(value: {
  id: string;
  userId: string;
  requestedDisplayName: string;
  tenantId: string;
  status: string;
  version: number;
  createdAt: Date;
  reviewedAt: Date | null;
}): ProfileChangeRecord {
  return {
    id: value.id,
    actor_id: value.userId,
    display_name: value.requestedDisplayName,
    tenant_id: value.tenantId,
    status:
      value.status === "APPROVED" || value.status === "REJECTED" ? value.status : "PENDING",
    version: value.version,
    created_at: value.createdAt.toISOString(),
    ...(value.reviewedAt === null ? {} : { reviewed_at: value.reviewedAt.toISOString() }),
  };
}

export class PrismaInviteAccountStore implements InviteAccountStore {
  private readonly configuredMembershipsByActorId = new Map<string, readonly TrustedMembership[]>();

  public constructor(private readonly prisma: PrismaClient,private readonly directory?:PrivateDirectory, private readonly membershipStatusMode=false) {}

  public async getManagedAccount(scope: ManagedAccountAccessScope, targetActorId: string) {
    if (!this.directory) return { result: { ok: false as const, reason: "ACCOUNT_EDIT_UNAVAILABLE" as const } };
    return new PrismaManagedAccountEditor(this.prisma, this.directory, this.membershipStatusMode).read(scope, targetActorId);
  }

  public async editManagedAccount(input: ManagedAccountEditCommand & { readonly now: Date }) {
    if (!this.directory) return { result: { ok: false as const, reason: "ACCOUNT_EDIT_UNAVAILABLE" as const } };
    return new PrismaManagedAccountEditor(this.prisma, this.directory, this.membershipStatusMode).edit(input);
  }

  public async initialize(accounts: readonly InviteAccountConfiguration[]): Promise<void> {
    try {
      await this.prisma.$transaction(
        async (tx) => {
          for (const account of accounts) {
            const userId = account.identity.actor_id;
            this.configuredMembershipsByActorId.set(userId, account.memberships);
            const existing = await tx.inviteAuthAccount.findUnique({ where: { userId } });
            if (existing) continue;
            await tx.inviteAuthAccount.create({
              data: {
                userId,
                username: account.username,
                normalizedUsername: account.username.toLowerCase(),
                passwordHash: account.password_hash,
                displayName: account.identity.display_name,
              },
            });
          }
        },
        { isolationLevel: "Serializable", maxWait: 4000, timeout: 8000 },
      );
    } catch {
      throw new Error("Invite account initialization failed.");
    }
  }

  public async findByActorId(actorId: string): Promise<StoredInviteAccount | undefined> {
    const value = await this.prisma.inviteAuthAccount.findUnique({
      where: { userId: actorId },
      include: {
        user: {
          select: {
            status: true,
            memberships: {
              where: { status: "ACTIVE" },
              include: { campuses: { select: { campusId: true } } },
            },
          },
        },
      },
    });
    return value === null
      ? undefined
      : {
          actor_id: value.userId,
          username: value.username,
          normalized_username: value.normalizedUsername,
          password_hash: value.passwordHash,
          display_name: value.displayName,
          account_status: accountStatus(value.user.status),
          memberships: storedMemberships(actorId, value.user.memberships, this.configuredMembershipsByActorId.get(actorId) ?? []),
        };
  }

  public async readStaffStartDate(actorId: string, tenantId: string) {
    const [staff] = await this.prisma.$queryRaw<{ date: string | null }[]>`
      SELECT to_char(m.staff_start_date, 'YYYY-MM-DD') AS date FROM public.memberships m
      JOIN public.users u ON u.id = m.user_id
      WHERE m.tenant_id = ${tenantId}::uuid AND m.user_id = ${actorId}::uuid
        AND m.status = 'ACTIVE' AND m.role = 'STAFF' AND u.status = 'ACTIVE'`;
    return staff?.date;
  }

  public async findByUsername(normalizedUsername: string): Promise<StoredInviteAccount | undefined> {
    const [row] = await this.prisma.$queryRaw<{ user_id: string }[]>`
      SELECT user_id FROM public.invite_auth_accounts
      WHERE public.invite_username_digest(normalized_username) = public.invite_username_digest(${normalizedUsername})
        AND normalized_username = ${normalizedUsername}
    `;
    if (!row) return undefined;
    const account = await this.findByActorId(row.user_id);
    // A concurrent rename between the index lookup and membership read must not authenticate the old name.
    return account?.normalized_username === normalizedUsername ? account : undefined;
  }

  public async listManagedAccounts(scope: ManagedAccountAccessScope): Promise<readonly ManagedAccountRecord[]> {
    return this.prisma.$transaction(async (tx) => {
      const managerRows = await tx.membership.findMany({
        where: { tenantId: scope.tenant_id, userId: scope.actor_id, status: "ACTIVE" },
        include: { campuses: { select: { campusId: true } } },
      });
      if (!scope.capabilities.includes("memberships:manage") || !managerRows.some((row) =>
        (sameCampusScope(row.campuses.map((campus) => campus.campusId), scope.campus_ids) || Boolean(this.directory && scope.campus_ids.length && scope.campus_ids.every(id=>row.campuses.some(c=>c.campusId===id)))))) return [];
      const rows = await tx.inviteAuthAccount.findMany({
        where: { user: { status: { not: "REVOKED" }, memberships: { some: { tenantId: scope.tenant_id, status: this.membershipStatusMode?{in:["ACTIVE","SUSPENDED"]}:"ACTIVE" } } } },
        include: { user: { select: { status: true, memberships: { where: { tenantId: scope.tenant_id, status: this.membershipStatusMode?{in:["ACTIVE","SUSPENDED"]}:"ACTIVE" }, include: { campuses: { select: { campusId: true } } } } } } },
      });
      const records: ManagedAccountRecord[] = [];
      for (const account of rows) {
        for (const membership of account.user.memberships) {
          const campusIds = membership.campuses.map((campus) => campus.campusId);
          if (!withinCampusScope(campusIds, scope.campus_ids)) continue;
          const configured = this.configuredMembershipsByActorId.get(account.userId)?.find((item) =>
            item.tenant_id === membership.tenantId && sameCampusScope(item.campus_ids, campusIds));
          const role = isManagedRole(membership.role) ? membership.role : configured ? managedAccountRoleFromMembership(configured) : undefined;
          if (role) records.push(safeManagedRecord({...account,user:{status:membership.status==="SUSPENDED"?"SUSPENDED":account.user.status}}, role));
        }
      }
      return records.sort((left, right) => left.username.localeCompare(right.username));
    });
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
    try {
      return await this.prisma.$transaction(async (tx) => {
        const managerRows = await tx.membership.findMany({
          where: { tenantId: input.scope.tenant_id, userId: input.scope.actor_id, status: "ACTIVE" },
          include: { campuses: { select: { campusId: true } } },
        });
        if (!input.scope.capabilities.includes("memberships:manage") || !managerRows.some((row) =>
          (sameCampusScope(row.campuses.map((campus) => campus.campusId), input.scope.campus_ids) || Boolean(this.directory && input.scope.campus_ids.length && input.scope.campus_ids.every(id=>row.campuses.some(c=>c.campusId===id)))))) {
          return { result: { ok: false, reason: "FORBIDDEN_SCOPE" } };
        }
        if(this.directory){
          if(!directoryUuid(input.campus_id)||!input.scope.campus_ids.includes(input.campus_id))return {result:{ok:false,reason:"FORBIDDEN_SCOPE"}};
          const campus=await tx.campus.findUnique({where:{tenantId_id:{tenantId:input.scope.tenant_id,id:input.campus_id}}});
          if(!campus||campus.status!=="ACTIVE")return {result:{ok:false,reason:"FORBIDDEN_SCOPE"}};
          if(input.role==="STAFF" && input.class_refs?.length){
            if(new Set(input.class_refs).size!==input.class_refs.length)return {result:{ok:false,reason:"FORBIDDEN_SCOPE"}};
            const classes=await tx.$queryRaw<{class_ref:string}[]>`SELECT class_ref FROM campus_classes WHERE tenant_id=${input.scope.tenant_id}::uuid AND campus_id=${input.campus_id}::uuid AND status='ACTIVE'`;
            const existing=await tx.student.findMany({where:{tenantId:input.scope.tenant_id,campusId:input.campus_id},select:{classRef:true},distinct:["classRef"]});
            if(input.class_refs.some(c=>!classes.some(r=>r.class_ref===c)&&!existing.some(s=>s.classRef===c)))return {result:{ok:false,reason:"FORBIDDEN_SCOPE"}};
          } else if(input.class_refs?.length)return {result:{ok:false,reason:"FORBIDDEN_SCOPE"}};
          if(input.role==="GUARDIAN"&&!parseGuardianLink(input.guardian))return {result:{ok:false,reason:"FORBIDDEN_SCOPE"}};
          if(input.role!=="GUARDIAN"&&input.guardian)return {result:{ok:false,reason:"FORBIDDEN_SCOPE"}};
        }
        await tx.user.create({ data: { id: input.actor_id, status: "ACTIVE" } });
        await tx.inviteAuthAccount.create({ data: {
          userId: input.actor_id,
          username: input.username,
          normalizedUsername: input.normalized_username,
          passwordHash: input.password_hash,
          displayName: input.display_name,
        } });
        const membershipId = randomUUID();
        await tx.membership.create({ data: {
          tenantId: input.scope.tenant_id,
          id: membershipId,
          userId: input.actor_id,
          status: "ACTIVE",
          role: input.role,
        } });
        if (input.role === "STAFF" && input.staff_start_date) {
          await tx.$executeRaw`UPDATE public.memberships
            SET staff_start_date = ${input.staff_start_date}::date
            WHERE tenant_id = ${input.scope.tenant_id}::uuid AND id = ${membershipId}::uuid AND role = 'STAFF'`;
        }
        const campusIds=input.campus_id?[input.campus_id]:input.scope.campus_ids;
        if (campusIds.length) {
          await tx.membershipCampus.createMany({ data: campusIds.map((campusId) => ({
            tenantId: input.scope.tenant_id,
            membershipId,
            campusId,
          })) });
        }
        if(this.directory&&input.campus_id){
          if(input.role==="STAFF"&&input.class_refs?.length)await tx.membershipClass.createMany({data:input.class_refs.map(classRef=>({tenantId:input.scope.tenant_id,campusId:input.campus_id!,membershipId,classRef}))});
          if(input.role==="GUARDIAN"&&input.guardian){
            const reviewer=managerRows.find(r=>r.campuses.some(c=>c.campusId===input.campus_id))!;
            await bindCreatedGuardian(tx,this.directory,{tenantId:input.scope.tenant_id,campusId:input.campus_id,actorId:input.scope.actor_id,role:"admin"},input.actor_id,reviewer.id,input.guardian);
          }
        }
        await tx.managedAccountAuditEvent.create({ data: {
          tenantId: input.scope.tenant_id,
          actorUserId: input.scope.actor_id,
          subjectUserId: input.actor_id,
          role: input.role,
          action: "CREATED",
          createdAt: input.now,
        } });
        return { result: { ok: true }, account: {
          actor_id: input.actor_id,
          username: input.username,
          display_name: input.display_name,
          account_status: "ACTIVE",
          role: input.role,
        } };
      }, { isolationLevel: "Serializable", maxWait: 4000, timeout: 8000 });
    } catch (error) {
      if (prismaCode(error) === "P2002") return { result: { ok: false, reason: "USERNAME_TAKEN" } };
      throw error;
    }
  }

  public async updateManagedAccountStatus(input: {
    readonly target_actor_id: string;
    readonly status: "ACTIVE" | "SUSPENDED" | "REVOKED";
    readonly scope: ManagedAccountAccessScope;
    readonly now: Date;
  }): Promise<AccountUpdateResult> {
    if (input.status !== "ACTIVE" && input.target_actor_id === input.scope.actor_id) {
      return { ok: false, reason: "CANNOT_DISABLE_SELF" };
    }
    return this.prisma.$transaction<AccountUpdateResult>(async (tx) => {
      const managerRows = await tx.membership.findMany({
        where: { tenantId: input.scope.tenant_id, userId: input.scope.actor_id, status: "ACTIVE", user: { status: "ACTIVE" } },
        include: { campuses: { select: { campusId: true } } },
      });
      const currentManager = storedMemberships(input.scope.actor_id, managerRows, this.configuredMembershipsByActorId.get(input.scope.actor_id) ?? []);
      if (!input.scope.capabilities.includes("memberships:manage") || !currentManager.some((row) =>
        row.capabilities.includes("memberships:manage") &&
        (sameCampusScope(row.campus_ids, input.scope.campus_ids) ||
          Boolean(this.directory && input.scope.campus_ids.length && withinCampusScope(input.scope.campus_ids, row.campus_ids))))) {
        return { ok: false, reason: "FORBIDDEN_SCOPE" };
      }
      const target = await tx.inviteAuthAccount.findUnique({
        where: { userId: input.target_actor_id },
        include: { user: { select: { status: true, memberships: { where: { status: { in: ["ACTIVE", "SUSPENDED"] } }, include: { campuses: { select: { campusId: true } } } } } } },
      });
      if (!target || target.user.status === "REVOKED") return { ok: false, reason: "ACCOUNT_NOT_FOUND" };
      const memberships = target.user.memberships;
      const inTenant = memberships.filter((membership) => membership.tenantId === input.scope.tenant_id && (membership.status === "ACTIVE" || (this.membershipStatusMode && membership.status==="SUSPENDED")));
      if (!inTenant.length || !inTenant.some((membership) => withinCampusScope(membership.campuses.map((campus) => campus.campusId), input.scope.campus_ids))) {
        return { ok: false, reason: "FORBIDDEN_SCOPE" };
      }
      if (!this.membershipStatusMode && input.status !== "ACTIVE" && memberships.some((membership) =>
        membership.tenantId !== input.scope.tenant_id || !withinCampusScope(membership.campuses.map((campus) => campus.campusId), input.scope.campus_ids))) {
        return { ok: false, reason: "ACCOUNT_SCOPE_CONFLICT" };
      }
      const targetMembership = inTenant.find((membership) => withinCampusScope(membership.campuses.map((campus) => campus.campusId), input.scope.campus_ids));
      if (!targetMembership) return { ok: false, reason: "FORBIDDEN_SCOPE" };
      const configured = this.configuredMembershipsByActorId.get(target.userId)?.find((item) =>
        item.tenant_id === targetMembership.tenantId && sameCampusScope(item.campus_ids, targetMembership.campuses.map((campus) => campus.campusId)));
      const role = isManagedRole(targetMembership.role) ? targetMembership.role : configured ? managedAccountRoleFromMembership(configured) : undefined;
      if (!role) return { ok: false, reason: "MANAGED_ACCOUNT_ROLE_INVALID" };
      const adminMemberships = storedMemberships(target.userId, inTenant, this.configuredMembershipsByActorId.get(target.userId) ?? [])
        .filter((membership) => managedAccountRoleFromMembership(membership) === "INSTITUTION_ADMIN");
      if (input.status !== "ACTIVE" && adminMemberships.length > 0 && target.user.status === "ACTIVE") {
        const activeMemberships = await tx.membership.findMany({
          where: { tenantId: input.scope.tenant_id, status: "ACTIVE", userId: { not: input.target_actor_id }, user: { status: "ACTIVE" } },
          select: { role: true, status: true, tenantId: true, userId: true, campuses: { select: { campusId: true } } },
        });
        const admins = activeMemberships.flatMap((membership) =>
          storedMemberships(membership.userId, [membership], this.configuredMembershipsByActorId.get(membership.userId) ?? []))
          .filter((membership) => managedAccountRoleFromMembership(membership) === "INSTITUTION_ADMIN");
        if (!admins.length || adminMemberships.some((targetManager) =>
          !targetManager.campus_ids.every((campusId) => admins.some((other) => other.campus_ids.includes(campusId))))) {
          return { ok: false, reason: "LAST_ADMIN_REQUIRED" };
        }
      }
      if (this.membershipStatusMode && target.user.status==="ACTIVE") {
        if (input.status===targetMembership.status) return {ok:true};
        if (input.status==="ACTIVE" && targetMembership.status!=="SUSPENDED")return {ok:false,reason:"ACCOUNT_NOT_FOUND"};
        // Login timestamps are issued by PostgreSQL. Use the same clock for re-entry checks.
        const changed = await tx.$executeRaw`UPDATE memberships
          SET status = ${input.status}::membership_status, version = version + 1, updated_at = clock_timestamp()
          WHERE tenant_id = ${input.scope.tenant_id}::uuid AND id = ${targetMembership.id}::uuid
            AND version = ${targetMembership.version}`;
        if (changed !== 1) return { ok: false, reason: "ACCOUNT_SCOPE_CONFLICT" };
        // A one-organization login can be unselected. Also clear sessions opened
        // during suspension when restoring, without signing out other selections.
        await tx.inviteAuthSession.deleteMany({
          where: {
            userId: input.target_actor_id,
            OR: [{ selectedTenantId: input.scope.tenant_id }, { selectedTenantId: null }],
          },
        });
        await tx.managedAccountAuditEvent.create({data:{tenantId:input.scope.tenant_id,actorUserId:input.scope.actor_id,subjectUserId:input.target_actor_id,role,action:input.status==="ACTIVE"?"RESTORED":input.status,createdAt:input.now}});
        return {ok:true};
      }
      if(this.membershipStatusMode && memberships.some(m=>m.tenantId!==input.scope.tenant_id))return {ok:false,reason:"ACCOUNT_SCOPE_CONFLICT"};
      if (input.status === "ACTIVE" && target.user.status !== "SUSPENDED") return { ok: false, reason: "ACCOUNT_NOT_FOUND" };
      if (input.status === "SUSPENDED" && target.user.status !== "ACTIVE") return { ok: false, reason: "ACCOUNT_NOT_FOUND" };
      await tx.user.update({ where: { id: input.target_actor_id }, data: { status: input.status } });
      if (input.status !== "ACTIVE") await tx.inviteAuthSession.deleteMany({ where: { userId: input.target_actor_id } });
      await tx.managedAccountAuditEvent.create({ data: {
        tenantId: input.scope.tenant_id,
        actorUserId: input.scope.actor_id,
        subjectUserId: input.target_actor_id,
        role,
        action: input.status === "ACTIVE" ? "RESTORED" : input.status,
        createdAt: input.now,
      } });
      return { ok: true };
    }, { isolationLevel: "Serializable", maxWait: 4000, timeout: 8000 }).catch((error) => {
      if (prismaCode(error) === "P2034") return { ok: false, reason: "ACCOUNT_EDIT_CONFLICT" } as const;
      throw error;
    });
  }

  public async updateProfile(actorId: string, displayName: string): Promise<AccountUpdateResult> {
    return this.prisma.$transaction(async (tx): Promise<AccountUpdateResult> => {
      // The display name is shared across organizations. A guardian session only sees its selected membership.
      const rows = await tx.membership.findMany({
        where: { userId: actorId, status: "ACTIVE" },
        select: { tenantId: true, status: true, role: true, campuses: { select: { campusId: true } } },
      });
      const memberships = storedMemberships(actorId, rows, this.configuredMembershipsByActorId.get(actorId) ?? []);
      const capabilities = new Set(memberships.flatMap((membership) => membership.capabilities));
      const guardian = capabilities.has("binding:apply") || capabilities.has("leave:apply") || capabilities.has("learning:summary");
      if (!guardian || capabilities.has("memberships:manage") || capabilities.has("care:write") ||
          capabilities.has("care:review") || capabilities.has("daily:create"))
        return { ok: false, reason: "FORBIDDEN_SCOPE" };

      const updated = await tx.inviteAuthAccount.updateMany({
        where: { userId: actorId, user: { status: "ACTIVE" } },
        data: { displayName },
      });
      if (updated.count !== 1) return { ok: false, reason: "ACCOUNT_NOT_FOUND" };
      await tx.identitySecurityEvent.create({
        data: { userId: actorId, eventType: "PROFILE_UPDATED", outcome: "SUCCESS" },
      });
      return { ok: true };
    }, { isolationLevel: "Serializable", maxWait: 4000, timeout: 8000 }).catch((error) => {
      if (prismaCode(error) === "P2034") return { ok: false, reason: "ACCOUNT_EDIT_CONFLICT" } as const;
      throw error;
    });
  }

  public async updateUsername(
    actorId: string,
    username: string,
    normalizedUsername: string,
    now: Date,
  ): Promise<AccountUpdateResult> {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const updated = await tx.inviteAuthAccount.updateMany({
            where: { userId: actorId, user: { status: "ACTIVE" } },
            data: { username, normalizedUsername },
          });
          if (updated.count !== 1) return { ok: false, reason: "ACCOUNT_NOT_FOUND" };
          await tx.inviteAuthSession.deleteMany({ where: { userId: actorId } });
          await tx.identitySecurityEvent.create({
            data: { userId: actorId, eventType: "USERNAME_UPDATED", outcome: "SUCCESS", createdAt: now },
          });
          return { ok: true };
        },
        { isolationLevel: "Serializable", maxWait: 4000, timeout: 8000 },
      );
    } catch (error) {
      if (prismaCode(error) === "P2002") return { ok: false, reason: "USERNAME_TAKEN" };
      throw error;
    }
  }

  public async updatePassword(
    actorId: string,
    passwordHash: string,
    now: Date,
  ): Promise<AccountUpdateResult> {
    return this.prisma.$transaction(
      async (tx) => {
        const updated = await tx.inviteAuthAccount.updateMany({
          where: { userId: actorId, user: { status: "ACTIVE" } },
          data: { passwordHash, passwordChangedAt: now },
        });
        if (updated.count !== 1) return { ok: false, reason: "ACCOUNT_NOT_FOUND" };
        await tx.inviteAuthSession.deleteMany({ where: { userId: actorId } });
        await tx.identitySecurityEvent.create({
          data: { userId: actorId, eventType: "PASSWORD_UPDATED", outcome: "SUCCESS", createdAt: now },
        });
        return { ok: true };
      },
      { isolationLevel: "Serializable", maxWait: 4000, timeout: 8000 },
    );
  }

  public async countRecentReauthFailures(actorId: string, since: Date): Promise<number> {
    return this.prisma.identitySecurityEvent.count({
      where: {
        userId: actorId,
        eventType: "CREDENTIAL_REAUTH_FAILED",
        createdAt: { gte: since },
      },
    });
  }

  public async recordFailedReauth(actorId: string, now: Date): Promise<void> {
    await this.prisma.identitySecurityEvent.create({
      data: {
        userId: actorId,
        eventType: "CREDENTIAL_REAUTH_FAILED",
        outcome: "FAILED",
        createdAt: now,
      },
    });
  }

  public async logoutAll(actorId: string, now: Date): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        await tx.inviteAuthSession.deleteMany({ where: { userId: actorId } });
        await tx.identitySecurityEvent.create({
          data: { userId: actorId, eventType: "LOGOUT_ALL", outcome: "SUCCESS", createdAt: now },
        });
      },
      { isolationLevel: "Serializable", maxWait: 4000, timeout: 8000 },
    );
  }

  public async createProfileChangeRequest(
    actorId: string,
    tenantId: string,
    displayName: string,
    now: Date,
  ): Promise<{ readonly result: AccountUpdateResult; readonly request?: ProfileChangeRecord }> {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const membership = await tx.membership.findFirst({
            where: { userId: actorId, tenantId, status: "ACTIVE" },
            select: { id: true },
          });
          if (!membership) return { result: { ok: false, reason: "FORBIDDEN_SCOPE" } };
          const created = await tx.userProfileChangeRequest.create({
            data: { userId: actorId, tenantId, requestedDisplayName: displayName, createdAt: now },
          });
          await tx.identitySecurityEvent.create({
            data: {
              userId: actorId,
              eventType: "PROFILE_CHANGE_REQUESTED",
              outcome: "SUCCESS",
              createdAt: now,
            },
          });
          return { result: { ok: true }, request: profileChangeRecord(created) };
        },
        { isolationLevel: "Serializable", maxWait: 4000, timeout: 8000 },
      );
    } catch (error) {
      if (prismaCode(error) === "P2002") {
        return { result: { ok: false, reason: "PROFILE_CHANGE_PENDING" } };
      }
      throw error;
    }
  }

  public async listProfileChangeRequests(
    tenantId: string,
    campusIds?: readonly string[],
  ): Promise<readonly ProfileChangeRecord[]> {
    const values = await this.prisma.userProfileChangeRequest.findMany({
      where: { tenantId, status: "PENDING",...(campusIds===undefined?{}:{user:{memberships:{some:{tenantId,status:"ACTIVE",campuses:{some:{campusId:{in:[...campusIds]}}}}}}}) },
      orderBy: { createdAt: "asc" },
    });
    return values.map(profileChangeRecord);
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
    return this.prisma.$transaction(
      async (tx) => {
        const reviewerMembership = await tx.membership.findFirst({
          where: { userId: input.reviewerId, tenantId: input.tenantId, status: "ACTIVE",...(input.campusIds===undefined?{}:{campuses:{some:{campusId:{in:[...input.campusIds]}}}}) },
          select: { id: true },
        });
        if (!reviewerMembership) return { ok: false, reason: "FORBIDDEN_SCOPE" };
        const request = await tx.userProfileChangeRequest.findFirst({
          where: { id: input.requestId, tenantId: input.tenantId,...(input.campusIds===undefined?{}:{user:{memberships:{some:{tenantId:input.tenantId,status:"ACTIVE",campuses:{some:{campusId:{in:[...input.campusIds]}}}}}}}) },
        });
        if (!request) return { ok: false, reason: "PROFILE_CHANGE_NOT_FOUND" };
        if (request.status !== "PENDING" || request.version !== input.expectedVersion) {
          return { ok: false, reason: "PROFILE_CHANGE_CONFLICT" };
        }
        const applicantMembership = await tx.membership.findFirst({
          where: { userId: request.userId, tenantId: input.tenantId, status: "ACTIVE" },
          select: { id: true },
        });
        if (!applicantMembership) return { ok: false, reason: "FORBIDDEN_SCOPE" };
        const updated = await tx.userProfileChangeRequest.updateMany({
          where: {
            id: input.requestId,
            tenantId: input.tenantId,
            status: "PENDING",
            version: input.expectedVersion,
          },
          data: {
            status: input.approved ? "APPROVED" : "REJECTED",
            version: { increment: 1 },
            reviewerUserId: input.reviewerId,
            reviewedAt: input.now,
          },
        });
        if (updated.count !== 1) return { ok: false, reason: "PROFILE_CHANGE_CONFLICT" };
        if (input.approved) {
          const accountUpdated = await tx.inviteAuthAccount.updateMany({
            where: { userId: request.userId, user: { status: "ACTIVE" } },
            data: { displayName: request.requestedDisplayName },
          });
          if (accountUpdated.count !== 1) return { ok: false, reason: "ACCOUNT_NOT_FOUND" };
          await tx.identitySecurityEvent.create({
            data: {
              userId: request.userId,
              eventType: "PROFILE_UPDATED",
              outcome: "SUCCESS",
              createdAt: input.now,
            },
          });
        }
        await tx.identitySecurityEvent.create({
          data: {
            userId: input.reviewerId,
            eventType: "PROFILE_CHANGE_REVIEWED",
            outcome: "SUCCESS",
            createdAt: input.now,
          },
        });
        return { ok: true };
      },
      { isolationLevel: "Serializable", maxWait: 4000, timeout: 8000 },
    );
  }
}
