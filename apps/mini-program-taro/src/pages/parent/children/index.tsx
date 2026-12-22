import { Button, View } from "@tarojs/components";
import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import { useState } from "react";
import { DirectoryPanel } from "../../../directory/panel";
import { MiniPeopleSearch } from "../../../directory/people-search";
import { navigateBackOrRedirect } from "../../../navigation";
import "../home/index.css";

export default function ParentChildrenPage() {
  const [visible, setVisible] = useState(false);
  useDidShow(() => setVisible(true));
  useDidHide(() => setVisible(false));

  return (
    <View className="parent-learning-page">
      <Button className="parent-button parent-page-back"
        onClick={() => navigateBackOrRedirect(Taro.getCurrentPages().length, "/pages/parent/home/index",
          () => void Taro.navigateBack(), url => void Taro.redirectTo({ url }))}>返回首页</Button>
      {visible && (
        <>
          <MiniPeopleSearch role="PARENT" />
          <DirectoryPanel role="parent" />
        </>
      )}
    </View>
  );
}
