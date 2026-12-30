export type StaffEntry = readonly [url: string, title: string];

// Only local route order is stored. The key separates the same device's accounts and organizations.
export function menuKey(actor: string, organization: string) {
  const scope = organization + "/" + actor;
  let hash = 2166136261;
  for (let i = 0; i < scope.length; i++) hash = Math.imul(hash ^ scope.charCodeAt(i), 16777619);
  return "tongxin.staff.menu.v1." + (hash >>> 0).toString(36);
}

export function orderMenu(entries: readonly StaffEntry[], saved: unknown): StaffEntry[] {
  const remaining = new Map(entries.map(entry => [entry[0], entry]));
  const result: StaffEntry[] = [];
  if (Array.isArray(saved)) {
    for (const prior of saved) {
      const path = prior === "/pages/staff/learning/index" ? "/pages/account/index" : prior;
      const entry = remaining.get(path);
      if (entry) {
        result.push(entry);
        remaining.delete(path);
      }
    }
  }
  return result.concat([...remaining.values()]);
}

export function moveMenu(entries: readonly StaffEntry[], from: string, to: string) {
  const order = entries.map(entry => entry[0]);
  const a = order.indexOf(from);
  const b = order.indexOf(to);
  if (a !== -1 && b !== -1) {
    order.splice(a, 1);
    order.splice(b, 0, from);
  }
  return order;
}

export function staffEntries(services: string[], canAuthorNotice: boolean, canReportHealth: boolean, attendanceEnabled: boolean) {
  const entries: StaffEntry[] = [];
  const shortcuts: [string, string, string][] = [
    ["/web/staff/attendance","/pages/staff/attendance/index","考勤管理"],
    ["/web/staff/supplies","/pages/staff/supplies/index","物资申请"],
    ["/web/staff/students","/pages/staff/students/index","班级名单"],
    ["/web/staff/arrivals","/pages/staff/arrivals/index","登记到校"],
    ["/web/staff/daily","/pages/staff/daily-report/index","工作日报"],
    ["/web/staff/growth-trail","/trail/index","今日成长轨迹"],
    ["/web/staff/homework","/trail/homework","发布作业"],
    ["/web/staff/care","/pages/staff/care-record/index","发布成长记录"],
    ["/web/staff/monthly","/pages/staff/monthly/index","班级月度总结"],
    ["/web/staff/child-monthly","/pages/staff/child-monthly/index","孩子个人月报"],
    ["/web/staff/pickup","/pages/staff/pickup/index","接送核验"],
    ["/web/staff/resources","/library/index?collection=resources","校区资源"],
    ["/web/staff/guides","/library/index?collection=guides","教师培训指南"],
    ["/web/staff/leave","/pages/staff/leave/index","请假审核"],
  ];
  for (const [service, url, label] of shortcuts) {
    if (!services.includes(service)) continue;
    if (service === "/web/staff/attendance" && !attendanceEnabled) continue;
    entries.push([url, label]);
  }
  if (canAuthorNotice) entries.push(["/pages/staff/notices/index", "通知起草"]);
  if (canReportHealth) entries.push(["/pages/staff/health-report/index", "健康事项上报"]);
  entries.push(["/pages/account/index", "我的账号"]);
  entries.push(["/pages/usage-guide/index", "使用指导"]);
  // Preserve long-press preferences while grouping on-site and daily actions on first use.
  const priority = ["/arrivals/", "/pickup/", "/trail/homework", "/leave/"];
  const rank = ([url]: StaffEntry) => priority.findIndex(path => url.includes(path)) < 0 ? priority.length : priority.findIndex(path => url.includes(path));
  entries.sort((a,b) => rank(a) - rank(b));
  return entries;
}

export function familyMenuKey(actor: string, organization: string) {
  return "tongxin.parent.menu.v1." + menuKey(actor, organization).split(".").pop();
}
export function familyOrder(entries: ReadonlyArray<readonly [title:string, url:string]>, saved: unknown) {
  return orderMenu(entries.map(([title, url]) => [url, title] as const), saved);
}
