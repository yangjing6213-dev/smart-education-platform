import {AdminShell} from "../../admin-shell";
import {PersistentPlatformPanel} from "./persistent-platform-panel";
export const metadata={title:"平台运营"};
export default function Page(){return <AdminShell currentPath="/admin/platform-operations"><PersistentPlatformPanel/></AdminShell>;}
