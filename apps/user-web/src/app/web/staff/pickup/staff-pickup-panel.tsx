"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import styles from "./staff-pickup.module.css";
import { PickupExceptionReport } from "./pickup-exception-report";

type Preview = {
  readonly credential: string;
  readonly expiresAt: number;
  readonly studentLabel: string;
  readonly classLabel: string;
  readonly recipientLabel: string;
};
type Checks = { student: boolean; recipient: boolean; authorization: boolean };
type State = "IDLE" | "PREVIEWING" | "READY" | "CONFIRMING" | "DONE" | "ERROR";
const TOKEN = /^[A-Za-z0-9_-]{43}$/u;
const noChecks: Checks = { student: false, recipient: false, authorization: false };

const pickupConflicts: Record<string, string> = {
  PICKUP_CREDENTIAL_USED: "这张接送凭证已使用，请核对离校记录。",
  PICKUP_CREDENTIAL_EXPIRED: "这张凭证已过期，请家长重新生成接送码。",
  PICKUP_CREDENTIAL_REPLACED: "这张凭证已更新或撤销，请家长出示当前接送码。",
  PICKUP_NOT_ARRIVED: "还没有今天的到校记录，请先核对到校登记。",
  PICKUP_ALREADY_DEPARTED: "今天已确认离校，请核对离校记录。",
  PICKUP_ATTENDANCE_PENDING: "到校记录正在纠错，请待处理完成后再核验。",
  PICKUP_ARRIVAL_TIME: "登记的到校时间还未到，请核对到校记录。",
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function request(path: string, credential: string, checks?: Checks): Promise<unknown> {
  const response = await fetch(`/api-local/staff/pickup/credentials/${path}`, {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    headers: {
      "content-type": "application/json",
      ...(path === "preview" ? { "x-pickup-contract": "2" } : {}),
    },
    body: JSON.stringify({ credential, ...(checks ? { checks } : {}) }),
    signal: AbortSignal.timeout(8000),
  });
  const payload: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const code = record(payload) && record(payload.error) ? payload.error.code : undefined;
    if (response.status === 401 || response.status === 403)
      throw new Error("当前账号没有接送核验权限，请重新登录或联系机构管理员。");
    if (response.status === 409 && typeof code === "string" && Object.hasOwn(pickupConflicts, code))
      throw new Error(pickupConflicts[code]);
    if (response.status === 409 || code === "STATE_CONFLICT")
      throw new Error("核验未完成。请确认凭证未过期、未使用且现场信息一致，再让接送人出示有效凭证。");
    throw new Error("接送核验暂时不可用，请稍后重试。");
  }
  if (!record(payload) || !record(payload.data))
    throw new Error("接送核验暂时不可用，请稍后重试。");
  return payload.data;
}

function parsePreview(value: unknown, credential: string): Preview | null {
  if (
    !record(value) ||
    typeof value.expiresAt !== "string" ||
    !Number.isFinite(Date.parse(value.expiresAt)) ||
    typeof value.studentLabel !== "string" ||
    typeof value.classLabel !== "string" ||
    typeof value.recipientLabel !== "string" ||
    !value.studentLabel.trim() ||
    !value.classLabel.trim() ||
    !value.recipientLabel.trim()
  )
    return null;
  return {
    credential,
    expiresAt: Date.parse(value.expiresAt),
    studentLabel: value.studentLabel,
    classLabel: value.classLabel,
    recipientLabel: value.recipientLabel,
  };
}

