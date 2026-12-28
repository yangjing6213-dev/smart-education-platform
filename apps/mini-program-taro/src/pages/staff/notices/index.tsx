import { communityId } from "../../../community/client";
import { StaffJobs } from "../../../components/staff-jobs";
import { Button, Picker, Text, View } from "@tarojs/components";
import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { resolveWebsiteIdentity } from "../../../../../../packages/contracts/src/website-role";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import { selectedCampus } from "../../../campus/current-campus";
import { createDraft, loadDrafts, noticeLabels, submitDraft, type ClassNotice } from "../../../notices/staff-notices";
import "./index.css";

export default function StaffNotices() {
  const session = useOrganizationPageSession();
  const [view, setView] = useState<Awaited<ReturnType<typeof loadDrafts>>>();
  const [classRef, setClassRef] = useState("");
  const [another, setAnother] = useState(false);
  const [highlight, setHighlight] = useState("");
  const existing = view?.rows.some(row => row.classRef === classRef && row.status === "DRAFT");
  const attempt = useRef<{ classRef: string; id: string; campus?: string; account: typeof session.snapshot }>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const generation = useRef(0), locked = useRef(false), hidden = useRef(false);
  const scope = useRef<{ campus?: string; account: typeof session.snapshot }>();

  function clear() {
    generation.current++;
    locked.current = false;
    setView(undefined);
    setClassRef("");
    setAnother(false);
    setMessage("");
  }

  async function refresh() {
    if (locked.current || hidden.current) return;
    clear();
    locked.current = true;
    setBusy(true);
    const run = generation.current;
    try {
      const account = await session.restore();
      if (run !== generation.current) return;
      if (!hasRoleAccess(account, "STAFF")) {
        void Taro.redirectTo({ url: "/pages/auth/login/index" });
        return;
      }
      const campus = selectedCampus();
      const identity = resolveWebsiteIdentity(await session.getAuthenticated("/me"));
      if (run !== generation.current) return;
      if (identity?.role !== "staff" || !identity.noticeAuthor) {
        setMessage("当前账号没有通知起草权限。");
        return;
      }
      const data = await loadDrafts(path => session.getAuthenticated(path));
      if (run !== generation.current) return;
      if (campus !== selectedCampus() || account !== session.snapshot) throw new Error();
      scope.current = { campus, account };
      if (attempt.current && (attempt.current.campus !== campus || attempt.current.account !== account ||
      data.rows.some(row => row.id === attempt.current?.id))) attempt.current = undefined;
    setView(data);
    } catch {
      if (run === generation.current) setMessage("通知暂时无法读取，请刷新。");
    } finally {
      if (run === generation.current) { locked.current = false; setBusy(false); }
    }
  }
  useEffect(() => {
    void refresh();
    return () => { generation.current++; };
  }, []);
  useDidHide(() => { hidden.current = true; clear(); });
  useDidShow(() => { if (hidden.current) { hidden.current = false; void refresh(); } });

  async function save(row?: ClassNotice) {
    if (!view || locked.current || hidden.current || (!row && existing && !another)) return;
    const run = generation.current;
    locked.current = true;
    setBusy(true);
    setMessage("");
    try {
      if (row) {
        const result = await Taro.showModal({
          title: "核对班级和通知", content: row.classRef + " · " + row.body + " 提交后由校区负责人审核发布。",
          confirmText: "提交审核",
        });
        if (!result.confirm || run !== generation.current) return;
      }
      if (scope.current?.account !== session.snapshot || scope.current.campus !== selectedCampus() ||
          !hasRoleAccess(session.snapshot, "STAFF")) throw new Error();
      const post = (path: string, body: unknown) => session.postAuthenticated(path, body);
      if (!row && attempt.current?.classRef !== classRef) {
        const id = await communityId();
        if (run !== generation.current || hidden.current || scope.current?.account !== session.snapshot ||
          scope.current.campus !== selectedCampus()) return;
        attempt.current = { ...scope.current, classRef, id };
      }
      const saved = row ? await submitDraft(post, view.classRefs, row)
        : await createDraft(post, view.classRefs, classRef, attempt.current?.id);
      if (run !== generation.current) return;
      if (scope.current.campus !== selectedCampus() || scope.current.account !== session.snapshot) throw new Error();
      if (!row) attempt.current = undefined;
      setAnother(false);
      setHighlight(row ? "" : saved.id);
      setView({ ...view, rows: [saved, ...view.rows.filter(item => item.id !== saved.id)] });
      setClassRef("");
      setMessage(row ? "已提交审核，尚未发布。" : "草稿已保存，核对后可提交审核。");
    } catch {
      if (run !== generation.current) return;
      setView(undefined);
      setMessage("未能确认结果，请刷新核对后再操作。");
    } finally {
      if (run === generation.current) { locked.current = false; setBusy(false); }
    }
  }

  return <View className="community-mini mini-workspace notice-author staff-surface">
      <StaffJobs disabled={busy} />
    <View className="notice-heading">
      <Text className="mini-title">通知起草</Text>
      <Button className="mini-refresh-button" size="mini" disabled={busy} onClick={() => void refresh()}>刷新</Button>
    </View>
    {message && <Text className="mini-status" aria-live="polite">{message}</Text>}
    {view && (view.classRefs.length ? <>
      <Text className="mini-section-title">班级活动</Text>
      <Text>按固定模板保存草稿，由校区负责人独立审核后发布。</Text>
      <Picker mode="selector" disabled={busy} range={["请选择班级", ...view.classRefs]}
        value={view.classRefs.indexOf(classRef) + 1}
        onChange={e => { setAnother(false); setClassRef(view.classRefs[Number(e.detail.value) - 1] ?? ""); }}>
        <View className="mini-field">{classRef || "请选择班级"} ▼</View>
      </Picker>
      {existing && !another ? <>
        <Text>该班已有草稿，可在下方核对送审。</Text>
        <Button disabled={busy} onClick={() => { attempt.current = undefined; setAnother(true); }}>另建一份</Button>
      </> : <Button disabled={busy || !classRef} onClick={() => void save()}>保存草稿</Button>}
      {view.rows.map(row => <View className="notice-row" key={row.id}>
        <Text className="mini-section-title">{row.classRef} · {noticeLabels[row.status]}</Text>
        <Text>{row.title} · {row.body}</Text>
        {highlight === row.id && <Text>本次保存的草稿</Text>}
        <Text className="mini-status">更新于 {new Date(Date.parse(row.updatedAt) + 8 * 3600000).toISOString().slice(0,16).replace("T"," ")}</Text>
        {(row.status === "DRAFT" || row.status === "RETURNED") &&
          <Button disabled={busy} onClick={() => void save(row)}>提交审核</Button>}
      </View>)}
    </> : <Text>当前没有获准起草通知的班级。</Text>)}
  </View>;
}
