import { Button, Image, Text, View } from "@tarojs/components";
import Taro, { useDidShow, useDidHide, useRouter, useShareAppMessage } from "@tarojs/taro";
import { useEffect, useRef, useState, type ComponentType } from "react";
import {
  applyOriginalFont,
  hasOriginalBrand,
  publicBrandImage,
  publicEntry,
} from "../auth/runtime-session";
import { entryFromQuery, sharePath, type PublicOrganization } from "./public-entry";
import "./organization.css";

type PublicProps = { organization?: PublicOrganization };
export function withPublicOrganization(Page: ComponentType<PublicProps>, route: string) {
  return function PublicOrganizationBoundary() {
    const params = useRouter().params;
    const [state, setState] = useState<typeof publicEntry.state>({
      organization: null,
      loading: true,
      error: "",
    });
    const generation = useRef(0),
      shown = useRef(false);
    async function refresh() {
      const attempt = ++generation.current;
      const explicit = entryFromQuery(params);
      const next = explicit.kind === "legacy" ? publicEntry.entry : explicit;
      setState({ organization: null, loading: true, error: "" });
      const result = await publicEntry.open(next);
      if (attempt !== generation.current || !shown.current) return;
      setState(result);
      if (result.organization?.available) applyOriginalFont(result.organization.publicRef);
      if (route === "home" && result.organization)
        void Taro.setNavigationBarTitle({ title: result.organization.name });
    }
    useDidShow(() => {
      shown.current = true;
      void refresh();
    });
    useDidHide(() => {
      shown.current = false;
      generation.current++;
      setState({ organization: null, loading: true, error: "" });
    });
    useEffect(() => {
      if (!shown.current) {
        shown.current = true;
        void refresh();
      }
      const timer = setInterval(() => {
        if (shown.current) void refresh();
      }, 45000);
      return () => {
        clearInterval(timer);
        shown.current = false;
        generation.current++;
      };
    }, []);
    useShareAppMessage(() => {
      const org = publicEntry.state.organization;
      return org
        ? { title: org.brand.shareText || org.name, path: sharePath(org.slug) }
        : { title: "机构服务", path: "/pages/visitor/home/index" };
    });
    const raw = state.organization;
    const org = raw
      ? {
          ...raw,
          brand: {
            ...raw.brand,
            logo: publicBrandImage(raw.brand.logo),
            hero: publicBrandImage(raw.brand.hero),
          },
        }
      : null;
    const login = () =>
      void Taro.navigateTo({ url: "/pages/auth/login/index" + (org ? "?slug=" + org.slug : "") });
    if (state.loading || !org || !org.available)
      return (
        <View className="org-page">
          <View className="org-card">
            <Text className="org-title">{org?.name || "机构服务"}</Text>
            <Text className="org-meta">
              {state.loading
                ? "正在确认机构入口…"
                : state.error || "服务暂不可用，请联系机构管理员。"}
            </Text>
            {org?.brand.phone && <Text className="org-meta">{org.brand.phone}</Text>}
            {!state.loading && (
              <>
                <Button className="org-primary" onClick={login}>
                  登录账号
                </Button>
                <Button className="mini-refresh-button" onClick={() => void refresh()}>
                  重新读取
                </Button>
              </>
            )}
          </View>
        </View>
      );
    const original = hasOriginalBrand(org.publicRef);
    if (original || ["teachers", "activities", "activity-detail", "meals"].includes(route))
      return <Page organization={org} />;
    const go = (part: string) =>
      void Taro.navigateTo({ url: "/pages/visitor/" + part + "/index?slug=" + org.slug });
    return (
      <View className="org-page">
        <View
          className="org-card"
          style={org.brand.color ? { borderTop: "6px solid " + org.brand.color } : undefined}
        >
          {org.brand.logo && (
            <Image
              className="org-logo"
              src={org.brand.logo}
              mode="aspectFit"
              ariaLabel={org.name}
            />
          )}
          <Text className="org-title">{org.brand.name || org.name}</Text>
          {org.brand.hero && (
            <Image
              className="org-hero"
              src={org.brand.hero}
              mode="widthFix"
              ariaLabel="机构首页图"
            />
          )}
          {org.brand.shareText && <Text className="org-meta">{org.brand.shareText}</Text>}
          {org.brand.address && <Text className="org-meta">地址　{org.brand.address}</Text>}
          {org.brand.phone && <Text className="org-meta">联系机构　{org.brand.phone}</Text>}
          <Button className="org-primary" onClick={login}>
            登录账号
          </Button>
          {org.publicRef && (
            <>
              <Button onClick={() => go("activities")}>机构活动</Button>
              <Button onClick={() => go("teachers")}>教师团队</Button>
              <Button onClick={() => go("meals")}>餐食安排</Button>
            </>
          )}
          <Button openType="share">分享机构入口</Button>
        </View>
      </View>
    );
  };
}
