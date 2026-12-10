import Taro from "@tarojs/taro";
import { Picker, Text, View, Button } from "@tarojs/components";
import { useEffect, useState } from "react";
import { useOrganizationPageSession } from "../auth/runtime-session";
import { clearSelectedCampus, setSelectedCampus } from "../campus/current-campus";
import {
  parseCampusCatalog,
  type CampusCatalog,
} from "../../../../packages/contracts/src/campus-directory";
export function CampusSelector() {
  const inviteSession = useOrganizationPageSession();
  const [data, setData] = useState<CampusCatalog>(),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function load() {
    try {
      if (inviteSession.snapshot.status !== "READY") await inviteSession.restore();
      const value = parseCampusCatalog(await inviteSession.getAuthenticated("/identity/campuses"));
      if (!value) throw new Error();
      setData(value);
      setMessage("");
    } catch {
      setMessage("校区暂时无法读取，请重新选择。");
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function change(index: number) {
    const campus = data?.campuses[index];
    if (!campus || busy || campus.id === data?.selected_id) return;
    setBusy(true);
    try {
      setSelectedCampus(campus.id);
      const pages = Taro.getCurrentPages(),
        current = pages[pages.length - 1]?.route;
      if (!current) throw new Error();
      await Taro.reLaunch({ url: "/" + current });
    } catch {
      setMessage("切换失败，请重试。");
      setBusy(false);
    }
  }
  return (
    <View className="mini-campus-selector">
      {data ? (
        <Picker
          mode="selector"
          range={data.campuses.map((c) => c.name)}
          disabled={busy || data.campuses.length === 1}
          value={Math.max(
            0,
            data.campuses.findIndex((c) => c.id === data.selected_id),
          )}
          onChange={(e) => void change(Number(e.detail.value))}
        >
          <View className="mini-field">
            当前校区：{data.campuses.find((c) => c.id === data.selected_id)?.name}{" "}
            {data.campuses.length > 1 ? "▼" : ""}
          </View>
        </Picker>
      ) : null}
      {message ? (
        <>
          <Text>{message}</Text>
          <Button
            onClick={() => {
              clearSelectedCampus();
              void load();
            }}
          >
            重新选择校区
          </Button>
        </>
      ) : null}
    </View>
  );
}
