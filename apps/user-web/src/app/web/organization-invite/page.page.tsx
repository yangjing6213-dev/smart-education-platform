import { apiOrigin } from "../../api-local/[...path]/handler";
import { readOrganization } from "../../organization/workbench-access";
import { InviteForm } from "./invite-form";
export const dynamic = "force-dynamic";
export const metadata = {
  title: { absolute: "接受机构管理员邀请" },
  referrer: "no-referrer" as const,
  robots: { index: false, follow: false },
};
export default async function InvitePage() {
  const context = await readOrganization(apiOrigin(), "context", false);
  return <InviteForm initialSignedIn={!!context.data} />;
}
