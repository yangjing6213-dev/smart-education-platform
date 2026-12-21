import { createHash, randomUUID } from "node:crypto";
import { parseManagedAccountEditInput, type ManagedAccountEditDetail } from "@student-care/contracts";
import { Prisma, type PrismaClient } from "../generated/prisma/client.js";
import type { PrivateDirectory } from "../modules/directory/private-directory.js";
import type { AccountUpdateFailure, ManagedAccountAccessScope, ManagedAccountDetailResult, ManagedAccountEditCommand, ManagedAccountEditResult } from "./api-tokens.js";
type Tx = Prisma.TransactionClient;
class EditFailure extends Error {
  constructor(readonly reason: AccountUpdateFailure) { super(reason); }
}
function reject(reason: AccountUpdateFailure): never { throw new EditFailure(reason); }
const failure = (e: unknown): AccountUpdateFailure => e instanceof EditFailure ? e.reason : typeof e === "object" && e !== null && "code" in e && e.code === "P2034" ? "ACCOUNT_EDIT_CONFLICT" : "ACCOUNT_EDIT_UNAVAILABLE";

// Read the persisted manager scope again. The selected source campus is never a grant.
async function load(tx: Tx, scope: ManagedAccountAccessScope, targetActorId: string, organizationMode: boolean) {
  if (!scope.capabilities.includes("memberships:manage") || scope.campus_ids.length !== 1) reject("FORBIDDEN_SCOPE");
  if (scope.actor_id === targetActorId) reject("CANNOT_EDIT_SELF");
  const managers = await tx.membership.findMany({ where: { tenantId: scope.tenant_id, userId: scope.actor_id, status: "ACTIVE", role: "INSTITUTION_ADMIN", user: { status: "ACTIVE" } }, include: { campuses: { select: { campusId: true } } } });
  const allowed = [...new Set(managers.flatMap(m => m.campuses.map(c => c.campusId)))];
  if (!allowed.includes(scope.campus_ids[0]!)) reject("FORBIDDEN_SCOPE");
  const target = await tx.inviteAuthAccount.findUnique({ where: { userId: targetActorId }, include: { user: { include: { memberships: { where: { status: "ACTIVE", ...(organizationMode ? {tenantId:scope.tenant_id} : {}) }, include: { campuses: true } } } } } });
  if (!target || target.user.status === "REVOKED") reject("ACCOUNT_NOT_FOUND");
  const membership = target.user.memberships.find(m => m.tenantId === scope.tenant_id && m.campuses.some(c => c.campusId === scope.campus_ids[0]));
  if (!membership) reject("FORBIDDEN_SCOPE");
  if (target.user.memberships.length !== 1 || membership.campuses.length !== 1) reject("ACCOUNT_SCOPE_CONFLICT");
  const sharedAccount = organizationMode && !!await tx.membership.findFirst({where:{userId:targetActorId,tenantId:{not:scope.tenant_id}},select:{id:true}});
  const role = membership.role;
  if (role !== "STAFF" && role !== "GUARDIAN" && role !== "INSTITUTION_ADMIN") reject("MANAGED_ACCOUNT_ROLE_INVALID");
  const campusId = membership.campuses[0]!.campusId;
  const campuses = await tx.campus.findMany({ where: { tenantId: scope.tenant_id, status: "ACTIVE", id: { in: role === "GUARDIAN" ? [campusId] : allowed } }, orderBy: { createdAt: "asc" } });
  const choices: ManagedAccountEditDetail["campus_choices"] = [];
  for (const campus of campuses) {
    const registered = await tx.$queryRaw<{ class_ref: string; display_name: string | null }[]>`SELECT class_ref,display_name FROM campus_classes WHERE tenant_id=${scope.tenant_id}::uuid AND campus_id=${campus.id}::uuid AND status='ACTIVE' ORDER BY class_ref LIMIT 1001`;
    const legacy = await tx.student.findMany({ where: { tenantId: scope.tenant_id, campusId: campus.id, status: "ACTIVE" }, select: { classRef: true }, distinct: ["classRef"], take: 1001 });
    const refs = [...new Set([...registered.map(c => c.class_ref), ...legacy.map(c => c.classRef)])].sort();
    if (refs.length > 1000) reject("ACCOUNT_SCOPE_CONFLICT");
    choices.push({ id: campus.id, name: campus.name, class_refs: refs, class_labels:Object.fromEntries(registered.map(c=>[c.class_ref,c.display_name??c.class_ref])) });
  }
  if (!choices.some(c => c.id === campusId)) reject("FORBIDDEN_SCOPE");
  const assignments = await tx.membershipClass.findMany({ where: { tenantId: scope.tenant_id, membershipId: membership.id, campusId }, select: { classRef: true } });
  const profiles = role === "STAFF" ? await tx.$queryRaw<{ private_payload: string; version: number }[]>`SELECT private_payload,version FROM campus_staff_profiles WHERE tenant_id=${scope.tenant_id}::uuid AND campus_id=${campusId}::uuid AND actor_id=${targetActorId}::uuid` : [];
  const classRefs = assignments.map(c => c.classRef).sort();
  const revision = createHash("sha256").update(JSON.stringify([membership.id, membership.version, campusId, target.displayName, target.user.status, classRefs, profiles[0]?.version ?? 0])).digest("hex");
  const detail: ManagedAccountEditDetail = { actor_id: targetActorId, username: target.username, display_name: target.displayName, account_status: target.user.status === "ACTIVE" ? "ACTIVE" : "SUSPENDED", role, campus_id: campusId, class_refs: classRefs, revision, campus_change_allowed: role !== "GUARDIAN", campus_choices: choices };
  return { detail, membership, sharedAccount, profile: profiles[0] };
}

