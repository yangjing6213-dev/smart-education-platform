import { AdminShell } from "../../admin-shell";
import { CampusPrivacyPanel } from "./campus-privacy-panel";
export const metadata={title:"隐私申请审核"};
export default function Page(){return <AdminShell currentPath="/admin/privacy-requests"><CampusPrivacyPanel/></AdminShell>;}
