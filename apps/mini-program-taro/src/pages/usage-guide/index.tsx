import { Button, Image, Text, View } from "@tarojs/components";
import Taro, { useDidHide, useDidShow, useUnload } from "@tarojs/taro";
import { useRef, useState } from "react";
import { MINI_USAGE_GUIDES } from "../../../../../packages/contracts/src/mini-usage-guide";
import { USAGE_GUIDE_ROLES, type UsageGuideRole } from "../../../../../packages/contracts/src/usage-guide";
import type { InviteRole } from "../../auth/invite-session";
import { useOrganizationPageSession } from "../../auth/runtime-session";
import "./index.css";

const guideRoles: Readonly<Record<InviteRole, UsageGuideRole>> = {
  PARENT: "parent",
  STAFF: "staff",
  ADMIN: "admin",
};
const workbenches: Readonly<Record<UsageGuideRole, string>> = {
  parent: "/pages/parent/home/index",
  staff: "/pages/staff/workbench/index",
  admin: "/pages/admin/community/index",
};

export default function UsageGuidePage() {
  const inviteSession = useOrganizationPageSession();
  const [view, setView] = useState<UsageGuideRole | "loading" | "error" | "login">("loading");
  const [expanded, setExpanded] = useState<number | null>(0);
  const request = useRef(0);
  const lastReader = useRef("");

  async function checkSession() {
    const current = ++request.current;
    setView("loading");
    try {
      const session = await inviteSession.restore();
      if (current !== request.current) return;
      const role = session.roles[0];
      if (session.status === "READY" && role) {
        const reader = [role, inviteSession.preferenceActor?.(), inviteSession.organization?.selected?.id].join("/");
        if (lastReader.current !== reader) setExpanded(0);
        lastReader.current = reader;
        setView(guideRoles[role]);
      } else if (session.status === "SIGNED_OUT") {
        lastReader.current = "";
        setView("login");
        await Taro.redirectTo({ url: "/pages/auth/login/index" });
      } else {
        setView("error");
      }
    } catch {
      if (current === request.current) setView("error");
    }
  }

  useDidShow(() => void checkSession());
  useDidHide(() => {
    request.current++;
    setView("loading");
  });
  useUnload(() => { request.current++; });

  if (view === "loading" || view === "error" || view === "login") {
    return (
      <View className="usage-guide-page">
        <View className="usage-guide-intro">
          <Text className="usage-guide-title">使用指导</Text>
          <Text className="usage-guide-label" aria-live="polite">
            {view === "loading" ? "正在核对登录状态…" : view === "login" ? "请先登录。" : "暂时无法核对账号身份，请重试。"}
          </Text>
          {view === "error" ? (
            <Button className="mini-refresh-button" onClick={() => void checkSession()}>重试</Button>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View className={view === "staff" ? "usage-guide-page staff-surface" : "usage-guide-page"}>
      {view === "parent" && (
        <Button className="parent-return" onClick={() => void Taro.reLaunch({ url: "/pages/parent/home/index" })}>返回首页</Button>
      )}
      {view === "staff" && (
        <Button className="staff-return" onClick={() => void Taro.redirectTo({ url: workbenches[view] })}>返回工作台</Button>
      )}
      <View className="usage-guide-intro">
        <Text className="usage-guide-title">使用指导</Text>
        <Text className="usage-guide-label">{USAGE_GUIDE_ROLES[view]}的小程序操作步骤。</Text>
      </View>
      {MINI_USAGE_GUIDES[view].map((section, index) => {
        const open = expanded === index;
        const screenshot = section.screenshot;
        const screenshotUrl = screenshot ? "/pages/usage-guide/assets/" + screenshot.file : "";
        return (
          <View className="usage-guide-chapter" key={section.title}>
            <Button
              className="usage-guide-chapter-toggle"
              ariaLabel={(open ? "收起" : "展开") + section.title}
              onClick={() => setExpanded(open ? null : index)}
            >
              <Text>{section.title}</Text>
              <Text className="usage-guide-chapter-action">{open ? "收起" : "展开"}</Text>
            </Button>
            {open ? (
              <View className="usage-guide-chapter-body">
                {section.steps.map((step, stepIndex) => (
                  <View className="usage-guide-step" key={step}>
                    <Text className="usage-guide-step-number">{stepIndex + 1}.</Text>
                    <Text>{step}</Text>
                  </View>
                ))}
                <Text className="usage-guide-outcome">完成后　{section.result}</Text>
                {section.help ? <Text className="usage-guide-outcome">遇到问题　{section.help}</Text> : null}
                {screenshot ? (
                  <View className="usage-guide-screenshot">
                    <Button
                      className="usage-guide-screenshot-open"
                      ariaLabel={"查看大图 " + screenshot.alt}
                      onClick={() => void Taro.previewImage({ current: screenshotUrl, urls: [screenshotUrl] })}
                    >
                      <Image className="usage-guide-screenshot-image" src={screenshotUrl} mode="widthFix" ariaLabel={screenshot.alt} />
                    </Button>
                    <Text>{screenshot.alt}（模拟资料） · 点击放大</Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      })}
      {view === "admin" && <Button className="usage-guide-back" onClick={() => void Taro.redirectTo({ url: workbenches[view] })}>返回工作台</Button>}
    </View>
  );
}
