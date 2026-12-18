import { View } from "@tarojs/components";
import { StaffJobs } from "../../../components/staff-jobs";
import { DirectoryPanel } from "../../../directory/panel";
export default function Page() {
  return <View className="staff-surface staff-shared-page"><StaffJobs /><DirectoryPanel role="staff" /></View>;
}
