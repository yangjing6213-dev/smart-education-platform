import { DAILY_CONFLICT_HELP, sameDailyValues } from "../../../../../../packages/contracts/src/workbench-draft";
import { selectedCampus } from "../../../campus/current-campus";
import { StaffJobs } from "../../../components/staff-jobs";
import { Button, Picker, Text, Textarea, View } from "@tarojs/components";
import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useReportChoices } from "../../../components/report-choices";
import { DiscardDraftButton } from "../../../components/discard-draft-button";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import type { DailyDraftRef, StaffDailyValues } from "../../../../../../packages/contracts/src/staff-daily";
import {
  STAFF_DAILY_FIELDS,
  dailyNoteIssue,
  createStaffDailyDraft,
  editStaffDailyDraft,
  loadStaffDailyReports,
  resubmitStaffDailyDraft,
  staffDailyValueLabel,
  submitStaffDailyDraft,
  type StaffDailyRecord,
} from "../../../staff-daily/staff-daily";
import { attendanceClock } from "../../../directory/arrivals";
import "./index.css";

type PageStatus = "LOADING" | "READY" | "ERROR";

const INITIAL_VALUES: StaffDailyValues = {
  arrival: "ARRIVED_AS_PLANNED",
  homework: "COMPLETED",
  activity: "PARTICIPATED",
  classroom: "ROUTINE",
  followUp: "NONE",
};

const STATUS_LABEL: Record<StaffDailyRecord["status"], string> = {
  DRAFT: "草稿",
  SUBMITTED: "待审核",
  RETURNED: "退回修改",
  CONFIRMED: "审核通过",
};

const SOURCE_LABEL: Record<string, string> = {
  TASK: "任务",
  ATTENDANCE: "到校记录",
  CARE_RECORD: "成长记录",
  PICKUP: "接送核验",
  PICKUP_EXCEPTION: "接送异常",
};

const today = () => attendanceClock().day;

function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    const statusCode = Number(error.statusCode);
    if (statusCode === 401) return "登录状态已过期，请重新登录后继续。";
    if (statusCode === 403) return "当前账号没有工作日报权限，请联系机构负责人。";
    if (statusCode === 409) return DAILY_CONFLICT_HELP;
    if (statusCode === 503) return "机构服务暂未连接，请稍后重试。";
  }
  return error instanceof Error && error.message.includes("工作日报")
    ? error.message
    : "工作日报暂时无法读取或保存，请稍后重试。";
}

