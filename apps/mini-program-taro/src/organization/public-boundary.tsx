import { Button, Image, Text, View } from "@tarojs/components";
import Taro, { useDidShow, useDidHide, useRouter, useShareAppMessage } from "@tarojs/taro";
import { useEffect, useRef, useState, type ComponentType } from "react";
import {
  hasOriginalBrand,
  publicBrandImage,
  publicEntry,
} from "../auth/runtime-session";
import { entryFromQuery, sharePath, type PublicOrganization } from "./public-entry";
import { loadPublicCommunity } from "../community/client";
import "./organization.css";

export type PublicProps = {
  organization?: PublicOrganization;
  homeCampus?: string;
  rememberCampus?: (name: string) => void;
};
export function withPublicOrganization(Page: ComponentType<PublicProps>, route: string) {
  return function PublicOrganizationBoundary() {
    const params = useRouter().params;
    const [state, setState] = useState<typeof publicEntry.state>({
      organization: null,
      loading: true,
      error: "",
    });
    // Only a public picker choice survives revalidation of this page instance.
    const [showTeachers, setShowTeachers] = useState(false);
    const [choice, setChoice] = useState<{ scope: string; name: string } | null>(null);
    const generation = useRef(0),
      shown = useRef(false);
    async function refresh(background = false) {
      const attempt = ++generation.current;
      setShowTeachers(false);
      const explicit = entryFromQuery(params);
      const next = explicit.kind === "legacy" ? publicEntry.entry : explicit;
      // Keep drafts, reading position and playback mounted only while revalidating the same public entry.
      const loading = { organization: null, loading: true, error: "" };
      if (background && (route === "home" || route === "institution")) {
        const active = publicEntry.state.organization;
        setState(previous => {
          const org = previous.organization;
          if (!org?.available || active?.id !== org.id || active.publicRef !== org.publicRef ||
              !hasOriginalBrand(org.publicRef)) return loading;
          const same = next.kind === "legacy" ||
            (next.kind === "slug" && next.value === org.slug) ||
            (next.kind === "ref" && next.value === org.publicRef);
          return same ? previous : loading;
        });
      } else if (!background || (route !== "contact" && route !== "day-flow")) {
        setState(loading);
      }
      const result = await publicEntry.open(next);
      if (attempt !== generation.current || !shown.current) return;
      const current = result.organization;
      if (route === "home") {
        setChoice(previous => current?.available && previous?.scope === current.id + "/" + current.publicRef
          ? previous : null);
      }
      setState(result);
      if (current?.available && current.publicRef && !hasOriginalBrand(current.publicRef) &&
        !["teachers", "activities", "activity-detail", "meals"].includes(route)) {
        void loadPublicCommunity().then(({ teachers }) => {
          const active = publicEntry.state.organization;
          if (attempt === generation.current && shown.current && active?.id === current.id &&
            active.publicRef === current.publicRef && active.available) setShowTeachers(teachers.length > 0);
        }).catch(() => { /* 公开资料不可用时不提供空入口。 */ });
      }
      if (route === "home") {
        const title = current?.available && hasOriginalBrand(current.publicRef)
          ? "同芯智慧学园"
          : current?.name || "机构服务";
        void Taro.setNavigationBarTitle({ title });
      }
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
        if (shown.current) void refresh(true);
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
    if (original && route === "home") {
      const scope = org.id + "/" + org.publicRef;
      return <Page key={scope} organization={org}
        homeCampus={choice?.scope === scope ? choice.name : ""}
        rememberCampus={name => setChoice(name ? { scope, name } : null)} />;
    }
    if (original || ["teachers", "activities", "activity-detail", "meals"].includes(route))
      return <Page key={org.id + "/" + org.publicRef} organization={org} />;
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
          {org.brand.address && <Text className="org-meta">地址{"\u3000"}{org.brand.address}</Text>}
          {org.brand.phone && <Text className="org-meta">联系机构{"\u3000"}{org.brand.phone}</Text>}
          <Button className="org-primary" onClick={login}>
            登录账号
          </Button>
          {org.publicRef && (
            <>
              <Button onClick={() => go("activities")}>机构活动</Button>
              {showTeachers && <Button onClick={() => go("teachers")}>教师团队</Button>}
              <Button onClick={() => go("meals")}>餐食安排</Button>
            </>
          )}
          <Button openType="share">分享机构入口</Button>
        </View>
      </View>
    );
  };
}
