import { redirect } from "next/navigation";
import { apiOrigin } from "../../api/admin/[...path]/handler";
import { requireOrganizationContext } from "../../../../../user-web/src/app/organization/workbench-access";
import { OwnerPanel } from "./owner-panel";
export const metadata = { title: "平台所有者后台" };
export const dynamic = "force-dynamic";
export default async function OwnerPage() {
  const context = await requireOrganizationContext(apiOrigin(), true);
  if (!context.owner) redirect("/web/organizations");
  return <OwnerPanel />;
}
