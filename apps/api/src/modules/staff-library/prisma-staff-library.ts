import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  LibraryError,
  type LibraryContext,
  type LibraryCreate,
  type LibraryKind,
  type LibraryUpdate,
  type StaffLibraryOperations,
} from "./operations.js";

type Tx = Prisma.TransactionClient;
type Access = {
  membershipId: string;
  classIds: string[];
  classNames: string[];
  where: Prisma.StaffLibraryItemWhereInput;
};
const fields = {
  id: true,
  kind: true,
  title: true,
  summary: true,
  category: true,
  grade: true,
  subject: true,
  tags: true,
  scope: true,
  expiresOn: true,
  version: true,
} as const;
const shanghaiDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
function today() {
  return new Date(shanghaiDate.format(new Date()) + "T00:00:00Z");
}
function staffFields(membershipId: string) {
  return {
    ...fields,
    activities: { where: { membershipId }, select: { favorite: true, lastUsedAt: true } },
  };
}
function personal<
  T extends { expiresOn: Date; activities: { favorite: boolean; lastUsedAt: Date | null }[] },
>(row: T) {
  const { activities, expiresOn, ...item } = row;
  return {
    ...item,
    expiresOn: expiresOn.toISOString().slice(0, 10),
    favorite: activities[0]?.favorite ?? false,
    lastUsedAt: activities[0]?.lastUsedAt?.toISOString() ?? null,
  };
}
// Only use the IDs selected for this viewer in the same transaction. A private
// upload without an explicit publication link must never enter a staff list.
async function listedFiles<T extends { id: string }>(tx: Tx, ctx: LibraryContext, rows: T[]) {
  if (!rows.length) return [];
  const links = await tx.$queryRaw<{ itemId: string; names: string[] }[]>`
    SELECT l.item_id AS "itemId", array_agg(f.filename ORDER BY f.filename, f.id) AS names
    FROM staff_library_campus_files l
    JOIN staff_library_items i ON (i.tenant_id,i.campus_id,i.id)=(l.tenant_id,l.campus_id,l.item_id)
    JOIN campus_files f ON (f.tenant_id,f.campus_id,f.id)=(l.tenant_id,l.campus_id,l.file_id)
    WHERE l.tenant_id=${ctx.tenantId}::uuid AND l.campus_id=${ctx.campusId}::uuid
      AND l.item_id = ANY(${rows.map(row => row.id)}::uuid[]) AND f.state='READY'
      AND ((i.kind='GUIDE' AND f.folder='guides') OR (i.kind='RESOURCE' AND f.folder='resources'))
    GROUP BY l.item_id`;
  const byItem = new Map(links.map(link => [link.itemId, link.names]));
  return rows.map(row => ({ ...row, fileNames: byItem.get(row.id) ?? [] }));
}

function published(access: Access, kind: LibraryKind): Prisma.StaffLibraryItemWhereInput {
  return { ...access.where, kind, status: "PUBLISHED", expiresOn: { gte: today() } };
}
function assertClass(input: LibraryUpdate | LibraryCreate, access: Access) {
  if (
    input.scope === "CLASS"
      ? !input.classId || !access.classIds.includes(input.classId)
      : input.classId !== null
  )
    throw new LibraryError(403, "FORBIDDEN_SCOPE");
}

export class PrismaStaffLibraryOperations implements StaffLibraryOperations {
  constructor(private readonly db: PrismaClient) {}

