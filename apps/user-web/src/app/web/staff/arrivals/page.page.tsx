import { ArrivalsPanel } from "./arrivals-panel";
import { StaffPage } from "../staff-page";

export const metadata = { title: "登记到校" };

export default function Page() {
  return (
    <StaffPage active="arrivals" title="登记到校">
      <header data-page-hero>
        <h1>登记到校</h1>
      </header>
      <ArrivalsPanel />
    </StaffPage>
  );
}
