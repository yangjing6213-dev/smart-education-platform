import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OwnerPanel } from "./owner-panel";
import { hasPlatformOwnerSession } from "./owner-session";

export const metadata: Metadata = {
  title: { absolute: "ENHE 平台所有者后台" },
  description: "ENHE 平台机构与授权管理。",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function OwnerPage() {
  if (!(await hasPlatformOwnerSession())) redirect("/admin/owner/login");
  return <OwnerPanel />;
}
