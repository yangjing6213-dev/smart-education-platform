export const ADMIN_ROUTES = [
  { href: "/admin/institution", label: "机构概览" },
  { href: "/admin/usage-guide", label: "使用指导" },
  { href: "/admin/home-content", label: "首页内容" },
  { href: "/admin/parent-reviews", label: "家长评价审核" },
  { href: "/admin/public-teachers", label: "教师团队" },
  { href: "/admin/meals", label: "餐食" },
  { href: "/admin/fees", label: "费用管理" },
  { href: "/admin/student-transfers", label: "学生转班审核" },
  { href: "/admin/activities", label: "活动" },
  { href: "/admin/guides", label: "内部指南" },
  { href: "/admin/resources", label: "资源" },
  { href: "/admin/statistics", label: "运营统计" },
  { href: "/admin/learning-safety", label: "学习安全汇总" },
  { href: "/admin/classes", label: "班级清单" },
  { href: "/admin/teacher-attendance", label: "考勤管理" },
  { href: "/admin/campus-people", label: "校区人员名单" },
  { href: "/admin/staff", label: "老师账号" },
  { href: "/admin/staff-credentials", label: "老师资格证照" },
  { href: "/admin/staff-operations", label: "老师支持与招聘" },
  { href: "/admin/staff-tasks", label: "任务分派与检查" },
  { href: "/admin/staff-daily-review", label: "老师工作日报" },
  { href: "/admin/monthly-feedback-review", label: "班级月度总结审核" },
  { href: "/admin/child-monthly-review", label: "孩子月报审核" },
  { href: "/admin/files", label: "文件" },
  { href: "/admin/publishing", label: "发布与下架" },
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
  { href: "/admin/account", label: "我的账号" },
] as const;

export const ADMIN_NAV_GROUPS = [
  {
    "id": "operations",
    "label": "日常运营",
    "hrefs": [
      "/admin/institution",
      "/admin/usage-guide",
      "/admin/staff-tasks",
      "/admin/classes",
      "/admin/teacher-attendance",
      "/admin/campus-people",
      "/admin/fees",
      "/admin/resources",
      "/admin/files"
    ]
  },
  {
    "id": "approvals",
    "label": "审批与审核",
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
    "label": "网站内容",
    "hrefs": [
      "/admin/activities",
      "/admin/public-teachers",
      "/admin/meals",
      "/admin/home-content",
      "/admin/guides",
      "/admin/publishing"
    ]
  },
  {
    "id": "accounts-security",
    "label": "人员与安全",
    "hrefs": [
      "/admin/staff",
      "/admin/accounts",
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
