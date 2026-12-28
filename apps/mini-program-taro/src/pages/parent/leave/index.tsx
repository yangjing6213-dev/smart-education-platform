import { Button, Image, Picker, Text, Textarea, View } from "@tarojs/components";
import Taro, { useDidShow, useDidHide } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import { loadParentGuardianRelationships } from "../../../binding/parent-binding";
import { selectedCampus } from "../../../campus/current-campus";
import {
  leavePage,
  leavePeriod,
  createParentLeaveRequest,
  loadParentLeaveRequests,
  runParentLeaveAction,
  type LeaveReasonCategory,
  type ParentLeaveAction,
  type ParentLeaveRequest,
} from "../../../leave/leave-requests";
import "./index.css";

type PageStatus = "LOADING" | "READY" | "ERROR";
type LeaveStudent = { id: string; studentId: string; studentLabel: string; selectable: boolean };

const DEFAULT_REASON_CATEGORY: LeaveReasonCategory = "FAMILY_ARRANGEMENT";
const REASON_CATEGORIES: readonly LeaveReasonCategory[] = [DEFAULT_REASON_CATEGORY, "TEMPORARY_MATTER"];
const REASON_LABELS: readonly string[] = ["家庭安排", "临时事项"];

const STATUS_LABEL: Record<ParentLeaveRequest["status"], string> = {
  SUBMITTED: "等待老师审核",
  RETURNED: "需要补充后重提",
  CONFIRMED: "已确认",
  WITHDRAWN: "已撤回",
};

function currentDate(): string {
  return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
}

function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    const statusCode = Number(error.statusCode);
    if (statusCode === 401) return "登录状态已过期，请重新登录后查看。";
    if (statusCode === 403) return "当前账号没有查看或提交请假申请的权限，请联系机构负责人。";
    if (statusCode === 404) return "没有找到当前账号已确认关联的学生，请先完成家长关系审核。";
    if (statusCode === 409) return "申请状态已变化，请重新进入本页核对申请。";
    if (statusCode === 503) return "机构服务暂未连接，请稍后再试。";
  }
  return error instanceof Error && error.message.includes("请假")
    ? error.message
    : "请假申请暂时无法读取或提交，请稍后重试。";
}

function showDate(value: string): string {
  const [year, month, day] = value.split("-");
  return `${year}年${Number(month)}月${Number(day)}日`;
}

