import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";

export type CampusClassAccess = {
  membershipId: string;
  classRefs: string[];
  allClasses: boolean;
};

// The caller must already have the operation capability and a trusted selected campus.
// Campus-wide review comes only from the persisted institution-admin role, never a request flag.
export async function resolveCampusClassAccess(
  database: PrismaClient | Prisma.TransactionClient,
  scope: { tenantId: string; campusId: string; actorId: string },
): Promise<CampusClassAccess | undefined> {
  const rows = await database.membershipCampus.findMany({
    where: {
      tenantId: scope.tenantId,
      campusId: scope.campusId,
      campus: { status: "ACTIVE" },
      membership: {
        userId: scope.actorId,
        status: "ACTIVE",
        user: { status: "ACTIVE" },
        tenant: { status: "ACTIVE" },
      },
    },
    select: {
      membershipId: true,
      membership: { select: { role: true } },
      classAssignments: { select: { classRef: true } },
    },
    take: 2,
  });
  if (rows.length !== 1) return;
  const row = rows[0]!;
  return {
    membershipId: row.membershipId,
    classRefs: row.classAssignments.map(item => item.classRef),
    allClasses: row.membership.role === "INSTITUTION_ADMIN",
  };
}

type ClassFilter = { allClasses: boolean; classRefs: readonly string[] };

export function matchesCampusClass(access: ClassFilter, classRef: string): boolean {
  return access.allClasses || access.classRefs.includes(classRef);
}

export function campusClassWhere(access: ClassFilter): { classRef?: { in: string[] } } {
  return access.allClasses ? {} : { classRef: { in: [...access.classRefs] } };
}
