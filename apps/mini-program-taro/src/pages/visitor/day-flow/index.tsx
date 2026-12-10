import { withPublicOrganization } from "../../../organization/public-boundary";
import Taro from "@tarojs/taro";
import { useState } from "react";
import { Button, Image, Text, View } from "@tarojs/components";
import "./index.css";

const DAY_FLOW_STEPS = [
  {
    time: "15:30",
    title: "到校整理",
    description: "整理随身物品，准备开始课后时光。",
  },
  {
    time: "16:00",
    title: "作业与阅读",
    description: "按自己的节奏完成学习任务，也留一点时间阅读。",
  },
  {
    time: "17:00",
    title: "兴趣活动",
    description: "参加轻松的动手活动，和同伴分享发现。",
  },
];

function VisitorDayFlow() {
  const [activeStep, setActiveStep] = useState(0);

  return (
    <View className="day-flow-page">
      <View className="mini-home-header">
        <Button
        className="return-button mini-home-return"
        onClick={() =>
          void Taro.redirectTo({ url: "/pages/visitor/home/index" })
        }
      >
        返回首页
      </Button>
      </View>

      <Image className="mini-page-banner" src="https://www.enhe-tongxin.com/assets/banner-day-flow.png" mode="widthFix" ariaLabel="同芯学园的一日陪伴" />
      <View className="day-flow-introduction">
        <Text className="day-flow-title">每一步都有老师的呵护陪伴</Text>
        <Text className="day-flow-intro">每个校区具体安排时间可能存在差异，以每个校区实际信息为准。</Text>
      </View>

      <View className="day-flow-list">
        {DAY_FLOW_STEPS.map((step, index) => (
          <Button
            key={step.time}
            className={`flow-step${activeStep === index ? " flow-step-active" : ""}`}
            onClick={() => setActiveStep(index)}
          >
            <Text className="flow-time">{step.time}</Text>
            <View className="flow-step-copy">
              <Text className="flow-step-title">{step.title}</Text>
              {activeStep === index ? (
                <Text className="flow-step-description">
                  {step.description}
                </Text>
              ) : null}
            </View>
            <Text className="flow-step-marker">
              {activeStep === index ? "✓" : "›"}
            </Text>
          </Button>
        ))}
      </View>

    </View>
  );
}

export default withPublicOrganization(VisitorDayFlow, "day-flow");
