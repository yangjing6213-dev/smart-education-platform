import type { ReactNode } from "react";
import { requireWebsiteIdentity } from "../../website-session";
import { WebsiteIdentityProvider } from "../website-session-context";

export default async function ParentLayout({ children }: { readonly children: ReactNode }) {
  const identity = await requireWebsiteIdentity("parent");
  return <WebsiteIdentityProvider value={identity}><div className="workspace-standard" data-workspace-role="parent">{children}</div></WebsiteIdentityProvider>;
}
