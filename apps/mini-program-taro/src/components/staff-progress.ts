import { loadSupplies } from "../supplies/supply-workflow.ts";
import { SUPPLY_CATALOG_LABELS, SUPPLY_STATUS_LABELS } from "../../../../packages/contracts/src/supply-workflow.ts";
import { validStaffTaskInstructions } from "../../../../packages/contracts/src/staff-tasks.ts";
import { loadStaffDailyReports } from "../staff-daily/staff-daily.ts";
import { loadStaffMonthlyReports } from "../monthly-feedback/staff-monthly.ts";
import { loadStaffChildMonthlyReports } from "../monthly-feedback/child-monthly.ts";
import { loadStaffLearningReview } from "../learning/staff-learning-review.ts";
import { loadStaffLeaveRequests } from "../leave/leave-requests.ts";

export type StaffProgress = { title: string; detail: string; url?: string; retry?: string };
type Get = (path: string) => Promise<unknown>;
const tasks = {
  ASSIGNED: "待领取", CLAIMED: "待开始", IN_PROGRESS: "执行中", RETURNED: "待处理",
  COMPLETED: "", CHECKED: "", CANCELLED: "",
};
const reportLabels = {
  DRAFT: "草稿", SUBMITTED: "待审核", RETURNED: "已退回", REVIEW_REQUIRED: "待复核",
};

function assignedTasks(data: unknown): StaffProgress[] {
  if (!data || typeof data !== "object" || !("tasks" in data) || !Array.isArray(data.tasks)) throw new Error();
  const items: StaffProgress[] = [];
  for (const task of data.tasks) {
    if (!task || typeof task.title !== "string" || typeof task.targetLabel !== "string" ||
        typeof task.dueDate !== "string" || !Object.prototype.hasOwnProperty.call(tasks, task.status) ||
        (task.instructions !== undefined && !validStaffTaskInstructions(task.instructions))) throw new Error();
    const status = tasks[task.status as keyof typeof tasks];
    if (!status) continue;
    items.push({
      title: task.title + " · " + status,
      detail: [task.targetLabel, "截止 " + task.dueDate, task.overdue ? "已逾期" : "", task.instructions].filter(Boolean).join(" · "),
    });
  }
  return items;
}

function reportSummary(rows: readonly { status: string }[]) {
  return Object.entries(reportLabels).map(([key, label]) => {
    const count = rows.filter(row => row.status === key).length;
    return count ? label + " " + count + " 份" : "";
  }).filter(Boolean).join(" · ");
}

export async function loadStaffProgress(
  get: Get, services: readonly string[],
  onSection?: (service: string, rows: StaffProgress[]) => void,
): Promise<StaffProgress[]> {
  const pending: Promise<StaffProgress[]>[] = [];
  function add(service: string, title: string, read: () => Promise<StaffProgress[]>) {
    if (services.includes("/web/staff/" + service)) {
      pending.push(read()
        .catch(() => [{ title, detail: "进度暂时无法读取。", retry: service }])
        .then(rows => {
          onSection?.(service, rows);
          return rows;
        }));
    }
  }
  add("workbench", "分派任务", async () => assignedTasks(await get("/staff/tasks")));
  add("supplies", "物资申请", async () => {
    const { records } = await loadSupplies(get);
    const active = records.filter(row => ["DRAFT", "SUBMITTED", "RETURNED", "READY"].includes(row.status));
    if (!active.length) return [];
    const detail = active.slice(0, 3).map(row =>
      (row.catalog === "CUSTOM" ? row.customName : SUPPLY_CATALOG_LABELS[row.catalog]) + " × " + row.quantity +
      " · " + SUPPLY_STATUS_LABELS[row.status]).join("\n");
    return [{ title: "物资申请 · " + active.length + " 笔", detail, url: "/pages/staff/supplies/index" }];
  });
  const reports = [
    ["daily", "工作日报", "daily-report", loadStaffDailyReports],
    ["monthly", "班级月度总结", "monthly", loadStaffMonthlyReports],
    ["child-monthly", "孩子个人月报", "child-monthly", loadStaffChildMonthlyReports],
  ] as const;
  for (const [service, title, page, load] of reports) {
    add(service, title, async () => {
      const detail = reportSummary((await load(get)).records);
      return detail ? [{ title, detail, url: "/pages/staff/" + page + "/index" }] : [];
    });
  }
  add("care", "学习跟进", async () => {
    const date = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    const { students } = await loadStaffLearningReview(get, date);
    const contacts = students.reduce((sum, row) =>
      sum + (row.contactRequestedAt ? (row.contactQueue?.pending ?? 1) : 0), 0);
    const reviews = students.filter(row => row.canPublish).length;
    const detail = [
      contacts ? "待联系 " + contacts + " 条" : "",
      reviews ? "待复核 " + reviews + " 份" : "",
    ].filter(Boolean).join(" · ");
    return detail ? [{ title: "学习跟进", detail, url: "/pages/staff/learning/index" }] : [];
  });
  add("leave", "请假审核", async () => {
    const count = (await loadStaffLeaveRequests(get)).filter(row => row.status === "SUBMITTED" && row.actions.length).length;
    return count ? [{ title: "请假审核", detail: "待审核 " + count + " 条", url: "/pages/staff/leave/index" }] : [];
  });
  return ([] as StaffProgress[]).concat(...await Promise.all(pending));
}
