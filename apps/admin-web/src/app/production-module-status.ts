const localPrototypeTitles: Readonly<Record<string, string>> = {
  "/admin/staff-operations": "老师支持与招聘",
  "/admin/learning-safety": "学习安全汇总",
  "/admin/consent-review": "数据授权复核",
  "/admin/privacy-requests": "隐私申请审核",
  "/admin/platform-operations": "平台运营",
};
export function productionModuleStatus(
  path: string,
): { title: string; status: "NOT_ENABLED" } | undefined {
  const title = Object.prototype.hasOwnProperty.call(localPrototypeTitles, path)
    ? localPrototypeTitles[path]
    : undefined;
  return title ? { title, status: "NOT_ENABLED" } : undefined;
}
