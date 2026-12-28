"use client";

import { MessageSquare } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { WebsiteInbox } from "../../../../packages/brand-assets/website-navigation";

export function InboxButton({ children, inHeader = false }: { readonly children: ReactNode; readonly inHeader?: boolean }) {
  // Root layouts persist across navigation. Discard the open dialog and its data on every route change.
  const pathname = usePathname();
  // The member header can mount after the root layout. It owns its button from first render.
  if (!inHeader && (pathname === "/web/account" || pathname === "/web/usage-guide" ||
    pathname?.startsWith("/web/staff/") || pathname?.startsWith("/web/parent/"))) return null;
  return <InboxDialog key={pathname}>{children}</InboxDialog>;
}

function InboxDialog({ children }: { readonly children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <WebsiteInbox id="website-inbox" open={open} onOpenChange={setOpen}
      icon={<MessageSquare size={19} aria-hidden="true" />}>
      {children}
    </WebsiteInbox>
  );
}