export function StaffPickupPanel() {
  const [state, setState] = useState<State>("IDLE");
  const [credential, setCredential] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [checks, setChecks] = useState<Checks>(noChecks);
  const [message, setMessage] = useState("请输入接送人当前展示的一次性接送凭证。");
  const requestActive = useRef(false);
  const busy = state === "PREVIEWING" || state === "CONFIRMING";
  const allChecked = checks.student && checks.recipient && checks.authorization;

  function reset(next: State, message: string, value = "") {
    setCredential(value);
    setPreview(null);
    setChecks(noChecks);
    setState(next);
    setMessage(message);
  }

  function updateCredential(value: string) {
    if (requestActive.current) return;
    reset("IDLE", "请核对接送人当前展示的凭证。", value.replace(/\s/gu, ""));
  }

  useEffect(() => {
    if (state !== "READY" || !preview) return;
    const expire = () => {
      if (!requestActive.current && preview.expiresAt <= Date.now())
        reset("ERROR", "凭证已过期，请让家长重新生成后核对。");
    };
    const timer = window.setTimeout(expire, Math.max(0, preview.expiresAt - Date.now()) + 1);
    document.addEventListener("visibilitychange", expire);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", expire);
    };
  }, [preview, state]);

  async function previewCredential(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestActive.current) return;
    if (!TOKEN.test(credential)) {
      reset("ERROR", "凭证格式无效。请让家长重新打开接送码后再试。");
      return;
    }
    requestActive.current = true;
    reset("PREVIEWING", "正在核对凭证…", credential);
    try {
      const value = parsePreview(await request("preview", credential), credential);
      if (!value || value.expiresAt <= Date.now()) {
        reset("ERROR", "核验未完成，凭证已过期或资料不全，请重新出示。");
        return;
      }
      setPreview(value);
      setState("READY");
      setMessage("请当面逐项核对以下信息，全部确认后才能记录离校。");
    } catch (error) {
      reset("ERROR", error instanceof Error && error.name === "Error" ? error.message : "核验连接中断，请确认网络后重试。");
    } finally {
      requestActive.current = false;
    }
  }

  async function confirmCredential() {
    if (requestActive.current || state !== "READY" || !preview || !allChecked) return;
    if (preview.credential !== credential || preview.expiresAt <= Date.now()) {
      reset("ERROR", "凭证已更换或过期，请重新核对。");
      return;
    }
    requestActive.current = true;
    setState("CONFIRMING");
    setMessage("正在提交核验结果…");
    try {
      const result = await request("confirm", preview.credential, checks);
      if (!record(result) || result.status !== "COMPLETED" || typeof result.id !== "string" || !result.id.trim())
        throw new Error();
      reset("DONE", "核验完成，服务端已记录学生离校。一次性凭证已清除。");
    } catch {
      reset("ERROR", "离校结果待核实。请先刷新到校名单核对状态，勿重复提交。");
    } finally {
      requestActive.current = false;
    }
  }

  function updateCheck(key: keyof Checks, checked: boolean) {
    setChecks((current) => ({ ...current, [key]: checked }));
  }

  return (
    <section
      aria-labelledby="staff-pickup-title"
      aria-busy={busy}
      className={styles.panel}
      data-staff-pickup-state={state}
    >
      <div className={styles.heading}>
        <div>
          <h2 id="staff-pickup-title">核对后确认离校</h2>
          <p>请输入家长本人或临时代接人出示的手输码。核验成功后此码失效。</p>
        </div>
      </div>

      {state !== "DONE" ? (
        <form className={styles.form} onSubmit={previewCredential}>
          <label className={styles.field} htmlFor="staff-pickup-credential">
            接送人展示的手输码
            <input
              autoComplete="off"
              data-staff-pickup-credential
              id="staff-pickup-credential"
              inputMode="text"
              disabled={busy}
              maxLength={128}
              onChange={(event) => updateCredential(event.currentTarget.value)}
              spellCheck={false}
              type="password"
              value={credential}
            />
          </label>
          <p className={styles.note}>
            凭证只发送到本站安全接口，不会写入网址、浏览器存储或页面日志。
          </p>
          <button
            className={styles.primaryButton}
            data-staff-pickup-preview
            disabled={busy || credential.length !== 43}
            type="submit"
          >
            {state === "PREVIEWING" ? "正在核对…" : "核对凭证"}
          </button>
        </form>
      ) : null}

      {preview && state !== "ERROR" ? (
        <div className={styles.preview} data-staff-pickup-preview-state={state}>
          <h3>请当面核对</h3>
          <p className={styles.note}>凭证有效至北京时间 {new Date(preview.expiresAt).toLocaleTimeString("zh-CN", { timeZone: "Asia/Shanghai", hourCycle: "h23" })}</p>
          <dl className={styles.details}>
            <div>
              <dt>学生</dt>
              <dd>{preview.studentLabel}</dd>
            </div>
            <div>
              <dt>班级</dt>
              <dd>{preview.classLabel}</dd>
            </div>
            <div>
              <dt>授权接送人</dt>
              <dd>{preview.recipientLabel}</dd>
            </div>
          </dl>
          {preview.recipientLabel.startsWith("临时代接") && (
            <p className={styles.note} data-staff-pickup-delegate>
              请当面核对代接人姓名和与孩子的关系。如有不符，暂停交接并联系家长核实。
            </p>
          )}
          {state === "READY" ? (
            <fieldset className={styles.checks}>
              <legend>逐项确认后才能完成核验</legend>
              <label>
                <input
                  checked={checks.student}
                  data-pickup-check="student"
                  onChange={(event) => updateCheck("student", event.currentTarget.checked)}
                  type="checkbox"
                />
                学生本人及照片/身份信息相符
              </label>
              <label>
                <input
                  checked={checks.recipient}
                  data-pickup-check="recipient"
                  onChange={(event) => updateCheck("recipient", event.currentTarget.checked)}
                  type="checkbox"
                />
                接送人信息与现场人员相符
              </label>
              <label>
                <input
                  checked={checks.authorization}
                  data-pickup-check="authorization"
                  onChange={(event) => updateCheck("authorization", event.currentTarget.checked)}
                  type="checkbox"
                />
                授权状态有效，且学生已登记到校
              </label>
            </fieldset>
          ) : null}
          {state === "READY" ? (
            <button
              className={styles.primaryButton}
              data-staff-pickup-confirm
              disabled={!allChecked || busy}
              onClick={() => void confirmCredential()}
              type="button"
            >
              {busy ? "正在提交…" : "确认并记录离校"}
            </button>
          ) : null}
        </div>
      ) : null}

      <p
        className={
          state === "ERROR" ? styles.error : state === "DONE" ? styles.success : styles.message
        }
        data-staff-pickup-message
        role={state === "ERROR" ? "alert" : "status"}
        aria-live="polite"
      >
        {message}
      </p>

      {state === "DONE" ? (
        <div className={styles.successCard} data-staff-pickup-receipt>
          <h3>离校记录已完成</h3>
          <button
            className={styles.secondaryButton}
            onClick={() => {
              setState("IDLE");
              setPreview(null);
              setMessage("请输入接送人当前展示的一次性接送凭证。");
            }}
            type="button"
          >
            开始下一次核验
          </button>
        </div>
      ) : null}
      <PickupExceptionReport />
    </section>
  );
}
