import type { Metadata } from "next";
import { WebsiteSupplyPanel } from "./supply-panel";
import { StaffPage } from "../staff-page";
export const metadata: Metadata = { title: "物资申请" };
export default function StaffSuppliesPage() {
  return (
    <StaffPage active="supplies" title="物资申请">
      <WebsiteSupplyPanel />
    </StaffPage>
  );
}
