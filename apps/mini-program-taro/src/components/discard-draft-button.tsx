import { Button } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useRef, useState } from "react";

export function DiscardDraftButton({ path, version, patch, disabled, onDiscarded, className, unavailableDate, onUnavailable }: {
  path: string; version: number;
  patch: (path: string, input: unknown) => Promise<unknown>;
  disabled?: boolean; onDiscarded: () => void;
  unavailableDate?: string;
  onUnavailable?: () => void;
  className?: string;
}) {
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);

  async function discard() {
    if (locked.current || disabled) return;
    locked.current = true;
    setBusy(true);
    try {
      const result = await Taro.showModal({
        title: unavailableDate ? "放弃旧稿" : "删除草稿",
        content: unavailableDate ? `确定放弃 ${unavailableDate} 的旧稿？旧内容不会带入新日报，处理记录保留。` : "删除后可重新填写。",
        confirmColor: "#8a302b",
      });
      if (!result.confirm) return;
      const receipt = await patch(path, { version, discard: unavailableDate ? "unavailable" : true }) as { discarded?: boolean } | null;
      if (receipt?.discarded !== true) throw new Error();
      onDiscarded();
      void Taro.showToast({ title: unavailableDate ? "已放弃旧稿" : "草稿已删除", icon: "none" });
    } catch (error) {
      if (error && typeof error === "object" && "statusCode" in error &&
          [401, 403, 404, 409].includes(Number(error.statusCode))) onUnavailable?.();
      void Taro.showToast({ title: unavailableDate ? "放弃未完成，请刷新核对" : "删除未完成，请刷新核对", icon: "none" });
    } finally {
      setBusy(false);
      locked.current = false;
    }
  }

  return <Button className={[className, "mini-danger"].filter(Boolean).join(" ")} disabled={disabled || busy} onClick={() => void discard()}>{unavailableDate ? "放弃旧稿并重填" : "删除草稿"}</Button>;
}
