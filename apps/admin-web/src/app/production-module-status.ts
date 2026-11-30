const localPrototypeTitles: Readonly<Record<string, string>> = {
  "/admin/supply-request-review": "物资申请审核",
  "/admin/pickup-review": "接送异常处理",
  "/admin/statistics": "运营统计",
  "/admin/staff-credentials": "老师资格证照",
  "/admin/staff-operations": "老师支持与招聘",
  "/admin/files": "文件与引用管理",
  "/admin/learning-safety": "学习安全汇总",
  "/admin/consent-review": "数据授权复核",
  "/admin/privacy-requests": "隐私申请审核",
  "/admin/activities": "活动管理",
  "/admin/audit-logs": "审计日志",
  "/admin/platform-operations": "平台运营",
  "/admin/publishing": "发布与下架",
};
export function productionModuleStatus(
  path: string,
): { title: string; status: "NOT_ENABLED" } | undefined {
  const title = Object.prototype.hasOwnProperty.call(localPrototypeTitles, path)
    ? localPrototypeTitles[path]
    : undefined;
  return title ? { title, status: "NOT_ENABLED" } : undefined;
}
