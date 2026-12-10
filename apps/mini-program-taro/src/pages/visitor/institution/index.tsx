import { withPublicOrganization } from "../../../organization/public-boundary";
import Taro from "@tarojs/taro";
import { Button, Image, Text, View } from "@tarojs/components";
import { INSTITUTION_CULTURE, INSTITUTION_INTRODUCTION } from "../../../public/institution-profile";
import "../public-info.css";

function VisitorInstitution() {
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
