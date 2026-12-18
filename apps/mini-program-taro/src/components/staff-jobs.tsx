import { Button, View } from "@tarojs/components";
import Taro from "@tarojs/taro";

export function StaffJobs({ disabled = false }: { disabled?: boolean }) {
  function goBack() {
    const url = "/pages/staff/workbench/index";
    const pages = Taro.getCurrentPages();
    const index = pages.map(page => "/" + page.route).lastIndexOf(url);
    if (index < 0) void Taro.redirectTo({ url });
    else if (index < pages.length - 1) void Taro.navigateBack({ delta: pages.length - 1 - index });
  }
  return <View className="mini-staff-jobs">
    <Button className="staff-return" disabled={disabled} onClick={goBack}>返回工作台</Button>
  </View>;
}
