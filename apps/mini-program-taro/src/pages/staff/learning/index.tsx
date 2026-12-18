import { StaffJobs } from "../../../components/staff-jobs";
import { Button, Picker, Text, View } from "@tarojs/components";
import Taro, { useDidShow, useDidHide } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import { selectedCampus } from "../../../campus/current-campus";
import { operationsMessage } from "../../../operations/campus-operations";
import {
  loadStaffLearningReview,
  publishStaffLearningReview,
  resolveStaffLearningContact,
} from "../../../learning/staff-learning-review";
import type {
  LearningReview,
  LearningReviewStudent,
} from "../../../../../../packages/contracts/src/learning-review";
import "../../admin/operations/index.css";
const today = () => {
  const d = new Date(Date.now() + 8 * 3600000);
  return d.toISOString().slice(0, 10);
};
export default function Page() {
  const inviteSession = useOrganizationPageSession();
  const [date, setDate] = useState(today),
    [view, setView] = useState<LearningReview | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("正在读取学习跟进…");
  const active = useRef(false),
    locked = useRef(false),
    queued = useRef(false),
    generation = useRef(0),
    dateRef = useRef(date);
  dateRef.current = date;
  async function load() {
    if (locked.current) {
      queued.current = true;
      return;
    }
    locked.current = true;
    queued.current = false;
    setBusy(true);
    setView(null);
    const run = ++generation.current,
      selected = dateRef.current;
    try {
      const auth = await inviteSession.restore();
      if (!active.current || run !== generation.current) return;
      if (!hasRoleAccess(auth, "STAFF")) {
        void Taro.redirectTo({ url: "/pages/auth/login/index" });
        return;
      }
      const campus = selectedCampus(),
        session = inviteSession.snapshot;
      const data = await loadStaffLearningReview(
        (p) => inviteSession.getAuthenticated(p),
        selected,
      );
      if (
        active.current &&
        run === generation.current &&
        campus === selectedCampus() &&
        session === inviteSession.snapshot
      ) {
        setView(data);
        setMessage(
          data.assigned
            ? "只汇总已结束的固定练习，核对后再提供给家长。"
            : "尚未分配负责班级，请联系机构管理员。",
        );
      }
    } catch (e) {
      if (active.current && run === generation.current) setMessage(operationsMessage(e));
    } finally {
      locked.current = false;
      if (active.current) {
        setBusy(false);
        if (queued.current) void load();
      }
    }
  }
  useEffect(() => {
    active.current = true;
    void load();
    return () => {
      active.current = false;
      generation.current++;
    };
  }, []);
  useDidHide(() => {
    active.current = false;
    generation.current++;
    setView(null);
  });
  useDidShow(() => {
    active.current = true;
    void load();
  });
  async function confirmAction(row: LearningReviewStudent, action: "publish" | "resolve-contact") {
    const resolving = action === "resolve-contact";
    if (locked.current || (resolving ? !row.contactRequestedAt : !row.canPublish)) return;
    const campus = selectedCampus(),
      session = inviteSession.snapshot,
      selected = dateRef.current,
      run = generation.current;
    const confirm = await Taro.showModal(resolving ? {
      title: "确认已联系家长",
      content: "我已通过校区约定方式联系" + row.studentLabel + "的" + (row.contactQueue ? "监护人 " + row.contactQueue.guardianOrder : "家长") + "，确认办结本次请求。",
    } : {
      title: "确认复核并发布",
      content: "我已核对本日计数、知识点及需关注项，同意将摘要提供给已批准绑定的家长。",
    });
    if (
      !confirm.confirm ||
      locked.current ||
      !active.current ||
      run !== generation.current ||
      campus !== selectedCampus() ||
      session !== inviteSession.snapshot
    )
      return;
    locked.current = true;
    setBusy(true);
    try {
      const submit = resolving ? resolveStaffLearningContact : publishStaffLearningReview;
      const data = await submit(
        (p, b) => inviteSession.postAuthenticated(p, b),
        selected,
        row,
      );
      if (
        active.current &&
        run === generation.current &&
        campus === selectedCampus() &&
        session === inviteSession.snapshot
      ) {
        setView(data);
        const stillPending = data.students.find(student => student.studentId === row.studentId)?.contactRequestedAt;
        setMessage(!resolving ? "已人工复核并发布，家长可刷新查看。"
          : stillPending ? "本次联系已办结，另有待联系请求，请核实后分别处理。"
          : "已标记本次联系，列表已更新。");
      }
    } catch (e) {
      if (active.current && run === generation.current) {
        const code = (e as { statusCode?: number })?.statusCode;
        if (code === 409) queued.current = true;
        if (code === 401 || code === 403) setView(null);
        setMessage(operationsMessage(e));
      }
    } finally {
      locked.current = false;
      if (active.current) {
        setBusy(false);
        if (queued.current) void load();
      }
    }
  }
  return (
    <View className="ops-page">
      <StaffJobs />
      <View className="ops-card mini-page-hero">
        <Text className="ops-title">学习跟进与摘要复核</Text>
        <Text>查看负责班级的联系请求，核对后发布家长摘要。</Text>
      </View>
      <View className="ops-card">
        <Picker
          mode="date"
          value={date}
          disabled={busy}
          onChange={(e) => {
            setDate(e.detail.value);
            dateRef.current = e.detail.value;
            void load();
          }}
        >
          <View className="mini-field">统计日期（北京时间）：{date}</View>
        </Picker>
        <Button className="mini-refresh-button" disabled={busy} onClick={() => void load()}>
          刷新学习跟进
        </Button>
        <Text>{message}</Text>
      </View>
      {view?.students.map((s) => (
        <View className="ops-card" key={s.studentId}>
          <Text className="ops-title">
            {s.studentLabel} · {s.classRef}
          </Text>
          <Text>
            {s.contactRequestedAt
              ? "待联系 · " + (s.contactQueue ? `共 ${s.contactQueue.pending} 条，先联系监护人 ${s.contactQueue.guardianOrder}（按当前绑定顺序） · ` : "") + new Date(s.contactRequestedAt).toLocaleString("zh-CN") + "，请通过校区约定方式联系家长。"
              : "暂无家长联系请求。"}
          </Text>
          {s.contactRequestedAt && <Button disabled={busy} onClick={() => void confirmAction(s, "resolve-contact")}>
            标记已联系
          </Button>}
          <Text>
            已结束 {s.sessionCount} 次 · 完成 {s.completedSessions} 次 · 使用 {s.usedMinutes} 分钟 ·
            需老师关注 {s.attentionCount} 次
          </Text>
          {s.knowledgePoints.map((p) => (
            <Text key={p.label}>
              {p.label}：{p.completedSessions}/{p.sessionCount} 次完成
            </Text>
          ))}
          {s.activeSessions ? <Text>另有 {s.activeSessions} 次进行中，结束后再复核。</Text> : null}
          {s.publishedAt && !s.canPublish ? (
            <Text>已人工复核并发布 · {s.publishedAt}</Text>
          ) : (
            <Button className="mini-primary" disabled={busy || !s.canPublish} onClick={() => void confirmAction(s, "publish")}>
              核对并发布摘要
            </Button>
          )}
        </View>
      ))}
      <Button onClick={() => void Taro.redirectTo({ url: "/pages/staff/workbench/index" })}>
        老师工作台
      </Button>
      <Button onClick={() => void Taro.navigateTo({ url: "/pages/account/index" })}>
        我的账号
      </Button>
    </View>
  );
}
