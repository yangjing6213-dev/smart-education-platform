import { Button, Input, Text, View } from "@tarojs/components";
import Taro, { useDidShow, useDidHide, useUnload } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession, type inviteSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import { selectedCampus } from "../../../campus/current-campus";
import { navigateBackOrRedirect } from "../../../navigation";
import {
  confirmStaffPickupCredential,
  loadStaffPickupRecords,
  previewStaffPickupCredential,
  type PickupChecks,
  type StaffPickupPreview,
} from "../../../pickup/parent-pickup";
import "./index.css";
import { PickupExceptionPanel } from "./pickup-exception-panel";

type PageStatus = "LOADING" | "READY" | "ERROR" | "LOGIN";

const checkItems = [
  { key: "student", label: "核对学生本人" },
  { key: "recipient", label: "核对接送人" },
] as const;

function emptyChecks(): PickupChecks {
  return { student: false, recipient: false };
}

function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    const statusCode = Number(error.statusCode);
    if (statusCode === 401) return "登录已过期，请重新登录。";
    if (statusCode === 403) return "当前老师账号没有接送核验权限。";
    if (statusCode === 409 || statusCode === 404) {
      const code = "code" in error && typeof error.code === "string" ? error.code : "";
      const reasons: Record<string, string> = {
        PICKUP_CREDENTIAL_USED: "此凭证已完成核验，请查看核验记录。",
        PICKUP_CREDENTIAL_EXPIRED: "此凭证已过期，请家长重新生成。",
        PICKUP_CREDENTIAL_REPLACED: "此凭证已更新或撤销，请家长出示当前有效的二维码。",
        PICKUP_NOT_ARRIVED: "尚无今日到校记录，请先核对并登记到校，再扫描有效凭证。",
        PICKUP_ALREADY_DEPARTED: "学生今天已登记离校，请核对离校记录。",
        PICKUP_ATTENDANCE_PENDING: "今天的考勤正在纠错，请处理完成后重新核验。",
        PICKUP_ARRIVAL_TIME: "登记的到校时间尚未到，请先核对今日到校时间。",
      };
      return reasons[code] ?? (statusCode === 404 ? "未找到有效凭证，请核对二维码。" : "授权或考勤状态有变化，请刷新并核对当前记录。");
    }
    if (statusCode === 503) return "机构服务暂未连接，请稍后重试。";
  }
  return "接送核验暂时无法处理，请重新扫码或手动输入。";
}

type StaffSession = typeof inviteSession.snapshot;
type PickupForm = {
  session: StaffSession | null;
  entryId: symbol;
  campus: ReturnType<typeof selectedCampus>;
  credential: string;
  preview: StaffPickupPreview | null;
  checks: PickupChecks;
  action: "IDLE" | "SCAN" | "PREVIEW" | "CONFIRM";
};

type CameraScan = {
  pending: PickupForm;
  campus: ReturnType<typeof selectedCampus>;
  finished: boolean;
  value: string | null;
};

function emptyForm(session: StaffSession | null = null, credential = ""): PickupForm {
  return {
    session,
    entryId: Symbol(),
    campus: selectedCampus(),
    credential,
    preview: null,
    checks: emptyChecks(),
    action: "IDLE",
  };
}

