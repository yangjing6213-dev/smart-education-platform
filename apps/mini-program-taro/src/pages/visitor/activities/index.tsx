import type { PublicOrganization } from "../../../organization/public-entry";
import { withPublicOrganization } from "../../../organization/public-boundary";
import Taro from "@tarojs/taro";
import { useMemo, useState } from "react";
import { Button,Image, Picker, Text, View } from "@tarojs/components";
import {
  filterPublishedCampusActivities,publicCampusContentUrl,
} from "../../../public/campus-content-client";
import {usePublicCampusActivities} from "../../../public/use-campus-activities";
import "./index.css";

function VisitorActivities({organization}: {organization?:PublicOrganization} = {}) {
  const [selectedDate, setSelectedDate] = useState("");
  const {activities:published,error,loading,reload}=usePublicCampusActivities();
  const activities = useMemo(
    () => filterPublishedCampusActivities(published??[], selectedDate),
    [published,selectedDate],
  );

  return (
    <View className="activities-page">
      <View className="mini-home-header">
        <Button
        className="activities-return-button mini-home-return"
        onClick={() =>
          void Taro.redirectTo({ url: "/pages/visitor/home/index" })
        }
      >
        返回首页
      </Button>
      </View>

      <View className="activities-heading">
        <Text className="activities-eyebrow">{organization?.name || "机构"} · 访客公开信息</Text>
        <Text className="activities-title">活动分享</Text>
        <Text className="activities-intro">
          看看课后时光里的创作、阅读与小小发现。
        </Text>
      </View>

      <View className="activities-filter-row">
        <Picker
          mode="date"
          value={selectedDate}
          onChange={(event) => setSelectedDate(String(event.detail.value))}
        >
          <View className="activities-date-picker">
            <Text className="activities-filter-label">日期筛选</Text>
            <Text className="activities-filter-value">
              {selectedDate || "选择日期"}
            </Text>
          </View>
        </Picker>
        {selectedDate ? (
          <Button
            className="activities-clear-button"
            onClick={() => setSelectedDate("")}
          >
            清除筛选
          </Button>
        ) : null}
      </View>

      {loading?<Text aria-live="polite">正在读取最新活动…</Text>:null}
      {error?<View><Text aria-live="polite">{error}</Text><Button className="mini-refresh-button" onClick={()=>void reload()}>重新读取活动</Button></View>:null}

      {activities.length > 0 ? (
        <View className="activities-list">
          {activities.map((activity) => {
            const cover = activity.images.find(item => item.mime.startsWith("image/"));
            return (
            <Button
              key={activity.id}
              className="activity-card"
              onClick={() =>
                void Taro.navigateTo({
                  url: `/pages/visitor/activity-detail/index?id=${encodeURIComponent(activity.id)}`,
                })
              }
            >
              <View className="activity-card-topline">
                <Text className="activity-category">校园活动</Text>
                <Text className="activity-date">{activity.startDate} 至 {activity.endDate}</Text>
              </View>
              {cover?<Image src={publicCampusContentUrl("media/"+cover.id)} className="activity-cover" mode="aspectFill" ariaLabel={cover.alt}/>:null}
              <Text className="activity-title">{activity.title}</Text>
              <Text className="activity-summary">{activity.summary}</Text>
              <Text className="activity-open">查看活动 ▶</Text>
            </Button>
            );
          })}
        </View>
      ) : !loading&&!error?(
        <View className="activities-empty-state">
          <Text className="activities-empty-title">{selectedDate?"这一天暂无活动":"活动整理中"}</Text>
          <Text className="activities-empty-copy">
            {selectedDate?"可更换日期，或清除筛选查看已发布活动。":"最新活动发布后会显示在这里。"}
          </Text>
        </View>
      ):null}
    </View>
  );
}

export default withPublicOrganization(VisitorActivities, "activities");
