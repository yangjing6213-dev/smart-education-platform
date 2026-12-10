import { withPublicOrganization } from "../../../organization/public-boundary";
import Taro, { useRouter } from "@tarojs/taro";
import { Button, Image, Text, Video, View } from "@tarojs/components";
import { getPublishedCampusActivity,publicCampusContentUrl } from "../../../public/campus-content-client";
import {usePublicCampusActivities} from "../../../public/use-campus-activities";
import { navigateBackOrRedirect } from "../../../navigation";
import "./index.css";

function VisitorActivityDetail() {
  const router = useRouter();
  const rawId = router.params?.id;
  const {activities,error,loading,reload}=usePublicCampusActivities();
  const activity = getPublishedCampusActivity(activities??[],typeof rawId === "string" ? rawId : "");

  return (
    <View className="activity-detail-page">
      <Button
        className="activity-detail-return"
        onClick={() =>
          navigateBackOrRedirect(
            Taro.getCurrentPages().length,
            "/pages/visitor/activities/index",
            () => void Taro.navigateBack(),
            (url) => void Taro.redirectTo({ url }),
          )
        }
      >
        ◀ 活动列表
      </Button>

      {loading?<Text aria-live="polite">正在读取活动…</Text>:null}
      {error?<View><Text aria-live="polite">{error}</Text><Button className="mini-refresh-button" onClick={()=>void reload()}>重新读取活动</Button></View>:null}
      {activity ? (
        <View className="activity-detail-card">
          <Text className="activity-detail-eyebrow">
            校园活动 · {activity.startDate} 至 {activity.endDate}
          </Text>
          <Text className="activity-detail-title">{activity.title}</Text>
          <Text className="activity-detail-summary">{activity.summary}</Text>
          <Text className="activity-detail-summary">{activity.location}</Text>
          {activity.images.map(media => media.mime === "video/mp4"
            ? <Video key={media.id} src={publicCampusContentUrl("media/" + media.id)} className="activity-detail-video" controls objectFit="contain" title={media.alt} />
            : <Image key={media.id} src={publicCampusContentUrl("media/" + media.id)} className="activity-detail-image" mode="widthFix" ariaLabel={media.alt} />)}
          <View className="activity-detail-body">
            {activity.body.split(/\n+/u).map((paragraph,index) => (
              <Text className="activity-detail-paragraph" key={index}>
                {paragraph}
              </Text>
            ))}
          </View>
        </View>
      ) : !loading&&!error?(
        <View className="activity-detail-card">
          <Text className="activity-detail-title">未找到这条活动</Text>
          <Text className="activity-detail-summary">
            这条活动可能已下架，请返回活动列表重新选择。
          </Text>
        </View>
      ):null}
    </View>
  );
}

export default withPublicOrganization(VisitorActivityDetail, "activity-detail");
