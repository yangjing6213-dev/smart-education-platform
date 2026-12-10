import { apiOrigin } from "../../api-local/[...path]/handler";
import { requireOrganizationContext } from "../../organization/workbench-access";
import { OrganizationPicker } from "../../organization/context-panel";
export const dynamic = "force-dynamic";
export const metadata = { title: "选择机构" };
export default async function OrganizationsPage() {
  return <OrganizationPicker context={await requireOrganizationContext(apiOrigin(), false)} />;
}
