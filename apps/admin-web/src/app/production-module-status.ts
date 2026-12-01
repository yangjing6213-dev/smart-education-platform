const localPrototypeTitles: Readonly<Record<string, string>> = {};
export function productionModuleStatus(
  path: string,
): { title: string; status: "NOT_ENABLED" } | undefined {
  const title = Object.prototype.hasOwnProperty.call(localPrototypeTitles, path)
    ? localPrototypeTitles[path]
    : undefined;
  return title ? { title, status: "NOT_ENABLED" } : undefined;
}