export default function StaffDailyReportPage() {
  const inviteSession = useOrganizationPageSession();
  const [status, setStatus] = useState<PageStatus>("LOADING");
  const [message, setMessage] = useState("正在读取当前账号可处理的工作日报…");
  const [records, setRecords] = useState<StaffDailyRecord[]>([]);
  const [unavailable, setUnavailable] = useState<readonly DailyDraftRef[]>([]);
  const [canCreate, setCanCreate] = useState(false);
  const [date, setDate] = useState(today());
  const [values, setValues] = useState<StaffDailyValues>(INITIAL_VALUES);
  const [editing, setEditing] = useState<StaffDailyRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const selected = records.find(row => row.date === date);
  const [expandedDates, setExpandedDates] = useState(false);
  const priorDraft = unavailable.find(row => row.date === date);
  const ordered = selected ? [selected, ...records.filter(row => row.id !== selected.id)] : records;
  const mounted = useRef(false);
  const owner = useRef(inviteSession.snapshot);
  const campus = useRef(selectedCampus());
  const staleEdit = !!editing && (selected?.id !== editing.id || selected.version !== editing.version);
  const initialLoadDone = useRef(false);
  const inFlight = useRef(false);
  const reportPicker = useReportChoices(inviteSession, "daily", busy || status !== "READY");

  useEffect(() => {
    mounted.current = true;
    void loadInitial();
    return () => {
      mounted.current = false;
      initialLoadDone.current = false;
    };
  }, []);

  const visible = useRef(true);
  const refreshPending = useRef(false);
  function samePage() {
    return mounted.current && visible.current && !refreshPending.current &&
      owner.current === inviteSession.snapshot && campus.current === selectedCampus();
  }
  function finishRequest() {
    inFlight.current = false;
    if (mounted.current && visible.current && refreshPending.current) {
      refreshPending.current = false;
      void refresh();
    }
  }
  function onWriteFailure(error: unknown) {
    if (!mounted.current) return;
    const code = error && typeof error === "object" && "statusCode" in error ? Number(error.statusCode) : 0;
    if ([401, 403, 404].includes(code)) {
      setRecords([]);
      setEditing(null);
      setValues(INITIAL_VALUES);
      setUnavailable([]);
      setStatus("LOADING");
      refreshPending.current = true;
    }
    setMessage(errorMessage(error));
  }
  useDidHide(() => {
    visible.current = false;
    setStatus("LOADING");
  });
  useDidShow(() => {
    visible.current = true;
    if (initialLoadDone.current || inFlight.current) void refresh();
  });

  async function loadInitial() {
    const session = await inviteSession.restore();
    if (!mounted.current) return;
    if (!hasRoleAccess(session, "STAFF")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    await refresh();
    initialLoadDone.current = true;
  }

  async function refresh() {
    if (!mounted.current || !visible.current) return;
    if (inFlight.current) { refreshPending.current = true; return; }
    if (!hasRoleAccess(inviteSession.snapshot, "STAFF")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    refreshPending.current = false;
    inFlight.current = true;
    setStatus("LOADING");
    if (owner.current !== inviteSession.snapshot || campus.current !== selectedCampus()) {
      owner.current = inviteSession.snapshot;
      campus.current = selectedCampus();
      setEditing(null);
      setValues(INITIAL_VALUES);
      setRecords([]);
    }
    try {
      const listing = await loadStaffDailyReports((path) => inviteSession.getAuthenticated(path));
      if (!samePage()) return;
      setRecords([...listing.records]);
      setUnavailable(listing.unavailable ?? []);
      if (listing.unavailable?.some(item => item.date === date) ||
          (editing && !listing.records.some(row => row.id === editing.id))) {
        setEditing(null);
        setValues(INITIAL_VALUES);
      }
      setCanCreate(listing.canCreate);
      setMessage(
        listing.records.length
          ? `日报共 ${listing.records.length} 条`
          : listing.unavailable?.length ? "调班后有旧稿待处理。" : listing.canCreate ? "暂无日报，可在下方新建。" : "暂无日报。",
      );
      setStatus("READY");
    } catch (error) {
      if (!mounted.current) return;
      setRecords([]);
      setUnavailable([]);
      setCanCreate(false);
      setMessage(errorMessage(error));
      setStatus("ERROR");
    } finally {
      finishRequest();
    }
  }

  async function changeDate(next: string, target?: StaffDailyRecord) {
    if (inFlight.current || status !== "READY" || (!target && next === date)) return;
    if (values !== (editing?.values ?? INITIAL_VALUES)) {
      const identity = inviteSession.snapshot;
      inFlight.current = true;
      try {
        const result = await Taro.showModal({
          title: "切换日报",
          content: "切换后，当前未保存的修改将丢失。",
          confirmText: "继续切换", cancelText: "留在此页",
        });
        if (!result.confirm || !samePage() || inviteSession.snapshot !== identity) return;
      } catch { return; }
      finally { finishRequest(); }
    }
    if (target) return startEditing(target);
    setEditing(null);
    setValues(INITIAL_VALUES);
    setDate(next);
    setMessage(records.some(row => row.date === next) ? "已将当天日报置顶。" : "请选择当天的工作内容。");
  }

  function startEditing(record: StaffDailyRecord) {
    setEditing(record);
    setDate(record.date);
    setValues(record.values);
    setMessage(
      record.status === "RETURNED" ? "修改内容后，可直接重新提交。" : "修改草稿后，再提交审核。 ",
    );
  }

  function cancelEditing() {
    setEditing(null);
    setDate(today());
    setValues(INITIAL_VALUES);
    setMessage("已退出修改；表单可用于新建日报。");
  }

  async function saveDraft(send = false) {
    if (inFlight.current || busy || status !== "READY" || owner.current !== inviteSession.snapshot || campus.current !== selectedCampus()) return;
    if (priorDraft || (editing ? editing.date !== date || staleEdit : !!selected)) {
      setMessage("该日期已有日报，请核对记录后再操作。");
      return;
    }
    const issue = dailyNoteIssue(values);
    if (issue) { setMessage(issue); return; }
    if (!hasRoleAccess(inviteSession.snapshot, "STAFF")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      if (send || editing?.actions.includes("resubmit")) {
        const result = await Taro.showModal({
          title: "保存并提交审核",
          content: [date, "按当前负责的全部班级汇总。", ...STAFF_DAILY_FIELDS.map(f => f.label + "：" + staffDailyValueLabel(f.key, values[f.key])),
            "补充说明：" + (values.reportNote?.trim() || "无")].join("\n"),
          confirmText: "确认送审", cancelText: "再检查",
        });
        if (!result.confirm || !samePage()) return;
      }
      let saved: StaffDailyRecord;
      if (editing?.actions.includes("resubmit")) {
        saved = await resubmitStaffDailyDraft(
          (path, body) => inviteSession.postAuthenticated(path, body),
          editing.id,
          editing.version,
          values,
        );
        setMessage("修改已重新提交审核。");
      } else if (editing?.actions.includes("edit")) {
        saved = await editStaffDailyDraft(
          (path, body) => inviteSession.patchAuthenticated(path, body),
          editing.id,
          editing.version,
          values,
        );
        if (saved.id !== editing.id || saved.version !== editing.version + 1 ||
            saved.date !== date || saved.status !== "DRAFT" || !sameDailyValues(values, saved.values))
          throw new Error("工作日报草稿回执不匹配，请刷新核对。");
        if (!samePage()) return;
        if (send) {
          if (!saved.actions.includes("submit")) throw new Error("工作日报当前无法送审，请刷新核对。");
          const draft = saved;
          setEditing(draft);
          setRecords(current => current.map(row => row.id === draft.id ? draft : row));
          saved = await submitStaffDailyDraft((path, body) => inviteSession.postAuthenticated(path, body), draft.id, draft.version);
          if (saved.id !== draft.id || saved.version !== draft.version + 1 || saved.status !== "SUBMITTED" ||
              saved.date !== date || !sameDailyValues(values, saved.values))
            throw new Error("工作日报送审回执不匹配，请刷新核对。");
          setMessage("工作日报已提交审核。");
        } else setMessage("草稿修改已保存，请核对后提交审核。");
      } else {
        if (!canCreate) {
          setMessage("当前账号没有新建日报权限。");
          return;
        }
        saved = await createStaffDailyDraft(
          (path, body) => inviteSession.postAuthenticated(path, body),
          date,
          values,
        );
        setMessage("日报草稿已保存。请核对后提交审核。");
      }
      if (!samePage()) return;
      setRecords((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
      setEditing(null);
      setValues(INITIAL_VALUES);
      setDate(today());
    } catch (error) {
      onWriteFailure(error);
    } finally {
      finishRequest();
      if (mounted.current) setBusy(false);
    }
  }

  async function submit(record: StaffDailyRecord) {
    if (inFlight.current || editing || !record.actions.includes("submit")) return;
    if (!hasRoleAccess(inviteSession.snapshot, "STAFF")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    const session = inviteSession.snapshot;
    inFlight.current = true;
    setBusy(true);
    try {
      const confirmation = await Taro.showModal({
        title: "提交工作日报",
        content: `确认提交 ${record.date} 的日报供机构审核？`,
        confirmText: "提交审核", cancelText: "再检查",
      });
      if (!confirmation.confirm || !samePage() || inviteSession.snapshot !== session) return;
      const updated = await submitStaffDailyDraft(
        (path, body) => inviteSession.postAuthenticated(path, body),
        record.id,
        record.version,
      );
      if (!samePage() || inviteSession.snapshot !== session) return;
      setRecords((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setMessage("工作日报已提交审核。");
    } catch (error) {
      onWriteFailure(error);
    } finally {
      finishRequest();
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <View className="staff-daily-page staff-surface">
      <StaffJobs />
      <View className="daily-intro">
        <Text className="daily-eyebrow">老师端 · 日常工作</Text>
        <View className="daily-title-row">
          <Text className="daily-title">工作日报</Text>
          <Button className="daily-refresh-button mini-refresh-button" size="mini"
            disabled={status === "LOADING" || busy} onClick={() => void refresh()}>
            刷新
          </Button>
        </View>
        <Text className="daily-copy">
          每人每天一份日报，覆盖本人负责的班级。新接班级后，请编辑并重新保存草稿，再提交审核。
        </Text>
      </View>

      <View className="daily-section-heading">
        <View>
          <Text className="daily-section-title">填写日报</Text>
          <Text className="daily-copy">{message}</Text>
        </View>
      </View>

      <View className="daily-date-row">
        <Picker mode="date" value={date} disabled={busy || status !== "READY"}
          onChange={event => void changeDate(String(event.detail.value))}>
          <View className="daily-picker-value">{date} · 北京时间 ▾</View>
        </Picker>
        <Button size="mini" disabled={busy || status !== "READY" || date === today()}
          onClick={() => void changeDate(today())}>回到今天</Button>
      </View>
      {status === "READY" && unavailable.length ? (
        <View className="daily-state-card">
          {priorDraft ? <>
            <Text className="daily-copy">{priorDraft.date} 有一份调班前的旧稿。当前无法查看旧内容，放弃后可按现有班级重新填写。</Text>
            <DiscardDraftButton key={priorDraft.id} path={"/staff/daily-reports/" + priorDraft.id}
              version={priorDraft.version} unavailableDate={priorDraft.date} disabled={busy}
              patch={inviteSession.patchAuthenticated} onUnavailable={() => void refresh()} onDiscarded={() => void refresh()} />
          </> : <>
            <Text className="daily-copy">以下日期有调班前的旧稿，选择日期后可处理。</Text>
            {unavailable.slice(0, expandedDates ? undefined : 3).map(item => <Button key={item.id} disabled={busy}
              onClick={() => void changeDate(item.date)}>{item.date}</Button>)}
            {unavailable.length > 3 && <Button onClick={() => setExpandedDates(current => !current)}>
              {expandedDates ? "收起日期" : "展开全部旧稿日期"}
            </Button>}
          </>}
        </View>
      ) : null}
      {status === "READY" && !priorDraft && (editing || !selected) ? (
      <View className="daily-form-card">
        <Text className="daily-form-title">{editing ? "修改日报" : "新建日报"}</Text>
        {STAFF_DAILY_FIELDS.map((field) => (
          <View className="daily-field" key={field.key}>
            <Text className="daily-field-label">{field.label}</Text>
            {reportPicker(field, field.options, values[field.key], values.reportNote, (code, reportNote) => {
              if (!mounted.current || inFlight.current) return;
              setValues(current => ({ ...current, [field.key]: code, reportNote }) as StaffDailyValues);
            })}
          </View>
        ))}
        <Text className="daily-field-label">补充说明</Text>
        <Textarea className="mini-report-note" maxlength={500} value={values.reportNote ?? ""}
          disabled={busy} placeholder="填写工作内容或补充说明，最多500字"
          onInput={event => {
            const reportNote = event.detail.value;
            setValues(current => ({ ...current, reportNote }));
          }} />
          {staleEdit && <Text>这份日报已变化，不能覆盖新版。请保留需要的文字，取消修改后重新核对。</Text>}
          {editing?.status === "DRAFT" && (
            <Button className="daily-primary-button" disabled={busy || staleEdit} onClick={() => void saveDraft(true)}>
              保存并提交审核
            </Button>
          )}
          <View className="daily-form-actions">
          <Button
            className="daily-primary-button"
              disabled={busy || staleEdit || status !== "READY" || (!editing && !canCreate)}
            loading={busy}
            onClick={() => void saveDraft()}
          >
            {editing?.actions.includes("resubmit") ? "提交修改" : editing ? "保存修改" : "保存草稿"}
          </Button>
          {editing ? (
            <Button className="daily-secondary-button" disabled={busy} onClick={cancelEditing}>
              取消修改
            </Button>
          ) : null}
        </View>
        {!canCreate && !editing && status === "READY" ? (
          <Text className="daily-permission-hint">当前账号仅可查看日报，不能新建。</Text>
        ) : null}
      </View>
      ) : null}

      <View className="daily-section-heading daily-record-heading">
        <View>
          <Text className="daily-section-title">已保存的日报</Text>
          <Text className="daily-copy">提交审核后可在这里查看处理状态。</Text>
        </View>
      </View>

      {status === "LOADING" ? (
        <View className="daily-state-card">
          <Text className="daily-copy">正在读取工作日报…</Text>
        </View>
      ) : null}
      {status === "ERROR" ? (
        <View className="daily-state-card">
          <Text className="daily-state-title">暂时无法读取</Text>
          <Text className="daily-copy">{message}</Text>
          <Button className="daily-primary-button mini-refresh-button" onClick={() => void refresh()}>
            重新读取
          </Button>
        </View>
      ) : null}
      {status === "READY" && records.length === 0 && !unavailable.length ? (
        <View className="daily-state-card">
          <Text className="daily-state-title">暂无日报</Text>
          <Text className="daily-copy">新建日报后，草稿和审核状态会显示在这里。</Text>
        </View>
      ) : null}
      {status === "READY"
        ? ordered.map((record) => (
            <View className="daily-record-card" key={record.id}>
              <View className="daily-record-heading-row">
                <Text className="daily-record-title">{record.date} · 工作日报</Text>
                <Text className={`daily-status daily-status-${record.status.toLowerCase()}`}>
                  {STATUS_LABEL[record.status]}
                </Text>
              </View>
              {STAFF_DAILY_FIELDS.map((field) => (
                <Text className="daily-record-value" key={field.key}>
                  {field.label}：{staffDailyValueLabel(field.key, record.values[field.key])}
                </Text>
              ))}
              {record.values.reportNote ? <Text className="daily-record-value mini-saved-note">补充说明：{record.values.reportNote}</Text> : null}
              <Text className="daily-record-meta">
                关联记录：
                {Object.entries(record.sourceCounts)
                  .filter(([, count]) => count > 0)
                  .map(([kind, count]) => `${SOURCE_LABEL[kind] ?? "记录"} ${count} 条`)
                  .join("、") || "暂无"}
              </Text>
              {record.learningSummary ? (
                <Text className="daily-record-meta">
                  学习情况：已完成多项任务；
                  {record.learningSummary.usedGuidance ? "使用过学习提示" : "未使用学习提示"}
                  {record.learningSummary.needsTeacherFollowUp ? "；需教师继续关注" : ""}
                </Text>
              ) : null}
              <View className="daily-record-actions">
                {record.actions.includes("edit") || record.actions.includes("resubmit") ? (
                  <Button
                    className="daily-secondary-button"
                  disabled={busy || !!editing}
                    onClick={() => void changeDate(record.date, record)}
                  >
                    修改内容
                  </Button>
                ) : null}
                {(record.status === "DRAFT" || record.status === "RETURNED") && (record.actions.includes("edit") || record.actions.includes("resubmit")) && (
                  <DiscardDraftButton path={"/staff/daily-reports/" + record.id} version={record.version}
                    patch={inviteSession.patchAuthenticated} disabled={busy || !!editing}
                    onUnavailable={() => void refresh()} onDiscarded={() => void refresh()} />
                )}
                {record.actions.includes("submit") ? (
                  <Button
                    className="daily-primary-button"
                    disabled={busy || !!editing}
                    onClick={() => void submit(record)}
                  >
                    提交审核
                  </Button>
                ) : null}
              </View>
            </View>
          ))
        : null}

      <Text className="daily-footnote">
        工作日报按老师账号和机构授权范围管理，不包含学生姓名或联系方式。
      </Text>
    </View>
  );
}
