import { redirect } from "next/navigation";
import { apiOrigin } from "../../api-local/[...path]/handler";
import { organizationAccess } from "../../organization/workbench-access";
import { roleHome } from "../../organization/licensing-client";
import { OrganizationUnavailable } from "../../organization/context-panel";

export default async function WorkspacePage({ searchParams }: {
  searchParams: Promise<{ organization?: string | string[] }>;
}) {
  const {org,status}=await organizationAccess(apiOrigin(),false);
  const { organization } = await searchParams;
  if (organization !== undefined && organization !== org.publicRef) redirect("/web/organizations");
  if(status.status!=="ACTIVE"){
    if(org.role==="INSTITUTION_ADMIN") redirect("/admin/licensing");
    return <OrganizationUnavailable org={org} status={status}/>;
  }
  redirect(roleHome(org.role));
}
