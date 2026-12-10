import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { LearningInstitutionSettingPanel } from "../institution/learning-institution-setting-panel";

export const metadata: Metadata = { title: "学习辅助" };
export const dynamic = "force-dynamic";

export default function LearningPage() {
  return (
    <AdminShell currentPath="/admin/learning">
      <LearningInstitutionSettingPanel />
    </AdminShell>
  );
}
