import { withPublicOrganization } from "../../../organization/public-boundary";
import { useState } from "react";
import Taro from "@tarojs/taro";
import { Button, Image, Text, View } from "@tarojs/components";
import { INSTITUTION_CULTURE, INSTITUTION_INTRODUCTION } from "../../../public/institution-profile";
import { campusServiceText } from "../../../public/campus-content-client";
import { usePublicCampusIntroductions } from "../../../public/use-campus-activities";
import { CampusScenes } from "../../../components/campus-scenes";
import "./index.css";

const scenes = {
  愿景: { file: "welcome.jpg", label: "背着书包走进同芯" },
  使命: { file: "read.jpg", label: "两个小伙伴一起读书" },
  价值观: { file: "walk.jpg", label: "放学时在校门口挥手" },
};

function StoryImage({ file, label, styleName = "scene" }: {
  file: string;
  label: string;
  styleName?: "title" | "subtitle" | "cover" | "scene";
}) {
  const [status, setStatus] = useState<"loading" | "loaded" | "failed">("loading");
  if (status === "failed") {
    return styleName === "title" || styleName === "subtitle"
      ? <Text className={`story-${styleName} story-fallback`}>{label}</Text>
      : null;
  }
  return (
    <Image
      className={`story-${styleName}${status === "loaded" ? " story-loaded" : ""}`}
      src={`https://www.enhe-tongxin.com/assets/reader/${file}`}
      mode="widthFix"
      ariaLabel={label}
      onLoad={({ detail }) => setStatus(Number(detail.width) > 0 && Number(detail.height) > 0 ? "loaded" : "failed")}
      onError={() => setStatus("failed")}
    />
  );
}

function VisitorInstitution() {
  const { introductions, campusNames, error } = usePublicCampusIntroductions();
  return (
    <View className="public-info-page institution-story">
      {Taro.getCurrentPages().length <= 1 && (
        <View className="mini-home-header">
          <Button
            className="return-button mini-home-return"
            onClick={() => void Taro.redirectTo({ url: "/pages/visitor/home/index" })}
          >
            返回首页
          </Button>
        </View>
      )}

      <StoryImage file="title.png" label="学园介绍" styleName="title" />
      <StoryImage file="subtitle.png" label="一起读书，一起长大" styleName="subtitle" />
      <StoryImage file="cover.jpg" label="两个小伙伴共读一本书" styleName="cover" />
      <Text className="story-intro">{INSTITUTION_INTRODUCTION}</Text>
      <CampusScenes />

      <View ariaLabel="企业文化">
        {INSTITUTION_CULTURE.map(({ title, description }) => {
          if (title === "理念") return null;
          const lines = title === "愿景" ? description.replace("，", "，\n")
            : title === "价值观" ? description.replace(/。(?!$)/gu, "。\n") : description;
          return (
            <View key={title} className="story-chapter">
              <StoryImage {...scenes[title]} />
              <View className="story-heading">
                <View className="story-leaves" /><Text>{title}</Text><View className="story-leaves" />
              </View>
              <Text className={title === "使命" ? "story-copy story-mission" : "story-copy"}>{lines}</Text>
            </View>
          );
        })}
      </View>

      {error && <Text aria-live="polite">{error}</Text>}
      {campusNames.length > 0 && (
        <View className="public-info-section">
          <Text className="public-info-section-title">同芯校区介绍</Text>
          {campusNames.map(name => {
            const campus = introductions?.find(item => item.name === name);
            return (
              <View className="public-info-card" key={name}>
                <Text className="public-info-card-title">{name}</Text>
                <Text className="public-info-card-copy">{[campus?.description, campusServiceText(campus)].filter(Boolean).join("\n")}</Text>
                <Button onClick={() => void Taro.navigateTo({ url: "/pages/visitor/contact/index?campus=" + encodeURIComponent(name) })}>咨询{name}</Button>
              </View>
            );
          })}
        </View>
      )}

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
