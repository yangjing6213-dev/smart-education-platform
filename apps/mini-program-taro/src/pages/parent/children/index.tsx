import { Button, View } from "@tarojs/components";
import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import { useState } from "react";
import { DirectoryPanel } from "../../../directory/panel";
import { MiniPeopleSearch } from "../../../directory/people-search";
import "../home/index.css";

export default function ParentChildrenPage() {
  const [visible, setVisible] = useState(false);
  useDidShow(() => setVisible(true));
  useDidHide(() => setVisible(false));

  return (
    <View className="parent-learning-page">
      <Button className="parent-return" onClick={() => void Taro.reLaunch({ url: "/pages/parent/home/index" })}>返回首页</Button>
      {visible && (
        <>
          <MiniPeopleSearch role="PARENT" />
          <DirectoryPanel role="parent" />
        </>
      )}
    </View>
  );
}
