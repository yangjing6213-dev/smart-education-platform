import { AdminShell } from "../../admin-shell";
import { CampusConsentPanel } from "./campus-consent-panel";
export const metadata={title:"数据授权与留存复核"};
export default function Page(){return <AdminShell currentPath="/admin/consent-review"><CampusConsentPanel/></AdminShell>;}
