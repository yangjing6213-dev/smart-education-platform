import { withPublicOrganization } from "../../../organization/public-boundary";
import Taro from "@tarojs/taro";
import { Button, Image, Text, View } from "@tarojs/components";
import { useEffect, useState } from "react";
import { loadPublicCommunity, publicCommunityUrl } from "../../../community/client";
import type { PublicCommunity } from "../../../../../../packages/contracts/src/website-community";
function TeachersPage() {
  const [data, setData] = useState<PublicCommunity | null>(null),
    [message, setMessage] = useState("正在读取…");
  async function load() {
    try {
      setData(await loadPublicCommunity());
      setMessage("");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "教师资料暂时无法读取。");
    }
  }
  useEffect(() => {
    void load();
  }, []);
  return (
    <View className="community-mini">
      <View className="mini-home-header"><Button className="mini-home-return" onClick={() => void Taro.reLaunch({ url: "/pages/visitor/home/index" })}>返回首页</Button></View>
      <View className="mini-page-hero">
        <Text className="mini-title">教师团队</Text>
        <Text>用心陪伴孩子成长。</Text>
      </View>
      <Text aria-live="polite">{message}</Text>
      {message ? <Button className="mini-refresh-button" onClick={() => void load()}>重新读取</Button> : null}
      {data?.teachers.map((row) => (
        <View className="mini-community-row" key={row.id}>
          {row.has_photo ? (
            <Image
              className="mini-teacher-photo"
              src={publicCommunityUrl("/teachers/" + row.id + "/photo")}
              mode="aspectFit"
              ariaLabel={row.name + "的照片"}
            />
          ) : null}
          <Text className="mini-section-title">{row.name}</Text>
          <Text>学历：{row.education}</Text>
          <Text>职位：{row.position}</Text>
          <Text>专长：{row.specialties}</Text>
        </View>
      ))}
      {data && !data.teachers.length ? <Text>教师资料整理中。</Text> : null}
    </View>
  );
}

export default withPublicOrganization(TeachersPage, "teachers");
