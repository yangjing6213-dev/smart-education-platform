import type { PrismaClient } from "../generated/prisma/client.js";

// The initial explicit grant proves the legacy installation was provisioned before routing traffic.
// Subsequent deliberate expiry or suspension of that tenant must not prevent other tenants from starting.
export async function verifyLegacyLicensingBinding(
  db: PrismaClient,
  tenantId: string,
  publicRef: string | undefined,
) {
  const unavailable = "Existing institution licensing setup is incomplete.";
  if (!publicRef) throw new Error(unavailable);
  const [result] = await db.$queryRaw<{ ready: boolean }[]>`SELECT
    (SELECT count(*)=1 AND bool_and(c.tenant_id=${tenantId}::uuid) FROM campuses c WHERE c.public_profile_ref=${publicRef})
    AND EXISTS(SELECT 1 FROM organization_licenses l WHERE l.tenant_id=${tenantId}::uuid)
    AND EXISTS(SELECT 1 FROM organization_authorization_events e WHERE e.tenant_id=${tenantId}::uuid AND e.action='INITIAL_GRANT' AND e.result='SUCCESS')
    AND EXISTS(SELECT 1 FROM licensing_platform_owners p JOIN users u ON u.id=p.user_id JOIN invite_auth_accounts a ON a.user_id=p.user_id WHERE u.status='ACTIVE')
    AS ready`;
  if (!result?.ready) throw new Error(unavailable);
}
