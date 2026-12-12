"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { WebsiteIdentity } from "@student-care/contracts";

type WebsiteSessionValue = WebsiteIdentity & { readonly attendanceEnabled?: boolean; readonly menuKey?: string };
const WebsiteSession = createContext<WebsiteSessionValue | null>(null);

export function WebsiteIdentityProvider({
  value,
  children,
}: {
  readonly value: WebsiteSessionValue;
  readonly children: ReactNode;
}) {
  return <WebsiteSession.Provider value={value}>{children}</WebsiteSession.Provider>;
}

export function useWebsiteIdentity(): WebsiteSessionValue | null {
  return useContext(WebsiteSession);
}
