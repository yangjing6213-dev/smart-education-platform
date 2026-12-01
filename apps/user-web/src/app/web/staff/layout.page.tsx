import type { ReactNode } from "react";
import { requireWebsiteIdentity } from "../../website-session";
import { WebsiteIdentityProvider } from "../website-session-context";

export default async function StaffLayout({ children }: { readonly children: ReactNode }) {
  const identity = await requireWebsiteIdentity("staff");
  return <WebsiteIdentityProvider value={identity}><div className="workspace-standard" data-workspace-role="staff">{children}</div></WebsiteIdentityProvider>;
}
