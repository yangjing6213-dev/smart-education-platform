import { Button } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useRef, useState } from "react";

export function DiscardDraftButton({ path, version, patch, disabled, onDiscarded, className }: {
  path: string; version: number;
  patch: (path: string, input: unknown) => Promise<unknown>;
  disabled?: boolean; onDiscarded: () => void; className?: string;
}) {
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);

  async function discard() {
    if (locked.current || disabled) return;
    locked.current = true;
    setBusy(true);
    try {
      const result = await Taro.showModal({
        title: "删除草稿", content: "删除后可重新填写。", confirmColor: "#8a302b",
      });
      if (!result.confirm) return;
      const receipt = await patch(path, { version, discard: true }) as { discarded?: boolean } | null;
      if (receipt?.discarded !== true) throw new Error();
      onDiscarded();
      void Taro.showToast({ title: "草稿已删除", icon: "none" });
    } catch {
      void Taro.showToast({ title: "删除未完成，请刷新核对", icon: "none" });
    } finally {
      setBusy(false);
      locked.current = false;
    }
  }

  return <Button className={[className, "mini-danger"].filter(Boolean).join(" ")} disabled={disabled || busy} onClick={() => void discard()}>删除草稿</Button>;
}
