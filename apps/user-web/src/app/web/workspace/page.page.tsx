import { redirect } from "next/navigation";
import { requireWebsiteIdentity } from "../../website-session";

export default async function WorkspacePage() {
  const identity = await requireWebsiteIdentity();
  redirect(identity.workbenchHref);
}
