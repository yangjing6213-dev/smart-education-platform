import { withPublicOrganization } from "../../../organization/public-boundary";
import Taro from "@tarojs/taro";
import { useState } from "react";
import { campusServiceText } from "../../../public/campus-content-client";
import { usePublicCampusIntroductions } from "../../../public/use-campus-activities";
import { Button, Image, Picker, Text, Video, View } from "@tarojs/components";
import { dayPeriods, eveningNote } from "../../../../../../packages/brand-assets/school-day";
import "./index.css";

const art = "/assets/school-day/";
const filmUrl = __TARO_PUBLIC_ASSET_ORIGIN__.replace(/\/$/, "") + "/assets/day-mobile.mp4";

const DAY_FLOW_STEPS = [
  {
    key: "school",
    title: "放学接送",
    description: "请先与校区确认所在学校是否在接送范围内。遇到请假或放学时间变动，请提前联系老师。",
  },
  {
    key: "food",
    title: "课后点心",
    description: "是否提供点心、供应方式和当日食材，请以校区确认为准。如有食物过敏或忌口，请提前与负责老师单独沟通。",
  },
  {
    key: "book",
    title: "学习陪伴",
    description: "作业、阅读和自主练习如何安排？可以向老师了解适合孩子年级的学习节奏和反馈方式。",
  },
  {
    key: "sun",
    title: "安心离园",
    description: "由监护人或经确认的受托人接孩子。临时变更接送人，请监护人提前联系校区老师。遇到异常，请由值班老师联系监护人核实后再交接。",
  },
];

function VisitorDayFlow() {
  const params = Taro.getCurrentInstance().router?.params;
  const step = params?.step;
  const { introductions, campusNames, error } = usePublicCampusIntroductions();
  const [campus, setCampus] = useState(() => {
    try {
      return decodeURIComponent(params?.campus ?? "");
    } catch {
      return "";
    }
  });
  const selected = campusNames.includes(campus) ? campus : "";
  const service = campusServiceText(introductions?.find(item => item.name === selected));
  const steps = [...DAY_FLOW_STEPS].sort((a, b) => Number(b.key === step) - Number(a.key === step));
  const [activeStep, setActiveStep] = useState(0);
  const [period, selectPeriod] = useState(dayPeriods[1]!);
  const [film, setFilm] = useState<"closed" | "playing" | "error">("closed");
  const journal = (
    <View className={`day-journal day-journal-${period.photo}`}>
      <Image src={art + "title.png"} className="day-title" mode="widthFix" ariaLabel="学园的一天" />
      <View className="day-tabs" ariaRole="tablist" ariaLabel="选择托管时段">
        {dayPeriods.map(item => (
          <View key={item.name} className={period === item ? "day-tab selected" : "day-tab"}
            ariaRole="tab" ariaSelected={period === item} onClick={() => selectPeriod(item)}>
            {item.name}
          </View>
        ))}
      </View>
      <View className="day-print">
        <View className="day-tape" aria-hidden />
        <View className="day-crop">
          <Image className="day-photo" src={art + period.photo + ".webp"} webp mode="aspectFill" ariaLabel={period.alt} />
        </View>
        {film === "error" && <Text className="day-error" aria-live="polite">动画暂时无法播放，仍可查看作息。</Text>}
        <Button className="day-watch" size="mini" onClick={() => setFilm("playing")}>
          {film === "error" ? "重新播放" : "观看动画"}
        </Button>
      </View>
      <View aria-live="polite" ariaLabel={period.name + "作息"}>
        {period.moments.map(item => (
          <View key={item.time} className="day-row">
            <Image src={art + item.icon + ".png"} className="day-marker" mode="aspectFit" aria-hidden />
            <Text className="day-time">{item.time}</Text>
            <View className="day-copy">
              <Text className={item.highlight ? "day-highlight" : ""}>{item.label}</Text>
              {item.detail && <Text className="day-detail">{item.detail}</Text>}
            </View>
          </View>
        ))}
      </View>
      {period.evening && (
        <View className="day-note">
          <Image src={art + "plane.png"} className="day-plane" mode="aspectFit" aria-hidden />
          <View><Text className="day-note-title">趣味小课堂</Text><Text>{eveningNote}</Text></View>
        </View>
      )}
    </View>
  );
  const fromService = DAY_FLOW_STEPS.some(item => item.key === step);

  function returnHome() {
    const pages = Taro.getCurrentPages();
    if (pages[pages.length - 2]?.route === "pages/visitor/home/index") {
      void Taro.navigateBack();
    } else {
      void Taro.redirectTo({ url: "/pages/visitor/home/index" });
    }
  }

  return (
    <View className="day-flow-page">
      <View className="mini-home-header">
        <Button
        className="return-button mini-home-return"
        onClick={returnHome}
      >
        返回首页
      </Button>
      </View>

      {!fromService && journal}
      <View className="day-flow-introduction">
        <Picker mode="selector" range={["还不确定", ...campusNames]} value={campusNames.indexOf(selected) + 1}
          onChange={event => setCampus(campusNames[Number(event.detail.value) - 1] ?? "")}>
          <View className="mini-field">{selected || "选择校区查看服务"} ▼</View>
        </Picker>
        <Text className="day-flow-intro">{service || "工作日和假期的服务时段以每个校区实际信息为准。"}</Text>
        {error && <Text aria-live="polite">{error}</Text>}
      </View>

      <View className="day-flow-list">
        {steps.map((step, index) => (
          <View key={step.key}>
          <Button
            className={`flow-step${activeStep === index ? " flow-step-active" : ""}`}
            onClick={() => setActiveStep(index)}
          >
            <View className="flow-step-copy">
              <Text className="flow-step-title">{step.title}</Text>
              {activeStep === index ? (
                <Text className="flow-step-description">
                  {step.description}
                </Text>
              ) : null}
            </View>
            <Text className="flow-step-marker">
              {activeStep === index ? "✓" : "▸"}
            </Text>
          </Button>
          {activeStep === index && step.key === "food" && (
            <Button className="day-meal-link" onClick={() => void Taro.navigateTo({ url: "/pages/visitor/meals/index" })}>查看食谱</Button>
          )}
          </View>
        ))}
      </View>
      {fromService && journal}
      <Button className="mini-primary" onClick={() => void Taro.navigateTo({ url: "/pages/visitor/contact/index" + (selected ? "?campus=" + encodeURIComponent(selected) : "") })}>预约咨询</Button>
      {film === "playing" && (
        <View className="day-cinema" catchMove>
          <Video className="day-video" src={filmUrl} autoplay controls objectFit="contain"
            title="学园的一天" onError={() => setFilm("error")} />
          <Text className="day-credits">动画由 AI 辅助制作</Text>
          <Button size="mini" onClick={() => setFilm("closed")}>关闭动画</Button>
        </View>
      )}
    </View>
  );
}

export default withPublicOrganization(VisitorDayFlow, "day-flow");
