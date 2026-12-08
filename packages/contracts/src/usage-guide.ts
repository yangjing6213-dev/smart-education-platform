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
    "使用机构邀请的账号登录后，在工作台打开「使用指导」。本手册按家长、老师和机构管理员分别说明。页面入口和数据由当前账号、校区权限及已启用功能决定。截图使用模拟资料。", "",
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
