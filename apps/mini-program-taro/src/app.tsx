import { useRef, type PropsWithChildren } from "react";
import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import {
  applyOriginalFont,
  inviteSession,
  organizationAccess,
  organizationPage,
  publicEntry,
} from "./auth/runtime-session";
import { entryFromQuery, sharePath } from "./organization/public-entry";
import "./app.css";

export default function App({ children }: PropsWithChildren) {
  const timer = useRef<ReturnType<typeof setInterval> | undefined>();
  async function verify() {
    const prior = organizationAccess.generation;
    try {
      await inviteSession.checkOrganization();
    } catch {
      /* The request-bound guard also revalidates every operation. */
    }
    applyOriginalFont(organizationAccess.state.selected?.publicRef);
    if (prior !== organizationAccess.generation) {
      const pages = Taro.getCurrentPages(),
        route = pages[pages.length - 1]?.route || "";
      if (/^pages\/(?:parent|staff|admin)\//u.test(route))
        void Taro.reLaunch({ url: organizationPage });
    }
  }
  useDidShow((options) => {
    if (timer.current) clearInterval(timer.current);
    const entry = entryFromQuery(options?.query ?? {});
    if (entry.kind !== "legacy" && !String(options?.path || "").startsWith("pages/visitor/")) {
      publicEntry.clear();
      void Taro.reLaunch({
        url:
          entry.kind === "slug"
            ? sharePath(entry.value)
            : "/pages/visitor/home/index?" +
              (entry.kind === "ref"
                ? "public_ref=" + encodeURIComponent(entry.value)
                : "slug=invalid!"),
      });
      return;
    }
    void verify();
    timer.current = setInterval(() => void verify(), 45000);
  });
  useDidHide(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = undefined;
  });
  return children;
}
