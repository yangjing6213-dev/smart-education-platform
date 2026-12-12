"use client";

import { useEffect, useState } from "react";
import { parseSupplyProjection, supplyItemLabel, SUPPLY_STATUS_LABELS } from "../../../../../../../packages/contracts/src/supply-workflow";
import { useWebsiteIdentity } from "../../website-session-context";
import styles from "./staff-workbench.module.css";

const sources = [
  ["supplies", "物资申请", "supply-requests"],
  ["daily", "工作日报", "daily-reports"],
  ["monthly", "班级月度总结", "monthly-feedback"],
  ["child-monthly", "孩子个人月报", "child-monthly-reports"],
  ["leave", "请假审核", "leave-requests"],
] as const;

const statuses = { DRAFT: "草稿", SUBMITTED: "待审核", RETURNED: "已退回", REVIEW_REQUIRED: "待复核" };

function summarize(service: string, data: unknown) {
  if (service === "supplies") {
    const projection = parseSupplyProjection(data);
    if (!projection?.canCreate || projection.canReview) throw new Error();
    const items = projection.records.filter(row => row.status !== "CANCELLED" && row.status !== "CLAIMED");
    const preview = items.slice(0, 3).map(row =>
      supplyItemLabel(row) + " × " + row.quantity + " · " + SUPPLY_STATUS_LABELS[row.status]);
    if (items.length > 3) preview.push("另有 " + (items.length - 3) + " 笔申请");
    return preview.join("\n");
  }
  if (service === "leave") {
    if (!Array.isArray(data)) throw new Error();
    const count = data.filter(row => row.status === "SUBMITTED" && Array.isArray(row.actions) && row.actions.length).length;
    return count ? "待审核 " + count + " 条" : "";
  }
  if (!data || typeof data !== "object" || !("records" in data) || !Array.isArray(data.records)) throw new Error();
  const records = data.records;
  return Object.entries(statuses).map(([key, label]) => {
    const count = records.filter(row => row.status === key).length;
    return count ? label + " " + count + " 份" : "";
  }).filter(Boolean).join(" · ");
}

export function WorkProgress() {
  const identity = useWebsiteIdentity();
  const [rows, setRows] = useState<{ title: string; href: string; detail: string }[]>([]);
  useEffect(() => {
    // The organization scope cancels reads when the user switches institutions.
    let active = true;
    const pending = sources.flatMap(([service, title, endpoint]) => {
      const href = "/web/staff/" + service;
      if (!identity?.services.some(item => item.href === href)) return [];
      return [fetch("/api-local/staff/" + endpoint, {
        cache: "no-store", credentials: "same-origin",
      }).then(async response => {
        if (!response.ok) throw new Error();
        const { data } = await response.json();
        return { title, href, detail: summarize(service, data) };
      }).catch(() => ({ title, href, detail: "进度暂时无法读取，请刷新重试。" }))];
    });
    void Promise.all(pending).then(items => {
      if (active) setRows(items.filter(row => row.detail));
    });
    return () => { active = false; };
  }, [identity]);
  if (!rows.length) return null;
  return (
    <ul className={styles.progress} aria-label="待跟进事项">
      {rows.map(row => (
        <li key={row.href}><a href={row.href}>{row.title}</a><span>{row.detail}</span></li>
      ))}
    </ul>
  );
}
