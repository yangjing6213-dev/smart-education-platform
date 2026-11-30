"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { WebsiteIdentity } from "@student-care/contracts";

const WebsiteSession = createContext<WebsiteIdentity | null>(null);

export function WebsiteIdentityProvider({
  value,
  children,
}: {
  readonly value: WebsiteIdentity;
  readonly children: ReactNode;
}) {
  return <WebsiteSession.Provider value={value}>{children}</WebsiteSession.Provider>;
}

export function useWebsiteIdentity(): WebsiteIdentity | null {
  return useContext(WebsiteSession);
}
