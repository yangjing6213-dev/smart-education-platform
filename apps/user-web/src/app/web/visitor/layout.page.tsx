import type { ReactNode } from "react";
import { apiOrigin } from "../../api-local/[...path]/handler";
import { requireLegacyPublicSite } from "../../organization/workbench-access";
export const dynamic = "force-dynamic";
export default async function LegacyPublicLayout({ children }: { children: ReactNode }) {
  await requireLegacyPublicSite(apiOrigin());
  return children;
}