export default function StaffPickupPage() {
  const inviteSession = useOrganizationPageSession();
  const [status, setStatus] = useState<PageStatus>("LOADING");
  const [message, setMessage] = useState("正在确认老师任务权限…");
  const [form, setForm] = useState<PickupForm>(emptyForm);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof loadStaffPickupRecords>> | null>();
  const historyRun = useRef(0);
  const live = useRef(form);
  const active = useRef(false);
  const restoring = useRef<ReturnType<typeof inviteSession.restore> | null>(null);
  const camera = useRef<CameraScan | null>(null);
  const scannedCampus = useRef<ReturnType<typeof selectedCampus> | null>(null);
  const signedIn = form.session !== null && form.session === inviteSession.snapshot && form.campus === selectedCampus();
  const accountChanged = status === "READY" && !signedIn;
  const ready = status === "READY" && signedIn;
  const preview = ready ? form.preview : null;
  const credential = ready ? form.credential : "";
  const checks = form.checks;
  const busy = form.action !== "IDLE";

  // Expiry closes the review and its pending confirmation dialog, never an already sent request.
  const sending = useRef<PickupForm | null>(null);
  function expire() {
    display(emptyForm(live.current.session));
    setMessage("接送凭证已过期，请家长重新生成并核对。");
  }
  useEffect(() => {
    if (!preview) return;
    const timer = setTimeout(() => {
      const latest = live.current;
      if (latest.preview === preview && sending.current !== latest && current(latest)) expire();
    }, Math.max(0, Date.parse(preview.expiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [preview]);

  function display(next: PickupForm) {
    scannedCampus.current = null;
    live.current = next;
    setForm(next);
  }
  async function refreshHistory(session: StaffSession) {
    const run = ++historyRun.current;
    const campus = selectedCampus();
    setHistory(undefined);
    const rows = await loadStaffPickupRecords(path => inviteSession.getAuthenticated(path)).catch(() => null);
    if (run === historyRun.current && active.current && session === inviteSession.snapshot &&
        campus === selectedCampus() && live.current.session === session) setHistory(rows);
  }

  function clear(next: PageStatus, text: string) {
    historyRun.current++;
    setHistory(undefined);
    camera.current = null;
    display(emptyForm());
    setStatus(next);
    setMessage(text);
  }
  function leave() {
    active.current = false;
    sending.current = null;
    clear("LOADING", "正在确认老师任务权限…");
  }

  useDidShow(() => {
    // WeChat may show the already-visible page again after delivering a camera result.
    if (
      active.current &&
      scannedCampus.current !== null &&
      scannedCampus.current === selectedCampus() &&
      current(live.current)
    ) return;
    active.current = true;
    const scan = camera.current;
    if (
      scan &&
      live.current === scan.pending &&
      scan.campus === selectedCampus() &&
      current(scan.pending)
    ) {
      setStatus("READY");
      finishCamera(scan);
      return;
    }
    void loadInitial();
  });
  useDidHide(() => {
    active.current = false;
    // A native camera roundtrip may hide this page. Its form contains no preview or credential.
    if (camera.current && live.current === camera.current.pending) {
      setStatus("LOADING");
      return;
    }
    leave();
  });
  useUnload(leave);

  async function loadInitial() {
    if (!active.current) return;
    clear("LOADING", "正在确认老师任务权限…");
    const visit = live.current;
    try {
      if (restoring.current) {
        await restoring.current;
        if (live.current !== visit) return;
      }
      const pending = inviteSession.restore();
      restoring.current = pending;
      let session: StaffSession;
      try {
        session = await pending;
      } finally {
        if (restoring.current === pending) restoring.current = null;
      }
      if (live.current !== visit) return;
      if (session.status === "SIGNED_OUT") clear("LOGIN", "请登录老师账号后核验接送。");
      else if (session !== inviteSession.snapshot || session.status !== "READY")
        clear("ERROR", "账号状态暂时无法确认，请重试。");
      else if (!hasRoleAccess(session, "STAFF")) clear("ERROR", "当前账号没有老师接送核验权限。");
      else {
        display(emptyForm(session));
        void refreshHistory(session);
        setMessage("扫描接送人出示的二维码，相机不可用时可手动输入。仅显示现场核验所需信息。");
        setStatus("READY");
      }
    } catch (error) {
      if (live.current === visit) clear("ERROR", errorMessage(error));
    }
  }

  // A pending dialog, lookup or tap belongs only to this exact visible form and verified employee.
  function current(expected: PickupForm): boolean {
    if (!active.current || live.current !== expected) return false;
    const session = inviteSession.snapshot;
    if (session.status === "SIGNED_OUT") clear("LOGIN", "登录已过期，请重新登录。");
    else if (expected.campus !== selectedCampus()) clear("ERROR", "校区已变化，请重新核对。");
    else if (!expected.session || expected.session !== session || !hasRoleAccess(session, "STAFF"))
      clear("ERROR", "账号信息已变化，请重新确认老师账号。");
    else if (expected.preview && sending.current !== expected && Date.parse(expected.preview.expiresAt) <= Date.now()) expire();
    else return true;
    return false;
  }
  function begin(action: PickupForm["action"]): PickupForm | null {
    if (busy || !current(form)) return null;
    const pending = { ...(action === "SCAN" ? emptyForm(form.session) : form), action };
    display(pending);
    return pending;
  }

  function editCredential(value: string) {
    const latest = live.current;
    // Multiple native input events may arrive between renders of the same field.
    if (
      latest.entryId !== form.entryId ||
      latest.preview ||
      (latest.action !== "IDLE" && latest.action !== "PREVIEW") ||
      !current(latest)
    )
      return;
    display({ ...latest, credential: value, action: "IDLE" });
    setMessage("请扫描或输入当前凭证，再查询接送信息。");
  }

  function resetPreview() {
    if (busy || !current(form)) return;
    display(emptyForm(form.session));
    setMessage("请扫描或输入当前凭证，再查询接送信息。");
  }
  function fail(pending: PickupForm, error: unknown) {
    if (!current(pending)) return;
    const code =
      typeof error === "object" && error !== null && "statusCode" in error ? error.statusCode : 0;
    if (code === 401 || code === 403) clear(code === 401 ? "LOGIN" : "ERROR", errorMessage(error));
    else {
      display(emptyForm(pending.session));
      setMessage(errorMessage(error));
    }
  }

  function finishCamera(scan: CameraScan) {
    if (!scan.finished || !active.current || camera.current !== scan) return;
    if (scan.campus !== selectedCampus()) {
      clear("ERROR", "校区已变化，请重新确认老师账号后扫码。");
      return;
    }
    if (!current(scan.pending)) return;
    camera.current = null;
    display(emptyForm(scan.pending.session, scan.value ?? ""));
    if (scan.value && /^[A-Za-z0-9_-]{43}$/u.test(scan.value)) scannedCampus.current = scan.campus;
    setMessage(
      scan.value === null
        ? "扫码已取消或相机不可用，可手动输入接送凭证。"
        : "已读取二维码，请查询并核对接送信息。",
    );
  }

  async function scanCredential() {
    const pending = begin("SCAN");
    if (!pending) return;
    const scan: CameraScan = {
      pending,
      campus: selectedCampus(),
      finished: false,
      value: null,
    };
    camera.current = scan;
    try {
      const result = await Taro.scanCode({ onlyFromCamera: true, scanType: ["qrCode"] });
      if (camera.current !== scan) return;
      scan.value = result.result.trim();
    } catch {
      if (camera.current !== scan) return;
    }
    if (camera.current === scan) {
      scan.finished = true;
      finishCamera(scan);
    }
  }

  async function previewCredential() {
    if (!credential.trim()) return;
    const pending = begin("PREVIEW");
    if (!pending) return;
    try {
      const result = await previewStaffPickupCredential(
        (path, body) => inviteSession.postAuthenticated(path, body),
        pending.credential.trim(),
      );
      if (!current(pending)) return;
      if (Date.parse(result.expiresAt) <= Date.now()) return expire();
      display({ ...pending, preview: result, checks: emptyChecks(), action: "IDLE" });
      setMessage("系统已验证授权，请现场核对学生本人和接送人。");
    } catch (error) {
      fail(pending, error);
    }
  }

  function toggleCheck(key: keyof PickupChecks) {
    const latest = live.current;
    if (
      !preview ||
      latest.entryId !== form.entryId ||
      latest.preview !== preview ||
      latest.action !== "IDLE" ||
      !current(latest)
    )
      return;
    display({ ...latest, checks: { ...latest.checks, [key]: !latest.checks[key] } });
  }

  async function confirmPickup() {
    if (!preview || !current(form)) return;
    const allChecksComplete = checks.student && checks.recipient;
    if (!allChecksComplete) {
      setMessage("请核对学生本人和接送人后再确认离校。");
      return;
    }
    const pending = begin("CONFIRM");
    if (!pending) return;
    try {
      const confirmation = await Taro.showModal({
        title: "确认接送完成",
        content: `已现场核对${preview.studentLabel}和${preview.recipientLabel}？系统将再次验证授权并登记离校。`,
        confirmText: "确认离校",
        cancelText: "再核对",
      });
      if (!current(pending)) return;
      if (!confirmation.confirm) {
        display({ ...pending, action: "IDLE" });
        return;
      }
      sending.current = pending;
      await confirmStaffPickupCredential(
        (path, body) => inviteSession.postAuthenticated(path, body),
        pending.credential.trim(),
        pending.checks,
      );
      if (!current(pending)) return;
      display(emptyForm(pending.session));
      setMessage("接送核验完成，离校状态已更新。");
      if (pending.session) void refreshHistory(pending.session);
    } catch (error) {
      const statusCode = typeof error === "object" && error && "statusCode" in error
        ? Number(error.statusCode) : 0;
      if (sending.current === pending && (!statusCode || statusCode >= 500) && current(pending)) {
        display(emptyForm(pending.session));
        if (pending.session) void refreshHistory(pending.session);
        setMessage("离校登记结果待核实。请先联系校区核对记录，勿重复提交。");
      } else fail(pending, error);
    } finally {
      if (sending.current === pending) sending.current = null;
    }
  }

  return (
    <View className="staff-pickup-page staff-surface">
      <Button
        className="staff-return"
        onClick={() => {
          leave();
          navigateBackOrRedirect(
            Taro.getCurrentPages().length,
            "/pages/staff/workbench/index",
            () => void Taro.navigateBack(),
            (url) => void Taro.redirectTo({ url }),
          );
        }}
      >
        返回工作台
      </Button>

      <View className="staff-pickup-intro">
        <Text className="staff-pickup-eyebrow">{inviteSession.brand.name} · 老师任务</Text>
        <Text className="staff-pickup-title">接送核验</Text>
        <Text className="staff-pickup-copy">
          请在现场核对学生和接送人。核验结果将由机构服务记录。
        </Text>
      </View>

      <View className="staff-pickup-card">
        <Text className="staff-pickup-card-title">读取接送凭证</Text>
        <Text className="staff-pickup-message">
          {accountChanged ? "账号信息已变化，请重新确认老师账号。" : message}
        </Text>
        <View className="staff-pickup-scan-row">
          <Button
            className="staff-pickup-primary-button staff-pickup-scan-button"
            disabled={!ready || busy}
            onClick={() => void scanCredential()}
          >
            扫描接送二维码
          </Button>
          <Button
            className="staff-pickup-secondary-button staff-pickup-scan-button"
            disabled={!ready || busy}
            onClick={resetPreview}
          >
            手动输入
          </Button>
        </View>
        {!preview ? (
          <>
            <Text className="staff-pickup-field-label">接送凭证</Text>
            <Input
              className="staff-pickup-input"
              type="text"
              disabled={!ready}
              maxlength={43}
              value={credential}
              placeholder="扫描二维码后自动填入，也可手动输入"
              onInput={(event) => editCredential(event.detail.value)}
            />
            <Button
              className="staff-pickup-primary-button"
              disabled={!ready || busy || !credential.trim()}
              loading={busy}
              onClick={() => void previewCredential()}
            >
              查询接送信息
            </Button>
          </>
        ) : null}
      </View>

      {preview ? (
        <View className="staff-pickup-card staff-pickup-preview-card">
          <Text className="staff-pickup-card-title">请完成现场核对</Text>
          <View className="staff-pickup-preview-row">
            <Text className="staff-pickup-field-label">学生</Text>
            <Text className="staff-pickup-preview-value">{preview.studentLabel}</Text>
            <Text className="staff-pickup-muted">班级：{preview.classLabel}</Text>
          </View>
          <View className="staff-pickup-preview-row">
            <Text className="staff-pickup-field-label">授权接送人</Text>
            <Text className="staff-pickup-preview-value">{preview.recipientLabel}</Text>
            <Text className="staff-pickup-muted">
              {preview.recipientLabel.startsWith("临时代接")
                ? "请核实代接人的姓名和关系。如有不符，暂停交接并联系监护人。"
                : "请核实到场人是已授权的监护人本人。"}
            </Text>
          </View>
          <View className="staff-pickup-checks">
            {checkItems.map(({ key, label }) => {
              const checked = checks[key];
              const state = checked ? "已核对" : "待核对";
              return (
                <Button
                  key={key}
                  className={`staff-pickup-check-row${checked ? " is-checked" : ""}`}
                  ariaRole="checkbox"
                  ariaLabel={`${label}，${state}`}
                  ariaChecked={checked}
                  disabled={busy}
                  onClick={() => toggleCheck(key)}
                >
                  <Text>{label}</Text>
                  <Text className="staff-pickup-check-state">{state}</Text>
                </Button>
              );
            })}
          </View>
          <Button
            className="staff-pickup-primary-button"
            disabled={busy || !ready || !checks.student || !checks.recipient}
            loading={busy}
            onClick={() => void confirmPickup()}
          >
            确认离校
          </Button>
          <Button className="staff-pickup-secondary-button" disabled={busy} onClick={resetPreview}>
            取消并重新扫码
          </Button>
        </View>
      ) : null}

      {status === "LOGIN" ? (
        <Button
          className="staff-pickup-primary-button"
          onClick={() => {
            leave();
            void Taro.redirectTo({ url: "/pages/auth/login/index" });
          }}
        >
          重新登录
        </Button>
      ) : null}
      {status === "ERROR" || accountChanged ? (
        <Button className="staff-pickup-primary-button" onClick={() => void loadInitial()}>
          重新确认账号
        </Button>
      ) : null}
      <Text className="staff-pickup-footnote">接送凭证不会保存到本机。</Text>
      {ready && !preview && (
        <View className="staff-pickup-card">
          <Text className="staff-pickup-card-title">核验记录</Text>
          <Text className="staff-pickup-muted">当前校区 · 本人最近 20 条成功核验</Text>
          {history === undefined ? <Text className="staff-pickup-message">正在读取…</Text> :
            history === null ? (
              <Button className="mini-refresh-button" onClick={() => void refreshHistory(inviteSession.snapshot)}>重新读取核验记录</Button>
            ) : history.length === 0 ? <Text className="staff-pickup-message">暂无核验记录</Text> :
              history.map((row, i) => (
                <View className="staff-pickup-preview-row" key={i}>
                  <Text className="staff-pickup-preview-value">{row.student} · {row.group}</Text>
                  <Text className="staff-pickup-muted">{row.time} · {row.kind} · 已离校</Text>
                </View>
              ))}
        </View>
      )}
      {ready ? <PickupExceptionPanel blocked={busy} /> : null}
    </View>
  );
}
