export const USAGE_GUIDE_ROLES = {
  parent: "家长",
  staff: "老师",
  admin: "机构管理员",
} as const;

export type UsageGuideRole = keyof typeof USAGE_GUIDE_ROLES;

export type UsageGuideSection = {
  readonly title: string;
  readonly steps: readonly string[];
  readonly result: string;
  readonly help?: string;
  readonly screenshot?: { readonly file: string; readonly alt: string };
};

export type RoleUsageGuides = Readonly<Record<UsageGuideRole, readonly UsageGuideSection[]>>;

export function renderUsageGuideMarkdown(surface: "网站" | "微信小程序", guides: RoleUsageGuides): string {
  const screenshots = surface === "网站" ? "website" : "mini-program";
  const lines = [
    "# 同芯学园" + surface + "操作指导", "",
    "使用机构提供的账号登录。在网站中，家长可从「我的账号」打开「使用指导」。其他角色和小程序用户可从工作台进入。各项操作取决于当前账号和校区权限。截图使用模拟资料。", "",
  ];
  for (const role of Object.keys(USAGE_GUIDE_ROLES) as UsageGuideRole[]) {
    lines.push("## " + USAGE_GUIDE_ROLES[role], "");
    for (const section of guides[role]) {
      lines.push("### " + section.title, "");
      section.steps.forEach((step, index) => lines.push((index + 1) + ". " + step));
      lines.push("", "**完成后** " + section.result, "");
      if (section.help) lines.push("**遇到问题** " + section.help, "");
      if (section.screenshot) {
        const { file, alt } = section.screenshot;
        lines.push("![" + alt + "](./screenshots/" + screenshots + "/" + file + ")", "");
      }
    }
  }
  return lines.join("\n");
}
