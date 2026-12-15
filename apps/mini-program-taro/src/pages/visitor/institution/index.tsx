import { withPublicOrganization } from "../../../organization/public-boundary";
import Taro from "@tarojs/taro";
import { Button, Image, Text, View } from "@tarojs/components";
import { INSTITUTION_CULTURE, INSTITUTION_INTRODUCTION } from "../../../public/institution-profile";
import { campusServiceText } from "../../../public/campus-content-client";
import { usePublicCampusIntroductions } from "../../../public/use-campus-activities";
import "../public-info.css";

function VisitorInstitution() {
  const { introductions, campusNames, error } = usePublicCampusIntroductions();
  return (
    <View className="public-info-page">
      <View className="mini-home-header">
        <Button
        className="return-button mini-home-return"
        onClick={() => void Taro.redirectTo({ url: "/pages/visitor/home/index" })}
      >
        返回首页
      </Button>
      </View>

      <Image className="mini-page-banner" src="https://www.enhe-tongxin.com/assets/banner-institution.png" mode="widthFix" ariaLabel="学园介绍" />
      <View className="public-info-section"><Text className="public-info-summary">{INSTITUTION_INTRODUCTION}</Text></View>
      <View className="public-info-section">
        <Text className="public-info-section-title">选择意向校区</Text>
        {error && <Text aria-live="polite">{error}</Text>}
        {introductions?.length === 0 && <Text>校区介绍整理中，具体服务请向校区确认。</Text>}
        {campusNames.map(name => {
          const campus = introductions?.find(item => item.name === name);
          return <View className="public-info-card" key={name}>
          <Text className="public-info-card-title">{name}</Text>
          <Text className="public-info-card-copy">{[campus?.description, campusServiceText(campus)].filter(Boolean).join("\n")}</Text>
          <Button onClick={() => void Taro.navigateTo({ url: "/pages/visitor/contact/index?campus=" + encodeURIComponent(name) })}>咨询{name}</Button>
        </View>;
        })}
        <Button onClick={() => void Taro.navigateTo({ url: "/pages/visitor/contact/index" })}>还不确定，先咨询</Button>
      </View>
      <Button onClick={() => void Taro.navigateTo({ url: "/pages/visitor/teachers/index" })}>认识教师团队</Button>

      <View className="public-info-section">
        <Text className="public-info-section-title">企业文化</Text>
        <View className="public-info-card-list">
          {INSTITUTION_CULTURE.map(({ title, description }) => (
            <View className="public-info-card" key={title}>
              <Text className="public-info-card-title">{title}</Text>
              <Text className="public-info-card-copy">{description}</Text>
            </View>
          ))}
        </View>
      </View>

      <View className="public-info-actions">
        <Button
          className="public-info-action"
          onClick={() => void Taro.navigateTo({ url: "/pages/visitor/meals/index" })}
        >
          查看餐食安排
        </Button>
        <Button
          className="public-info-action public-info-action-primary"
          onClick={() => void Taro.navigateTo({ url: "/pages/visitor/day-flow/index" })}
        >
          查看一日陪伴
        </Button>
        <Button
          className="public-info-action"
          onClick={() => void Taro.navigateTo({ url: "/pages/visitor/home-school/index" })}
        >
          了解家校共育
        </Button>
      </View>
    </View>
  );
}

export default withPublicOrganization(VisitorInstitution, "institution");
