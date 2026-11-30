import type { InviteRole, InviteSessionSnapshot } from "./invite-session";

const supportedRoles: readonly InviteRole[] = ["ADMIN", "STAFF", "PARENT"];

export function authorizedRoles(
  snapshot: Pick<InviteSessionSnapshot, "status" | "roles">,
): InviteRole[] {
  if (snapshot.status !== "READY") return [];
  const role = supportedRoles.find((role) => snapshot.roles.includes(role));
  return role ? [role] : [];
}

export function hasRoleAccess(
  snapshot: Pick<InviteSessionSnapshot, "status" | "roles">,
  requiredRole: InviteRole,
): boolean {
  return authorizedRoles(snapshot).includes(requiredRole);
}