export class PrismaManagedAccountEditor {
  constructor(private readonly db: PrismaClient, private readonly directory: PrivateDirectory, private readonly organizationMode = false) {}
  async read(scope: ManagedAccountAccessScope, targetActorId: string): Promise<ManagedAccountDetailResult> {
    try { return await this.db.$transaction(async tx => ({ result: { ok: true }, detail: (await load(tx, scope, targetActorId, this.organizationMode)).detail }), { isolationLevel: "RepeatableRead", timeout: 15000 }); }
    catch (e) { return { result: { ok: false, reason: failure(e) } }; }
  }
  async edit(input: ManagedAccountEditCommand & { readonly now: Date }): Promise<ManagedAccountEditResult> {
    const parsed = parseManagedAccountEditInput({ display_name: input.display_name, campus_id: input.campus_id, class_refs: input.class_refs, revision: input.revision });
    if (!parsed) return { result: { ok: false, reason: "PROFILE_INVALID" } };
    try {
      return await this.db.$transaction(async tx => {
        const { detail, membership, profile, sharedAccount } = await load(tx, input.scope, input.target_actor_id, this.organizationMode), moving = input.campus_id !== detail.campus_id;
        if (input.revision !== detail.revision) reject("ACCOUNT_EDIT_CONFLICT");
        if (sharedAccount && input.display_name !== detail.display_name) reject("ACCOUNT_SCOPE_CONFLICT");
        if (moving && detail.role === "GUARDIAN") reject("GUARDIAN_CAMPUS_LOCKED");
        const destination = detail.campus_choices.find(c => c.id === input.campus_id);
        if (!destination) reject("FORBIDDEN_SCOPE");
        const explicitClasses = parsed.class_refs;
        if (explicitClasses?.some((classRef) => detail.role !== "STAFF" || !destination.class_refs.includes(classRef))) reject("FORBIDDEN_SCOPE");
        if (sharedAccount && input.display_name !== detail.display_name) reject("ACCOUNT_SCOPE_CONFLICT");
        if (moving && detail.role === "INSTITUTION_ADMIN") {
          const others = await tx.membership.count({ where: { tenantId: input.scope.tenant_id, userId: { not: input.target_actor_id }, status: "ACTIVE", role: "INSTITUTION_ADMIN", user: { status: "ACTIVE" }, campuses: { some: { campusId: detail.campus_id } } } });
          if (!others) reject("LAST_ADMIN_REQUIRED");
        }
        const audit = () => tx.managedAccountAuditEvent.create({ data: { tenantId: input.scope.tenant_id, actorUserId: input.scope.actor_id, subjectUserId: input.target_actor_id, role: detail.role, action: "UPDATED", createdAt: input.now } });
        if (moving) await audit();
        const revoke = moving ? Prisma.sql`status = 'REVOKED',` : Prisma.empty;
        const updated = await tx.$executeRaw`UPDATE memberships
          SET ${revoke} version = version + 1, updated_at = clock_timestamp()
          WHERE tenant_id = ${input.scope.tenant_id}::uuid AND id = ${membership.id}::uuid
            AND version = ${membership.version} AND status = 'ACTIVE'`;
        if (updated !== 1) reject("ACCOUNT_EDIT_CONFLICT");
        let memberId = membership.id;
        if (moving) {
          memberId = randomUUID();
          await tx.membership.create({ data: { tenantId: input.scope.tenant_id, id: memberId, userId: input.target_actor_id, role: detail.role, status: "ACTIVE" } });
          await tx.membershipCampus.create({ data: { tenantId: input.scope.tenant_id, membershipId: memberId, campusId: input.campus_id } });
        }
        if (detail.role === "STAFF") {
          if (!moving && explicitClasses) await tx.membershipClass.deleteMany({ where: { tenantId: input.scope.tenant_id, membershipId: memberId, campusId: input.campus_id } });
          if (explicitClasses?.length) await tx.membershipClass.createMany({ data: explicitClasses.map(classRef => ({ tenantId: input.scope.tenant_id, membershipId: memberId, campusId: input.campus_id, classRef })) });
          const staff = profile ? this.directory.open(profile.private_payload, `${input.scope.tenant_id}/${detail.campus_id}/staff/${input.target_actor_id}`) : { education: "", phone: "", emergency_contact: { name: "", phone: "" }, work_status: "NORMAL" };
          const encrypted = this.directory.seal(staff, `${input.scope.tenant_id}/${input.campus_id}/staff/${input.target_actor_id}`);
          await tx.$executeRaw`INSERT INTO campus_staff_profiles(tenant_id,campus_id,actor_id,private_payload,version) VALUES(${input.scope.tenant_id}::uuid,${input.campus_id}::uuid,${input.target_actor_id}::uuid,${encrypted},1) ON CONFLICT(tenant_id,campus_id,actor_id) DO UPDATE SET private_payload=EXCLUDED.private_payload,version=campus_staff_profiles.version+1,updated_at=now()`;
        }
        if (input.display_name !== detail.display_name) await tx.inviteAuthAccount.update({ where: { userId: input.target_actor_id }, data: { displayName: input.display_name } });
        await tx.inviteAuthSession.deleteMany({
          where: {
            userId: input.target_actor_id,
            ...(sharedAccount ? {
              OR: [{ selectedTenantId: input.scope.tenant_id }, { selectedTenantId: null }],
            } : {}),
          },
        });
        await audit();
        return { result: { ok: true }, receipt: { updated: true, actor_id: input.target_actor_id, campus_id: input.campus_id, sessions_revoked: true } };
      }, { isolationLevel: "Serializable", maxWait: 4000, timeout: 15000 });
    } catch (e) { return { result: { ok: false, reason: failure(e) } }; }
  }
}
