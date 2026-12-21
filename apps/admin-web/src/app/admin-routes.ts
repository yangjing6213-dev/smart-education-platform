export const ADMIN_ROUTES = [
  { href: "/admin/workbench", label: "管理员工作台" },
  { href: "/admin/institution", label: "校区概览" },
  { href: "/admin/learning", label: "学习辅助" },
  { href: "/admin/usage-guide", label: "使用指导" },
  { href: "/admin/home-content", label: "首页展示" },
  { href: "/admin/parent-reviews", label: "家长评价审核" },
  { href: "/admin/public-teachers", label: "教师团队" },
  { href: "/admin/meals", label: "餐食" },
  { href: "/admin/fees", label: "费用管理" },
  { href: "/admin/student-transfers", label: "学生转班审核" },
  { href: "/admin/guides", label: "校区管理规范" },
  { href: "/admin/resources", label: "校区资源" },
  { href: "/admin/statistics", label: "运营统计" },
  { href: "/admin/learning-safety", label: "学习安全汇总" },
  { href: "/admin/classes", label: "班级清单" },
  { href: "/admin/growth-trail", label: "今日成长轨迹" },
  { href: "/admin/points", label: "积分管理" },
  { href: "/admin/teacher-attendance", label: "考勤管理" },
  { href: "/admin/campus-people", label: "校区名单" },
  { href: "/admin/staff-credentials", label: "资格证管理" },
  { href: "/admin/staff-operations", label: "老师工作管理" },
  { href: "/admin/staff-tasks", label: "任务分派与检查" },
  { href: "/admin/staff-daily-review", label: "老师工作日报" },
  { href: "/admin/monthly-feedback-review", label: "班级月度总结审核" },
  { href: "/admin/child-monthly-review", label: "孩子月报审核" },
  { href: "/admin/audit-logs", label: "审计日志" },
  { href: "/admin/privacy-requests", label: "隐私申请审核" },
  { href: "/admin/binding-review", label: "家长关系审核" },
  { href: "/admin/consent-review", label: "数据授权复核" },
  { href: "/admin/leave-review", label: "请假审核" },
  { href: "/admin/care-record-review", label: "成长日报审核" },
  { href: "/admin/notice-review", label: "通知审核" },
  { href: "/admin/supply-request-review", label: "物资申请审核" },
  { href: "/admin/pickup-review", label: "接送异常处理" },
  { href: "/admin/health-incident-review", label: "健康异常审核" },
  { href: "/admin/platform-operations", label: "平台运营" },
  { href: "/admin/accounts", label: "账号管理" },
  { href: "/admin/model-providers", label: "模型供应商" },
  { href: "/admin/licensing", label: "授权码管理" },
  { href: "/admin/account", label: "我的账号" },
] as const;

export const ADMIN_NAV_GROUPS = [
  {
    "id": "operations",
    "label": "日常运营",
    "hrefs": [
      "/admin/workbench",
      "/admin/institution",
      "/admin/learning",
      "/admin/accounts",
      "/admin/usage-guide",
      "/admin/staff-tasks",
      "/admin/classes",
      "/admin/growth-trail",
      "/admin/points",
      "/admin/teacher-attendance",
      "/admin/campus-people",
      "/admin/fees",
      "/admin/resources"
    ]
  },
  {
    "id": "approvals",
    "label": "审核管理",
    "hrefs": [
      "/admin/leave-review",
      "/admin/staff-daily-review",
      "/admin/care-record-review",
      "/admin/pickup-review",
      "/admin/health-incident-review",
      "/admin/notice-review",
      "/admin/binding-review",
      "/admin/supply-request-review",
      "/admin/parent-reviews",
      "/admin/student-transfers"
    ]
  },
  {
    "id": "monthly",
    "label": "月度与统计",
    "hrefs": [
      "/admin/monthly-feedback-review",
      "/admin/child-monthly-review",
      "/admin/statistics",
      "/admin/learning-safety"
    ]
  },
  {
    "id": "public-content",
    "label": "展示内容管理",
    "hrefs": [
      "/admin/home-content",
      "/admin/public-teachers",
      "/admin/meals"
    ]
  },
  {
    "id": "accounts-security",
    "label": "内部管理",
    "hrefs": [
      "/admin/licensing",
      "/admin/guides",
      "/admin/staff-credentials",
      "/admin/staff-operations",
      "/admin/consent-review",
      "/admin/privacy-requests",
      "/admin/audit-logs",
      "/admin/model-providers",
      "/admin/platform-operations",
      "/admin/account"
    ]
  }
] as const;
