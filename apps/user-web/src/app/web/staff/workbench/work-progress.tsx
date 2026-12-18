"use client";

import Link from "next/link";

import { useEffect, useMemo, useRef, useState } from "react";
import { parseSupplyProjection, supplyItemLabel, SUPPLY_STATUS_LABELS } from "../../../../../../../packages/contracts/src/supply-workflow";
import { useWebsiteIdentity } from "../../website-session-context";
import { TongxinIcon } from "../../tongxin-icon";
import { DirectionIcon } from "../../direction-icon";
import { beijingDate } from "../business-date";
import styles from "./staff-workbench.module.css";

const sources = [
  ["learning", "家长联系请求", "learning-review", "message"],
  ["supplies", "物资申请", "supply-requests", "bag"],
  ["daily", "工作日报", "daily-reports", "file"],
  ["monthly", "班级月度总结", "monthly-feedback", "calendar"],
  ["child-monthly", "孩子个人月报", "child-monthly-reports", "file"],
  ["leave", "请假审核", "leave-requests", "calendar"],
] as const;

type Source = (typeof sources)[number];
type Progress = { state: "ready" | "pending" | "failed"; detail: string; rank: number };
const pending: Progress = { state: "pending", detail: "正在读取…", rank: 4 };
const failed: Progress = { state: "failed", detail: "暂未读到进度", rank: 2 };

function summarize(service: Source[0], data: unknown): Progress {
  if (service === "learning") {
    if (!data || typeof data !== "object" || !("pending" in data) ||
        !Number.isSafeInteger(data.pending) || Number(data.pending) < 0) throw new Error();
    return {state:"ready", detail:data.pending ? data.pending + " 条待办结，去学习跟进" : "", rank:0};
  }
  if (service === "supplies") {
    const projection = parseSupplyProjection(data);
    if (!projection?.canCreate || projection.canReview) throw new Error();
    const priority = { READY: 0, RETURNED: 1, OUT_OF_STOCK: 1, DRAFT: 2, SUBMITTED: 3, CANCELLED: 4, CLAIMED: 4 };
    const items = projection.records
      .filter(row => row.status !== "CANCELLED" && row.status !== "CLAIMED")
      .sort((a, b) => priority[a.status] - priority[b.status]);
    const preview = items.slice(0, 3).map(row =>
      supplyItemLabel(row) + " × " + row.quantity + " · " + SUPPLY_STATUS_LABELS[row.status]);
    if (items.length > 3) preview.push("另有 " + (items.length - 3) + " 笔申请");
    return { state: "ready", detail: preview.join("\n"), rank: items[0] ? priority[items[0].status] : 5 };
  }
  if (service === "leave") {
    if (!Array.isArray(data) || data.some(row => typeof row?.status !== "string")) throw new Error();
    const count = data.filter(row => row.status === "SUBMITTED" && Array.isArray(row.actions) && row.actions.length).length;
    return { state: "ready", detail: count ? "待审核 " + count + " 条" : "", rank: 0 };
  }
  if (!data || typeof data !== "object" || !("records" in data) || !Array.isArray(data.records)) throw new Error();
  const records = data.records;
  if (records.some(row => typeof row?.status !== "string")) throw new Error();
  const statuses = { REVIEW_REQUIRED: "待复核", RETURNED: "已退回", DRAFT: "草稿", SUBMITTED: "待审核" };
  const groups = Object.entries(statuses).map(([key, label]) => {
    const count = records.filter(row => row.status === key).length;
    return count ? label + " " + count + " 份" : "";
  });
  return { state: "ready", detail: groups.filter(Boolean).join(" · "), rank: groups.findIndex(Boolean) };
}

function ProgressList({ available, revision }: { available: readonly Source[]; revision: number }) {
  const [rows, setRows] = useState<Partial<Record<Source[0], Progress>>>({});
  const requests = useRef(new Map<string, AbortController>());

  async function read([service, , endpoint]: Source) {
    const controller = new AbortController();
    requests.current.get(service)?.abort();
    requests.current.set(service, controller);
    const update = (next: Progress) => {
      if (requests.current.get(service) === controller)
        setRows(previous => ({ ...previous, [service]: next }));
    };
    update(pending);
    try {
      const contacts = service === "learning";
      const response = await fetch("/api-local/staff/" + endpoint + (contacts ? "?date=" + beijingDate() : ""), {
        ...(contacts ? { headers: { "x-workbench-summary": "counts" } } : {}),
        cache: "no-store", credentials: "same-origin",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      });
      if (!response.ok) throw new Error();
      const { data } = await response.json();
      update(summarize(service, data));
    } catch {
      update(failed);
    } finally {
      if (requests.current.get(service) === controller) requests.current.delete(service);
    }
  }

  useEffect(() => {
    const inFlight = requests.current;
    available.forEach(source => void read(source));
    return () => {
      inFlight.forEach(controller => controller.abort());
      inFlight.clear();
    };
  }, [available, revision]);

  const visible = available.map(source => ({ source, row: rows[source[0]] ?? pending }))
    .filter(({ row }) => row.detail)
    .sort((a, b) => a.row.rank - b.row.rank);
  if (!available.length) return null;
  if (!visible.length) return <p className={styles.caughtUp} role="status">暂时没有需要跟进的记录。</p>;
  return (
    <ul className={styles.progress} aria-label="待跟进事项" aria-live="polite">
      {visible.map(({ source, row }) => (
        <li key={source[0]} data-progress-state={row.state}>
          <Link prefetch={false} href={"/web/staff/" + source[0]}>
            <TongxinIcon name={source[3]} size={20} />
            <strong>{source[1]}</strong>
            <span>{row.detail}</span>
            <DirectionIcon />
          </Link>
          {row.state === "failed" && (
            <button type="button" aria-label={"重试读取" + source[1]} onClick={() => void read(source)}>重试</button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function WorkProgress({ revision = 0 }: { revision?: number }) {
  const identity = useWebsiteIdentity();
  const available = useMemo(() => sources.filter(([service]) =>
    identity?.services.some(item => item.href === "/web/staff/" + (service === "learning" ? "care" : service))
  ), [identity]);
  return <ProgressList key={identity?.menuKey} available={available} revision={revision} />;
}
