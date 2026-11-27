import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { ProviderPanel } from "./provider-panel";

export const metadata: Metadata = { title: "模型供应商" };

export default function ModelProvidersPage() {
  return (
    <AdminShell currentPath="/admin/model-providers">
      <ProviderPanel />
    </AdminShell>
  );
}