  private within<T>(
    ctx: LibraryContext,
    capability: string,
    run: (tx: Tx, access: Access) => Promise<T>,
  ) {
    if (!ctx.capabilities.includes(capability))
      return Promise.reject(new LibraryError(403, "FORBIDDEN_SCOPE"));
    return this.db
      .$transaction(
        async (tx) => {
          const memberships = await tx.$queryRaw<{ id: string;role:string|null }[]>`
        SELECT m.id,m.role FROM memberships m JOIN membership_campuses mc
          ON (mc.tenant_id,mc.membership_id)=(m.tenant_id,m.id)
        JOIN users u ON u.id=m.user_id JOIN tenants t ON t.id=m.tenant_id
        JOIN campuses c ON (c.tenant_id,c.id)=(mc.tenant_id,mc.campus_id)
        WHERE m.tenant_id=${ctx.tenantId}::uuid AND mc.campus_id=${ctx.campusId}::uuid
          AND m.user_id=${ctx.actorId}::uuid AND m.status='ACTIVE' AND u.status='ACTIVE' AND t.status='ACTIVE' AND c.status='ACTIVE'
        LIMIT 2`;
          if (memberships.length !== 1) throw new LibraryError(403, "FORBIDDEN_SCOPE");
          const membershipId = memberships[0]!.id;
          const allClasses=memberships[0]!.role==="INSTITUTION_ADMIN";
          if(!allClasses&&(memberships[0]!.role!=="STAFF"||capability!=="library:read"))throw new LibraryError(403,"FORBIDDEN_SCOPE");
          const assignments = allClasses
            ? await tx.$queryRaw<{ class_ref: string; class_name: string }[]>`
                WITH registered AS (
                  SELECT class_ref, display_name, status FROM campus_classes
                  WHERE tenant_id=${ctx.tenantId}::uuid AND campus_id=${ctx.campusId}::uuid
                )
                SELECT class_ref, COALESCE(display_name, class_ref) AS class_name
                FROM registered WHERE status='ACTIVE'
                UNION
                SELECT s.class_ref, s.class_ref AS class_name FROM students s
                WHERE s.tenant_id=${ctx.tenantId}::uuid AND s.campus_id=${ctx.campusId}::uuid
                  AND NOT EXISTS (SELECT 1 FROM registered r WHERE r.class_ref=s.class_ref)
                ORDER BY class_ref`
            : await tx.$queryRaw<{ class_ref: string; class_name: string }[]>`
                SELECT a.class_ref, COALESCE(cc.display_name,a.class_ref) AS class_name FROM membership_classes a
                LEFT JOIN campus_classes cc ON (cc.tenant_id,cc.campus_id,cc.class_ref)=(a.tenant_id,a.campus_id,a.class_ref)
                WHERE a.tenant_id=${ctx.tenantId}::uuid AND a.campus_id=${ctx.campusId}::uuid
                  AND a.membership_id=${membershipId}::uuid AND (cc.status IS NULL OR cc.status='ACTIVE')
                ORDER BY a.class_ref`;
          const classIds = assignments.map((row) => row.class_ref);
          return run(tx, {
            membershipId,
            classIds,
            classNames: assignments.map((row) => row.class_name),
            where: {
              tenantId: ctx.tenantId,
              campusId: ctx.campusId,
              ...(allClasses?{}:{OR: [{ scope: "CAMPUS" }, { scope: "CLASS", classId: { in: classIds } }]}),
            },
          });
        },
        { isolationLevel: "Serializable" },
      )
      .catch((error: unknown) => {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          (error.code === "P2034" || error.code === "P2002")
        )
          throw new LibraryError(409, "CONFLICT_STATE");
        throw error;
      });
  }

  list(ctx: LibraryContext, kind: LibraryKind) {
    return this.within(ctx, "library:read", async (tx, access) => {
      const rows = await tx.staffLibraryItem.findMany({
        where: published(access, kind),
        select: staffFields(access.membershipId),
        orderBy: [{ title: "asc" }, { id: "asc" }],
      });
      return { items: await listedFiles(tx, ctx, rows.map(personal)) };
    });
  }
  detail(ctx: LibraryContext, kind: LibraryKind, id: string) {
    return this.within(ctx, "library:read", async (tx, access) => {
      const item = await tx.staffLibraryItem.findFirst({
        where: { ...published(access, kind), id },
        select: { ...staffFields(access.membershipId), body: true },
      });
      if (!item) throw new LibraryError(404, "NOT_FOUND_SCOPED");
      return personal(item);
    });
  }
  private activity(
    ctx: LibraryContext,
    id: string,
    version: number,
    change: { favorite: boolean } | { lastUsedAt: Date },
  ) {
    return this.within(ctx, "library:read", async (tx, access) => {
      const item = await tx.staffLibraryItem.findFirst({
        where: { ...published(access, "RESOURCE"), id },
        select: { id: true, version: true },
      });
      if (!item) throw new LibraryError(404, "NOT_FOUND_SCOPED");
      if (item.version !== version) throw new LibraryError(409, "VERSION_MISMATCH");
      // Hold a shared lock while checking the version and recording activity so revocation cannot interleave.
      await tx.$queryRaw`SELECT id FROM staff_library_items WHERE tenant_id=${ctx.tenantId}::uuid AND campus_id=${ctx.campusId}::uuid AND id=${id}::uuid FOR SHARE`;
      const key = {
        tenantId: ctx.tenantId,
        campusId: ctx.campusId,
        itemId: id,
        membershipId: access.membershipId,
      };
      await tx.staffLibraryActivity.upsert({
        where: { tenantId_campusId_itemId_membershipId: key },
        create: { ...key, ...change },
        update: change,
      });
      return item;
    });
  }
  favorite(ctx: LibraryContext, id: string, version: number, favorite: boolean) {
    return this.activity(ctx, id, version, { favorite });
  }
  use(ctx: LibraryContext, id: string, version: number) {
    return this.activity(ctx, id, version, { lastUsedAt: new Date() });
  }

  managed(ctx: LibraryContext) {
    return this.within(ctx, "library:manage", async (tx, access) => {
      const rows = await tx.staffLibraryItem.findMany({
        where: access.where,
        orderBy: [{ title: "asc" }, { id: "asc" }],
        select: { ...fields, status: true, classId: true },
      });
      return {
        classIds: access.classIds,
        classNames: access.classNames,
        items: await listedFiles(tx, ctx, rows.map((row) => ({
          ...row, expiresOn: row.expiresOn.toISOString().slice(0, 10),
        }))),
      };
    });
  }
  create(ctx: LibraryContext, input: LibraryCreate) {
    return this.within(ctx, "library:manage", async (tx, access) => {
      assertClass(input, access);
      const { fileIds = [], publicationId, ...fields } = input;
      const folder = input.kind === "RESOURCE" ? "resources" : "guides";
      if (fileIds.length) {
        const available = await tx.$queryRaw<{id: string}[]>`SELECT id FROM campus_files
          WHERE tenant_id=${ctx.tenantId}::uuid AND campus_id=${ctx.campusId}::uuid AND folder=${folder}
            AND state='READY' AND id IN (${Prisma.join(fileIds.map(id => Prisma.sql`${id}::uuid`))}) FOR SHARE`;
        if (available.length !== fileIds.length) throw new LibraryError(404, "NOT_FOUND_SCOPED");
      }
      if (publicationId) {
        const existing = await tx.staffLibraryItem.findUnique({
          where: {tenantId_campusId_id: {tenantId: ctx.tenantId, campusId: ctx.campusId, id: publicationId}},
        });
        if (existing) {
          const linked = await tx.$queryRaw<{id: string}[]>`SELECT file_id AS id FROM staff_library_campus_files
            WHERE tenant_id=${ctx.tenantId}::uuid AND campus_id=${ctx.campusId}::uuid AND item_id=${publicationId}::uuid ORDER BY file_id`;
          if (existing.status !== "PUBLISHED" || existing.version !== 1 || existing.kind !== fields.kind ||
              existing.title !== fields.title || existing.summary !== fields.summary || existing.body !== fields.body ||
              existing.category !== fields.category || existing.subject !== fields.subject || existing.grade !== fields.grade ||
              existing.scope !== fields.scope || existing.classId !== fields.classId ||
              existing.expiresOn.toISOString().slice(0,10) !== fields.expiresOn ||
              (existing.tags.length !== fields.tags.length || existing.tags.some((tag,i) => tag !== fields.tags[i])) ||
              linked.map(row => row.id).join() !== [...fileIds].sort().join()) throw new LibraryError(409, "CONFLICT_STATE");
          return {id: existing.id, version: existing.version};
        }
      }
      const item = await tx.staffLibraryItem.create({
        data: {
          ...fields,
          ...(publicationId ? {id: publicationId} : {}),
          tenantId: ctx.tenantId,
          campusId: ctx.campusId,
          expiresOn: new Date(input.expiresOn + "T00:00:00Z"),
        },
        select: { id: true, version: true },
      });
      if (fileIds.length) await tx.$executeRaw`INSERT INTO staff_library_campus_files(tenant_id,campus_id,item_id,file_id)
        SELECT ${ctx.tenantId}::uuid,${ctx.campusId}::uuid,${item.id}::uuid,f.id FROM campus_files f
        WHERE f.tenant_id=${ctx.tenantId}::uuid AND f.campus_id=${ctx.campusId}::uuid AND f.folder=${folder}
          AND f.state='READY' AND f.id IN (${Prisma.join(fileIds.map(id => Prisma.sql`${id}::uuid`))})`;
      return item;
    });
  }
  private revise(ctx: LibraryContext, id: string, version: number, input?: LibraryUpdate) {
    return this.within(ctx, "library:manage", async (tx, access) => {
      if (input) assertClass(input, access);
      const where = { ...access.where, id };
      const current = await tx.staffLibraryItem.findFirst({
        where,
        select: { version: true, status: true },
      });
      if (!current) throw new LibraryError(404, "NOT_FOUND_SCOPED");
      if (current.version !== version) throw new LibraryError(409, "VERSION_MISMATCH");
      if (current.status !== "PUBLISHED") throw new LibraryError(409, "CONFLICT_STATE");
      const data = input
        ? {
            scope: input.scope,
            classId: input.classId,
            expiresOn: new Date(input.expiresOn + "T00:00:00Z"),
          }
        : { status: "REVOKED" };
      const updated = await tx.staffLibraryItem.updateMany({
        where: { ...where, version, status: "PUBLISHED" },
        data: { ...data, version: { increment: 1 } },
      });
      if (!updated.count) throw new LibraryError(409, "VERSION_MISMATCH");
      return { id, version: version + 1 };
    });
  }
  update(ctx: LibraryContext, id: string, input: LibraryUpdate) {
    return this.revise(ctx, id, input.version, input);
  }
  revoke(ctx: LibraryContext, id: string, version: number) {
    return this.revise(ctx, id, version);
  }

  summary(ctx: LibraryContext) {
    return this.within(ctx, "library:summary", async (tx) => {
      const [row] = await tx.$queryRaw<
        { total: number; published: number; revoked: number; expired: number }[]
      >`
        SELECT count(*)::int AS total,
        count(*) FILTER(WHERE status='PUBLISHED' AND expires_on >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date)::int AS published,
        count(*) FILTER(WHERE status='REVOKED')::int AS revoked,
        count(*) FILTER(WHERE status='PUBLISHED' AND expires_on < (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date)::int AS expired
        FROM staff_library_items WHERE tenant_id=${ctx.tenantId}::uuid AND campus_id=${ctx.campusId}::uuid`;
      return row!;
    });
  }
}