export default function ParentLeavePage() {
  const inviteSession = useOrganizationPageSession();
  const [status, setStatus] = useState<PageStatus>("LOADING");
  const [message, setMessage] = useState("正在读取已关联学生和请假申请…");
  const [students, setStudents] = useState<LeaveStudent[]>([]);
  const [requests, setRequests] = useState<ParentLeaveRequest[]>([]);
  const [history, setHistory] = useState(false);
  const [pageNumber, setPageNumber] = useState(1);
  const [selectedRelationId, setSelectedRelationId] = useState("");
  const selectedStudent = students.find(item => item.id === selectedRelationId && item.selectable);
  const loadedScope = useRef<{
    campus?: string; session: typeof inviteSession.snapshot; owner: object; actor?: string; org?: string;
  } | null>(null);
  function currentScope() {
    const session = inviteSession.snapshot;
    return hasRoleAccess(session, "PARENT") && session === loadedScope.current?.session &&
      selectedCampus() === loadedScope.current.campus &&
      inviteSession.organization?.selected?.id === loadedScope.current.org &&
      inviteSession.preferenceActor?.() === loadedScope.current.actor;
  }
  const [startDate, setStartDate] = useState(currentDate());
  const [endDate, setEndDate] = useState(currentDate());
  const [timed, setTimed] = useState(false);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const invalidTime = timed && (!startTime || !endTime || startTime >= endTime);
  function resetPeriod() {
    setStartDate(currentDate());
    setEndDate(currentDate());
    setTimed(false);
    setStartTime("");
    setEndTime("");
  }
  const [reasonCategory, setReasonCategory] = useState<LeaveReasonCategory>(DEFAULT_REASON_CATEGORY);
  const [reasonNote, setReasonNote] = useState("");
  const [editingRequest, setEditingRequest] = useState<ParentLeaveRequest | null>(null);
  const [busyId, setBusyId] = useState("");
  const mounted = useRef(false);
  const inFlight = useRef(false);

  useEffect(() => {
    mounted.current = true;
    void loadInitial();
    return () => {
      mounted.current = false;
    };
  }, []);

  const readId = useRef(0);
  const hidden = useRef(false);
  const reload = useRef(false);
  useDidHide(() => {
    hidden.current = true;
    reload.current = true;
    readId.current++;
    setStatus("LOADING");
  });
  useDidShow(() => {
    hidden.current = false;
    resume();
  });
  function resume() {
    if (!mounted.current || hidden.current || !reload.current || inFlight.current) return;
    reload.current = false;
    void loadInitial();
  }
  function finishWrite() {
    inFlight.current = false;
    if (!mounted.current) return;
    setBusyId("");
    resume();
  }

  function handleReadError(error: unknown) {
    const code = (error as { statusCode?: number })?.statusCode;
    if (code === 401 || code === 403) {
      setStudents([]);
      setRequests([]);
      setEditingRequest(null);
      setSelectedRelationId("");
      setHistory(false);
      resetPeriod();
      setReasonCategory(DEFAULT_REASON_CATEGORY);
      setReasonNote("");
      if (code === 401) void Taro.redirectTo({ url: "/pages/auth/login/index" });
    }
    setMessage(errorMessage(error));
    setStatus("ERROR");
  }

  async function loadData(resultMessage?: string, finishedEdit = false) {
    const requestId = ++readId.current;
    const session = inviteSession.snapshot;
    if (!hasRoleAccess(session, "PARENT")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    const campus = selectedCampus();
    setStatus("LOADING");
    try {
      const [relations, leaveRequests] = await Promise.all([
        loadParentGuardianRelationships((path) => inviteSession.getAuthenticated(path), true),
        loadParentLeaveRequests((path) => inviteSession.getAuthenticated(path)),
      ]);
      if (!mounted.current || requestId !== readId.current) return;
      if (session !== inviteSession.snapshot || !hasRoleAccess(session, "PARENT")) return handleReadError({ statusCode: 403 });
      if (campus !== selectedCampus()) return handleReadError({ statusCode: 403 });
      const active = relations.filter(row => row.status === "ACTIVE");
      const approvedStudents = active.map(row => {
        const selectable = !!row.studentLabel && !active.some(other =>
          other.id !== row.id && (row.studentId === other.studentId ||
            (other.studentLabel === row.studentLabel && other.classLabel === row.classLabel)));
        const name = [row.studentLabel, row.classLabel].filter(Boolean).join(" · ");
        return { id: row.id, studentId: row.studentId, selectable,
          studentLabel: selectable ? name : (name ? name + " · " : "") + "请联系校区核实" };
      });
      const initial = !loadedScope.current;
      // restore() refreshes the snapshot object even when the login is unchanged.
      const owner = inviteSession.preferenceScope?.() ?? session;
      const actor = inviteSession.preferenceActor?.();
      const org = inviteSession.organization?.selected?.id;
      const changedScope = !initial && (campus !== loadedScope.current?.campus ||
        owner !== loadedScope.current?.owner || actor !== loadedScope.current?.actor || org !== loadedScope.current?.org);
      const retained = !changedScope && approvedStudents.find(student => student.selectable &&
        student.id === selectedRelationId && student.studentId === selectedStudent?.studentId);
      const reset = changedScope || (!!selectedRelationId && !retained);
      const staleEdit = !finishedEdit && editingRequest && !leaveRequests.some(row =>
        row.id === editingRequest.id && row.studentId === editingRequest.studentId &&
        row.version === editingRequest.version && row.actions.includes("resubmit"));
      loadedScope.current = { campus, session, owner, actor, org };
      setStudents(approvedStudents);
      const activeIds = new Set(approvedStudents.map(student => student.studentId));
      setRequests(leaveRequests.filter(row => activeIds.has(row.studentId)));
      setPageNumber(1);
      if (reset) setHistory(false);
      if (reset || staleEdit) {
        setEditingRequest(null);
        resetPeriod();
        setReasonCategory(DEFAULT_REASON_CATEGORY);
        setReasonNote("");
      }
      const only = initial && approvedStudents.length === 1 ? approvedStudents[0] : undefined;
      setSelectedRelationId(retained ? retained.id : only?.selectable ? only.id : "");
      setMessage(reset ? "校区或关联信息已变化，请重新选择学生并核对日期。"
        : staleEdit ? "原申请已更新，请查看最新处理结果。"
        : resultMessage ?? (approvedStudents.length
        ? "仅为已确认关联的学生提交申请。申请及审核结果由机构服务保存。"
        : "暂无已确认关联的学生，请先完成关系审核。"));
      setStatus("READY");
    } catch (error) {
      if (!mounted.current || requestId !== readId.current) return;
      handleReadError(error);
    }
  }

  async function loadInitial() {
    const attempt = ++readId.current;
    setStatus("LOADING");
    try {
      const session = await inviteSession.restore();
      if (!mounted.current || attempt !== readId.current) return;
      if (!hasRoleAccess(session, "PARENT")) {
        void Taro.redirectTo({ url: "/pages/auth/login/index" });
        return;
      }
      await loadData();
    } catch (error) {
      if (!mounted.current || attempt !== readId.current) return;
      setMessage(errorMessage(error));
      setStatus("ERROR");
    }
  }

  async function refresh() {
    if (inFlight.current) return;
    if (!hasRoleAccess(inviteSession.snapshot, "PARENT")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    await loadData("请假申请列表已更新。");
  }

  async function handleActionError(error: unknown) {
    if (!mounted.current) return;
    const code = (error as { statusCode?: number })?.statusCode;
    if (code === 409) {
      await loadData("日期或申请状态有冲突，已刷新记录，请核对后再操作。");
    } else if (code === 401 || code === 403) {
      handleReadError(error);
    } else {
      setMessage(errorMessage(error));
    }
  }

  async function submit() {
    if (inFlight.current || busyId || status !== "READY") return;
    if (!currentScope()) return loadData();
    const student = selectedStudent;
    if (!student) {
      setMessage("请先选择已确认关联的学生。");
      return;
    }
    if (!hasRoleAccess(inviteSession.snapshot, "PARENT")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    inFlight.current = true;
    setBusyId("FORM");
    const period = timed ? { startDate, endDate: startDate, startTime, endTime } : { startDate, endDate };
    try {
      if (editingRequest) {
        await runParentLeaveAction(
          (path, body) => inviteSession.postAuthenticated(path, body),
          editingRequest,
          "resubmit",
          { ...period, reasonCategory, reasonNote },
        );
        if (!mounted.current || !currentScope()) return;
        setEditingRequest(null);
        setReasonNote("");
        if (hidden.current || reload.current) return;
        await loadData("申请已重新提交，当前状态已更新。", true);
      } else {
        await createParentLeaveRequest(
          (path, body) => inviteSession.postAuthenticated(path, body),
          { studentId: student.studentId, ...period, reasonCategory, reasonNote },
        );
        if (!mounted.current || !currentScope()) return;
        setReasonNote("");
        if (hidden.current || reload.current) return;
        await loadData("申请已提交，当前状态已更新。");
      }
    } catch (error) {
      if (!hidden.current && !reload.current) await handleActionError(error);
    } finally {
      finishWrite();
    }
  }

  function beginResubmit(request: ParentLeaveRequest) {
    if (!request.actions.includes("resubmit") || busyId || inFlight.current) return;
    const relation = students.find(student => student.studentId === request.studentId && student.selectable);
    if (!relation) {
      setMessage("当前关联已变化，暂时不能重新提交这条申请。");
      return;
    }
    setSelectedRelationId(relation.id);
    setPageNumber(1);
    setStartDate(request.startDate);
    setEndDate(request.endDate);
    setTimed(!!request.startTime);
    setStartTime(request.startTime ?? "");
    setEndTime(request.endTime ?? "");
    setReasonCategory(request.reasonCategory);
    setReasonNote(request.reasonNote ?? "");
    setEditingRequest(request);
    setMessage("请核对并修改退回申请，再提交审核。");
    void Taro.pageScrollTo({ scrollTop: 0, duration: 200 });
  }

  async function runAction(request: ParentLeaveRequest, action: ParentLeaveAction) {
    if (!currentScope()) return loadData();
    if (action === "resubmit") {
      beginResubmit(request);
      return;
    }
    if (!request.actions.includes(action) || inFlight.current || busyId) return;
    if (!hasRoleAccess(inviteSession.snapshot, "PARENT")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    const beforeConfirm = readId.current;
    const actionName = action === "withdraw" ? "删除申请" : "确认已查看";
    const confirmation = await Taro.showModal({
      title: `确认${actionName}`,
      content: action === "withdraw" ? "申请会撤回并从当前列表移出，老师将不再审核。" : "确认已查看本次请假申请结果。",
      confirmText: actionName,
      cancelText: "再看看",
    });
    if (!confirmation.confirm || inFlight.current || !mounted.current || beforeConfirm !== readId.current) return;
    if (!currentScope()) return loadData();
    inFlight.current = true;
    setBusyId(request.id);
    try {
      await runParentLeaveAction(
        (path, body) => inviteSession.postAuthenticated(path, body),
        request,
        action,
      );
      if (!mounted.current || !currentScope() || hidden.current || reload.current) return;
      await loadData(action === "withdraw" ? "申请已撤回，状态已更新。" : "已确认查看申请结果。 ");
    } catch (error) {
      if (!hidden.current && !reload.current) await handleActionError(error);
    } finally {
      finishWrite();
    }
  }

  if (status === "READY" && !currentScope()) {
    return <View className="parent-leave-page">
      <Button className="parent-return" onClick={() => void Taro.reLaunch({ url: "/pages/parent/home/index" })}>返回首页</Button>
      <Text className="leave-message">账号或校区已变化，请重新读取申请。</Text>
      <Button className="leave-button mini-refresh-button" onClick={() => void refresh()}>重新读取</Button>
    </View>;
  }
  const studentRequests = selectedStudent
    ? requests.filter(row => row.studentId === selectedStudent.studentId)
    : requests;
  const visibleRequests = history ? studentRequests : studentRequests.filter(row => row.status !== "WITHDRAWN");
  const { rows, page, pages } = leavePage(visibleRequests, pageNumber);
  function turnPage(next: number) {
    if (!currentScope()) return void refresh();
    setPageNumber(next);
    void Taro.pageScrollTo({ selector: "#leave-records", duration: 0 });
  }

  const studentLabels = students.map((student) => student.studentLabel);
  const selectedReasonIndex = Math.max(0, REASON_CATEGORIES.indexOf(reasonCategory));

  return (
    <View className="parent-leave-page">
      <Button className="parent-return" onClick={() => void Taro.reLaunch({ url: "/pages/parent/home/index" })}>返回首页</Button>
      <View className="leave-brand">
        {inviteSession.brand.logo ? <Image className="leave-brand-logo" src={inviteSession.brand.logo} mode="aspectFit" ariaLabel={inviteSession.brand.name} /> : <Text>{inviteSession.brand.name}</Text>}
      </View>

      <View className="leave-card">
        <Text className="leave-eyebrow">家长端 · 请假服务</Text>
        <Text className="leave-title">请假申请</Text>
        <Text className="leave-copy">选择已确认关联的学生和日期，提交后可在本页查看审核结果。</Text>
        <Text className={`leave-message${status === "ERROR" ? " leave-error" : ""}`}>{message}</Text>
      </View>

      {status === "LOADING" ? (
        <View className="leave-card">
          <Text className="leave-copy">正在读取请假申请…</Text>
        </View>
      ) : null}

      {status === "ERROR" ? (
        <View className="leave-card">
          <Text className="leave-section-title">暂时无法读取</Text>
          <Button className="leave-button mini-refresh-button" onClick={() => void refresh()}>重新读取</Button>
        </View>
      ) : null}

      {status === "READY" && students.length > 0 ? (
        <View className="leave-card">
          <Text className="leave-section-title">{editingRequest ? "修改退回申请" : "填写申请"}</Text>
          <View className="leave-field">
            <Text className="leave-field-label">学生</Text>
            <Picker
              mode="selector"
              range={studentLabels}
              value={Math.max(0, students.findIndex(student => student.id === selectedRelationId))}
              disabled={!!editingRequest || !!busyId}
              onChange={(event) => {
                const student = students[Number(event.detail.value)];
                if (!student?.selectable || student.id !== selectedRelationId) setReasonNote("");
                setSelectedRelationId(student?.selectable ? student.id : "");
                setHistory(false);
                setPageNumber(1);
                setMessage(student?.selectable ? "请核对学生和日期后提交。" : "学生称呼或班级无法区分，请联系校区核实。");
              }}
            >
              <View className="leave-picker">{selectedStudent?.studentLabel ?? "请选择学生"}</View>
            </Picker>
          </View>
          <View className="leave-date-row">
            <View className="leave-field">
              <Text className="leave-field-label">{timed ? "请假日期" : "开始日期"}</Text>
              <Picker mode="date" disabled={!!busyId} value={startDate} onChange={(event) => setStartDate(event.detail.value)}>
                <View className="leave-picker">{showDate(startDate)}</View>
              </Picker>
            </View>
            {!timed && <View className="leave-field">
              <Text className="leave-field-label">结束日期</Text>
              <Picker mode="date" disabled={!!busyId} value={endDate} onChange={(event) => setEndDate(event.detail.value)}>
                <View className="leave-picker">{showDate(endDate)}</View>
              </Picker>
            </View>}
          </View>
          <View className="leave-field">
            <Text className="leave-field-label">请假方式</Text>
            <Picker mode="selector" disabled={!!busyId} range={["整天", "指定时段（含半天）"]} value={timed ? 1 : 0}
              onChange={event => {
                const next = Number(event.detail.value) === 1;
                if (next !== timed) {
                  setTimed(next);
                  setEndDate(startDate);
                  setStartTime("");
                  setEndTime("");
                }
              }}>
              <View className="leave-picker">{timed ? "指定时段（北京时间）" : "整天"}</View>
            </Picker>
          </View>
          {timed && <View className="leave-date-row">
            <View className="leave-field">
              <Text className="leave-field-label">开始时间</Text>
              <Picker mode="time" disabled={!!busyId} value={startTime} onChange={event => setStartTime(event.detail.value)}>
                <View className="leave-picker">{startTime || "请选择"}</View>
              </Picker>
            </View>
            <View className="leave-field">
              <Text className="leave-field-label">结束时间</Text>
              <Picker mode="time" disabled={!!busyId} value={endTime} onChange={event => setEndTime(event.detail.value)}>
                <View className="leave-picker">{endTime || "请选择"}</View>
              </Picker>
            </View>
          </View>}
          {invalidTime && <Text className="leave-time-error" aria-live="polite">
            {startTime && endTime ? "结束时间须晚于开始时间。" : "请选择同一天内的实际起止时间。"}
          </Text>}
          <View className="leave-field">
            <Text className="leave-field-label">申请原因</Text>
            <Picker
              mode="selector"
              range={[...REASON_LABELS]}
              value={selectedReasonIndex}
              onChange={(event) => setReasonCategory(REASON_CATEGORIES[Number(event.detail.value)] ?? DEFAULT_REASON_CATEGORY)}
            >
              <View className="leave-picker">{REASON_LABELS[selectedReasonIndex]}</View>
            </Picker>
          </View>
          <View className="leave-field">
            <Text className="leave-field-label">请假事由（选填）</Text>
            <Textarea
              className="leave-reason-note"
              aria-label="请假事由（选填）"
              value={reasonNote}
              maxlength={200}
              disabled={!!busyId}
              placeholder="请简要说明安排，请勿填写病历、证件号或联系方式"
              onInput={(event) => setReasonNote(event.detail.value)}
            />
            <Text className="leave-meta leave-note-count">{reasonNote.length}/200</Text>
          </View>
          <Button
            className="leave-button"
            disabled={!!busyId || !selectedStudent || !!invalidTime}
            loading={busyId === "FORM"}
            onClick={() => void submit()}
          >
            {editingRequest ? "重新提交审核" : "提交请假申请"}
          </Button>
          {editingRequest ? (
            <Button
              className="leave-button leave-button-secondary"
              disabled={!!busyId}
              onClick={() => { setEditingRequest(null); setReasonNote(""); }}
            >
              取消修改
            </Button>
          ) : null}
        </View>
      ) : null}

      {status === "READY" && students.length === 0 ? (
        <View className="leave-card">
          <Text className="leave-section-title">暂无已确认关联的学生</Text>
          <Text className="leave-copy">完成家长关系审核后，就可以在这里提交请假申请。</Text>
        </View>
      ) : null}

      {status === "READY" ? (
        <View>
          <View className="leave-card" id="leave-records">
            <Text className="leave-section-title">申请记录</Text>
          </View>
          {studentRequests.some(row => row.status === "WITHDRAWN") && (
            <Button className="leave-button leave-button-secondary" disabled={!!busyId}
              onClick={() => { setHistory(!history); setPageNumber(1); }}>
              {history ? "收起撤回记录" : "查看撤回记录"}
            </Button>
          )}
          {visibleRequests.length === 0 ? (
            <View className="leave-card"><Text className="leave-copy">目前没有请假申请。</Text></View>
          ) : rows.map((request) => (
            <View className="leave-card" key={request.id}>
              <Text className="leave-eyebrow">{STATUS_LABEL[request.status]}</Text>
              <Text className="leave-student">{students.find(student => student.studentId === request.studentId && student.selectable)?.studentLabel ?? request.studentLabel}</Text>
              <Text className="leave-meta">{leavePeriod(request)}</Text>
              <Text className="leave-meta">申请原因：{request.reasonCategory === "FAMILY_ARRANGEMENT" ? "家庭安排" : "临时事项"}</Text>
              {request.reasonNote && <Text className="leave-meta">请假事由：{request.reasonNote}</Text>}
              <Text className="leave-meta">{request.acknowledged ? "已确认查看结果" : "结果知悉：待确认"}</Text>
              {request.actions.some((action) => ["withdraw", "resubmit", "acknowledge"].includes(action)) ? (
                <View className="leave-action-row">
                  {request.actions.includes("withdraw") ? (
                    <Button className="leave-button leave-button-secondary mini-danger" disabled={!!busyId} onClick={() => void runAction(request, "withdraw")}>删除申请</Button>
                  ) : null}
                  {request.actions.includes("resubmit") ? (
                    <Button className="leave-button" disabled={!!busyId} onClick={() => void runAction(request, "resubmit")}>修改并重提</Button>
                  ) : null}
                  {request.actions.includes("acknowledge") ? (
                    <Button className="leave-button" disabled={!!busyId} onClick={() => void runAction(request, "acknowledge")}>确认已查看</Button>
                  ) : null}
                </View>
              ) : null}
            </View>
          ))}
          {pages > 1 && <View className="leave-card">
            <Text className="leave-meta" aria-live="polite">{`第 ${page} / ${pages} 页，共 ${visibleRequests.length} 条`}</Text>
            <View className="leave-action-row">
              <Button className="leave-button" disabled={!!busyId || page === 1} onClick={() => turnPage(page - 1)}>上一页</Button>
              <Button className="leave-button" disabled={!!busyId || page === pages} onClick={() => turnPage(page + 1)}>下一页</Button>
            </View>
          </View>}
        </View>
      ) : null}

      <Text className="leave-footnote">请假申请仅显示当前账号已获准查看的学生与记录。</Text>
    </View>
  );
}
