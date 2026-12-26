import { StaffJobs } from "../../../components/staff-jobs";
import { Button, Image, Picker, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import { selectedCampus } from "../../../campus/current-campus";
import {
  LEAVE_PAGE_SIZE,
  leavePage,
  leavePeriod,
  loadStaffLeaveRequests,
  loadApprovedStaffLeaves,
  reviewStaffLeaveRequest,
  type StaffLeaveAction,
  type StaffLeaveRequest,
} from "../../../leave/leave-requests";
import "./index.css";

type PageStatus = "LOADING" | "READY" | "ERROR";

function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    const statusCode = Number(error.statusCode);
    if (statusCode === 401) return "登录状态已过期，请重新登录后查看。";
    if (statusCode === 403) return "当前账号没有请假审核权限，请联系机构负责人。";
    if (statusCode === 409) return "申请状态已变化，请刷新列表后再审核。";
    if (statusCode === 503) return "机构服务暂未连接，请稍后再试。";
  }
  return "请假审核列表暂时无法读取，请稍后重试。";
}

function reasonLabel(category: StaffLeaveRequest["reasonCategory"]): string {
  return category === "FAMILY_ARRANGEMENT" ? "家庭安排" : "临时事项";
}

export default function StaffLeavePage() {
  const inviteSession = useOrganizationPageSession();
  const [status, setStatus] = useState<PageStatus>("LOADING");
  const [message, setMessage] = useState("正在读取当前账号可审核的请假申请…");
  const [requests, setRequests] = useState<StaffLeaveRequest[]>([]);
  const [approved, setApproved] = useState(false);
  const reading = useRef(0);
  const [busyId, setBusyId] = useState("");
  const [pageNumber, setPageNumber] = useState(1);
  const [studentId, setStudentId] = useState("");
  const loadedScope = useRef<{ campus?: string; session: typeof inviteSession.snapshot } | null>(null);
  function currentScope() {
    const session = inviteSession.snapshot;
    return hasRoleAccess(session, "STAFF") && session === loadedScope.current?.session &&
      selectedCampus() === loadedScope.current.campus;
  }
  const mounted = useRef(false);
  const inFlight = useRef(false);

  useEffect(() => {
    mounted.current = true;
    void loadInitial();
    return () => {
      mounted.current = false;
      reading.current++;
    };
  }, []);

  async function loadInitial() {
    try {
      const session = await inviteSession.restore();
      if (!mounted.current) return;
      if (!hasRoleAccess(session, "STAFF")) {
        void Taro.redirectTo({ url: "/pages/auth/login/index" });
        return;
      }
      await refreshQueue();
    } catch (error) {
      if (!mounted.current) return;
      setRequests([]);
      setMessage(errorMessage(error));
      setStatus("ERROR");
    }
  }

  async function refreshQueue(resultMessage?: string, conflictId?: string, history = approved) {
    const generation = ++reading.current;
    const session = inviteSession.snapshot;
    const campus = selectedCampus();
    if (!hasRoleAccess(session, "STAFF")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    setStatus("LOADING");
    try {
      const load = history ? loadApprovedStaffLeaves : loadStaffLeaveRequests;
      const next = await load(path => inviteSession.getAuthenticated(path));
      if (generation !== reading.current) return;
      if (!mounted.current) return;
      if (session !== inviteSession.snapshot || !hasRoleAccess(session, "STAFF") || campus !== selectedCampus()) {
        setRequests([]);
        setMessage("账号或校区已变化，请重新读取申请。");
        setStatus("ERROR");
        return;
      }
      if (!currentScope() || next.length <= LEAVE_PAGE_SIZE || !next.some(row => row.studentId === studentId)) {
        setStudentId("");
      }
      loadedScope.current = { campus, session };
      setRequests(next);
      setPageNumber(1);
      setMessage(conflictId ? next.some(row => row.id === conflictId)
        ? "申请状态或考勤有冲突，已刷新，请核实后再处理。"
        : "这条申请已处理或已移出待审范围，列表已更新。"
        : resultMessage ?? (history ? (next.length ? "已读取本班审批通过的请假记录。" : "暂无审批通过的请假记录。") : next.length
        ? "仅显示当前账号授权范围内的待审核申请。"
        : "当前账号范围内暂无待审核申请。"));
      setStatus("READY");
    } catch (error) {
      if (!mounted.current || generation !== reading.current) return;
      setRequests([]);
      if ((error as { statusCode?: number })?.statusCode === 401) void Taro.redirectTo({ url: "/pages/auth/login/index" });
      setMessage(errorMessage(error));
      setStatus("ERROR");
    }
  }

  async function review(request: StaffLeaveRequest, action: StaffLeaveAction) {
    if (inFlight.current || busyId || !request.actions.includes(action)) return;
    if (!currentScope()) return refreshQueue();
    const actionLabel = action === "confirm" ? "同意请假" : "退回补充";
    const confirmation = await Taro.showModal({
      title: `确认${actionLabel}`,
      content: `将${actionLabel}：${request.studentLabel}，${leavePeriod(request)}。`,
      confirmText: actionLabel,
      cancelText: "再看看",
    });
    if (!confirmation.confirm || inFlight.current || !mounted.current) return;
    if (!currentScope()) return refreshQueue();

    inFlight.current = true;
    setBusyId(request.id);
    try {
      await reviewStaffLeaveRequest(
        (path, body) => inviteSession.postAuthenticated(path, body),
        request,
        action,
      );
      if (!mounted.current) return;
      await refreshQueue(action === "confirm" ? "已同意请假，审核列表已更新。" : "已退回补充，审核列表已更新。");
    } catch (error) {
      if (!mounted.current) return;
      const code = (error as { statusCode?: number })?.statusCode;
      if (code === 409) {
        await refreshQueue(undefined, request.id);
        return;
      }
      setRequests([]);
      if (code === 401) void Taro.redirectTo({ url: "/pages/auth/login/index" });
      setMessage(errorMessage(error));
      setStatus("ERROR");
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusyId("");
    }
  }

  if (status === "READY" && !currentScope()) {
    return <View className="staff-leave-card">
      <Text className="staff-leave-message">账号或校区已变化，请重新读取申请。</Text>
      <Button className="staff-leave-button mini-refresh-button" onClick={() => void refreshQueue()}>重新读取</Button>
    </View>;
  }
  const students = new Map<string, string>();
  if (requests.length > LEAVE_PAGE_SIZE) {
    for (const row of requests) students.set(row.studentId, row.studentLabel + " · " + row.classLabel);
  }
  const studentIds = ["", ...students.keys()];
  const filtered = studentId ? requests.filter(row => row.studentId === studentId) : requests;
  const { rows, page, pages } = leavePage(filtered, pageNumber);
  function turnPage(next: number) {
    if (!currentScope()) return void refreshQueue();
    setPageNumber(next);
    void Taro.pageScrollTo({ scrollTop: 0, duration: 0 });
  }

  return (
    <View className="staff-leave-page staff-surface">
      <StaffJobs />
      <View className="staff-leave-brand">
        {inviteSession.brand.logo ? <Image className="staff-leave-brand-logo" src={inviteSession.brand.logo} mode="aspectFit" ariaLabel={inviteSession.brand.name} /> : <Text>{inviteSession.brand.name}</Text>}
      </View>

      <View className="staff-leave-card">
        <Text className="staff-leave-eyebrow">老师端 · 请假服务</Text>
        <Text className="staff-leave-title">请假审核</Text>
        <View className="staff-leave-action-row">
          {[false, true].map(history => <Button key={String(history)} className="staff-leave-button"
            disabled={approved === history || !!busyId || status === "LOADING"} onClick={() => {
              setApproved(history); setStudentId(""); setRequests([]); void refreshQueue(undefined, undefined, history);
            }}>{history ? "请假记录" : "待审核申请"}</Button>)}
        </View>
        <Text className={`staff-leave-message${status === "ERROR" ? " staff-leave-error" : ""}`}>{message}</Text>
        <Button
          className="staff-leave-button staff-leave-wide-button mini-refresh-button"
          disabled={status === "LOADING" || !!busyId}
          onClick={() => void refreshQueue("请假审核列表已更新。")}
        >
          {approved ? "刷新请假记录" : "刷新申请"}
        </Button>
      </View>

      {status === "LOADING" ? (
        <View className="staff-leave-card"><Text className="staff-leave-copy">正在读取申请…</Text></View>
      ) : null}

      {status === "ERROR" ? (
        <View className="staff-leave-card">
          <Text className="staff-leave-section-title">暂时无法读取</Text>
          <Button className="staff-leave-button staff-leave-wide-button mini-refresh-button" onClick={() => void refreshQueue()}>
            重新读取
          </Button>
        </View>
      ) : null}

      {status === "READY" && requests.length === 0 ? (
        <View className="staff-leave-card">
          <Text className="staff-leave-section-title">{approved ? "暂无审批通过的请假记录" : "暂无待审核申请"}</Text>
          <Text className="staff-leave-empty">{approved ? "审批通过后，可在这里查看孩子、班级和请假日期。" : "家长提交申请后，会按当前老师账号的校区和班级范围显示在这里。"}</Text>
        </View>
      ) : null}

      {status === "READY" && students.size > 1 && (
        <View className="staff-leave-card">
          <Picker mode="selector" range={["全部学生", ...students.values()]}
            disabled={!!busyId} value={Math.max(0, studentIds.indexOf(studentId))}
            onChange={event => {
              setStudentId(studentIds[Number(event.detail.value)] ?? "");
              setPageNumber(1);
            }}>
            <View className="staff-leave-button staff-leave-button-secondary">筛选学生 · {students.get(studentId) ?? "全部学生"}</View>
          </Picker>
        </View>
      )}

      {status === "READY" ? rows.map((request) => (
        <View className="staff-leave-card" key={request.id}>
          <Text className="staff-leave-eyebrow">{approved ? "请假记录 · 已通过" : "请假申请 · 待审核"}</Text>
          <Text className="staff-leave-request-title">{request.studentLabel}</Text>
          <Text className="staff-leave-meta">班级：{request.classLabel}</Text>
          <Text className="staff-leave-meta">请假时段：{leavePeriod(request)}</Text>
          <Text className="staff-leave-meta">申请原因：{reasonLabel(request.reasonCategory)}</Text>
          {request.reasonNote && <Text className="staff-leave-meta">请假事由：{request.reasonNote}</Text>}
          <Text className="staff-leave-meta">最近更新：{new Date(request.updatedAt).toLocaleString("zh-CN")}</Text>
          {request.actions.includes("confirm") || request.actions.includes("return") ? (
            <View className="staff-leave-action-row">
              {request.actions.includes("confirm") ? (
                <Button
                  className="staff-leave-button"
                  disabled={!!busyId}
                  loading={busyId === request.id}
                  onClick={() => void review(request, "confirm")}
                >
                  同意请假
                </Button>
              ) : null}
              {request.actions.includes("return") ? (
                <Button
                  className="staff-leave-button staff-leave-button-secondary"
                  disabled={!!busyId}
                  onClick={() => void review(request, "return")}
                >
                  退回补充
                </Button>
              ) : null}
            </View>
          ) : null}
        </View>
      )) : null}

      {status === "READY" && pages > 1 && <View className="staff-leave-card">
        <Text className="staff-leave-meta" aria-live="polite">{`第 ${page} / ${pages} 页，共 ${filtered.length} 条`}</Text>
        <View className="staff-leave-action-row">
          <Button className="staff-leave-button" disabled={!!busyId || page === 1} onClick={() => turnPage(page - 1)}>上一页</Button>
          <Button className="staff-leave-button" disabled={!!busyId || page === pages} onClick={() => turnPage(page + 1)}>下一页</Button>
        </View>
      </View>}

      <Text className="staff-leave-footnote">审核范围由机构服务根据当前老师账号确定。</Text>
    </View>
  );
}
