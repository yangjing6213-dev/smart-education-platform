export type NavigateBack = () => void;
export type RedirectTo = (url: string) => void;

export function navigateBackOrRedirect(
  stackLength: number,
  fallbackUrl: string,
  navigateBack: NavigateBack,
  redirectTo: RedirectTo,
): void {
  if (stackLength > 1) {
    navigateBack();
    return;
  }
  redirectTo(fallbackUrl);
}

export function accountHomeForRoles(roles: readonly string[]): string {
  if (roles.includes("ADMIN")) return "/pages/admin/community/index";
  if (roles.includes("STAFF")) return "/pages/staff/workbench/index";
  if (roles.includes("PARENT")) return "/pages/parent/home/index";
  return "/pages/visitor/home/index";
}
