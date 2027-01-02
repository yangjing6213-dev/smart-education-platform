### HW39 · 课后作业提交和人工批阅 · 2027-01-02

负责人本次要求按已确认方案开发，核查「同芯相伴」作业相关长期订阅可用性，使用模拟班级在网站和 iPhone 自动调试复测，不扫码。以 1.0.38 的 7e72b39c9 为基线。仅本地，不改生产、账号、依赖、线上配置，不推送、上传或发布。模板和身份映射未核实前不调用微信发送服务。

1. 先用契约和隔离 PostgreSQL 测试证明权限与状态边界，再实现作业按生收取、加密文件、版本、草稿、批注和站内信。旧作业继续只读，接收关系与当前权限取交集。
2. 网站与小程序在各自隔离工作树开发并按下列路径合并。模拟数据测试多孩、同班隔离、补交、订正、撤回、更换批阅人及两端绘制、视频、接续和直达。
3. 串行执行相关单测、集成、构建、浏览器和微信开发者工具模拟器与 iPhone 自动调试，对发现的问题修复复测。在本任务 artifacts/hw39 下使用隔离构建及测试材料。Windows 下 Next 跨卷解析依赖失败，网站构建和 PG16 使用本仓库原同盘工作区 artifacts/hw39-qa-0102 和临时 PG 目录，核验后清理。回退为保留 1.0.38 工作树，不迁移线上数据。

CREATE
- `packages/contracts/src/homework-review.ts`
- `packages/contracts/src/homework-marks.ts`
- `apps/api/prisma/migrations/202701020001_homework_review/migration.sql`
- `apps/api/src/modules/growth-trail/homework-review.ts`
- `apps/api/src/modules/growth-trail/homework-access.ts`
- `apps/api/src/modules/growth-trail/homework-media.ts`
- `apps/api/test/homework-review.integration.test.ts`
- `apps/user-web/src/app/web/growth-trail/homework-review.tsx`
- `apps/user-web/src/app/web/growth-trail/homework-image.tsx`
- `apps/user-web/src/app/web/growth-trail/homework.module.css`
- `apps/mini-program-taro/src/trail/review.tsx`
- `apps/mini-program-taro/src/trail/review-image.tsx`
- `apps/mini-program-taro/src/trail/submit.tsx`
- `apps/mini-program-taro/src/trail/review.css`
- `apps/mini-program-taro/src/trail/review-files.ts`
- `apps/mini-program-taro/test/homework-review.test.mjs`
- `tests/e2e/homework-review.spec.mjs`

MODIFY
- `PLANS.md`
- `docs/exec-plans/active/project-completion.md`
- `packages/contracts/src/growth-trail.ts`
- `packages/contracts/src/growth-trail-client.ts`
- `packages/contracts/test/growth-trail.test.ts`
- `apps/api/src/modules/growth-trail/prisma-growth-trail.service.ts`
- `apps/api/src/modules/growth-trail/media.ts`
- `apps/api/src/modules/growth-trail/operation-inbox.ts`
- `apps/api/src/nest/growth-trail.module.ts`
- `apps/api/package.json`
- `docs/operations/growth-trail-privileges.sql`
- `scripts/growth-trail-gateway.mjs`
- `scripts/growth-trail-gateway.test.mjs`
- `apps/user-web/src/app/api-local/growth-trail-proxy.ts`
- `apps/user-web/src/app/web/growth-trail/trail-panel.tsx`
- `apps/user-web/src/app/web/growth-trail/trail-editor.tsx`
- `apps/user-web/src/app/web/operation-messages.tsx`
- `apps/mini-program-taro/src/trail/board-page.tsx`
- `apps/mini-program-taro/src/trail/editor.tsx`
- `apps/mini-program-taro/src/trail/reader.tsx`
- `apps/mini-program-taro/src/trail/files.ts`
- `apps/mini-program-taro/src/components/operation-inbox.tsx`
- `apps/mini-program-taro/src/pages/staff/workbench/index.tsx`
- `docs/operations/trial-mini-api.nginx.conf`
- `apps/mini-program-taro/src/trail/publication.ts`
- `tests/e2e/growth-trail.spec.mjs`
- `apps/mini-program-taro/test/dec24-workflows.test.mjs`
- `apps/mini-program-taro/test/staff-workbench-pages.test.mjs`
- `scripts/local-release-preflight.test.mjs`

### TX37 学园实景照片与绿色边框 · 2026-12-31 网站发布

TX37-PHOTO-RELEASE。负责人已查看本机预览，确认推送本轮源码并部署用户网站，取代下方预览阶段的暂缓决定。小程序 1.0.38 只在本地检查，不上传、不提审、不发布。

沿用下方 TX37-PHOTO-PREVIEW 的 12 个 MODIFY 路径，产品与测试文件保持预览版原样。无新增仓库文件。仅在本机 artifacts/tx37-gallery/photo-release/ 创建发布检查、构建和回执。
1. 核对预览文件、目标分支、提交和候选产物，检查 A1.470 十五项及同包微信开发者工具结果。
2. 全部通过后快进推送原分支，仅部署用户网站。保留前一版，管理站、接口、网关和数据不变。
3. 复核首页、学园介绍的两张照片、四边 5px 绿色边框和轮播。检查失败时停止相应操作，必要时回退用户网站。

### TX37 学园实景照片与绿色边框 · 2026-12-31 本机预览

TX37-PHOTO-PREVIEW。负责人要求先看网站和小程序效果再决定是否上线。基于 7dfc9ef401fbc718f9da110ac7d3845b18442dec，仅在本机使用已打码的两张照片，保留实景和海报，调整明暗、色彩与清晰度，网站绿边 5px、小程序 10rpx。首页及学园介绍共用资源。本轮不推送、不部署，不上传小程序或提审。

- MODIFY
  - `PLANS.md`
  - `apps/mini-program-taro/src/components/campus-scenes.css`
  - `apps/mini-program-taro/src/components/campus-scenes.tsx`
  - `apps/mini-program-taro/test/home-header-navigation.test.mjs`
  - `apps/mini-program-taro/test/visitor-home-images.test.mjs`
  - `apps/user-web/public/assets/tongxin/campus-hall.jpg`
  - `apps/user-web/public/assets/tongxin/campus-reception.jpg`
  - `apps/user-web/src/app/web/visitor/route-view.tsx`
  - `apps/user-web/src/styles/user-web.css`
  - `docs/exec-plans/active/project-completion.md`
  - `tests/e2e/user-web-next-public-institution.spec.mjs`
  - `tests/e2e/user-web-next-visitor-public.spec.mjs`
- CREATE 仅在隔离预览目录 photo-20261231 下生成验证记录、构建副本和预览文件，不新增跟踪文件。
- 先复现旧边框与缓存版本，再核对照片来源、尺寸、体积和隐私遮挡，运行对应单测、构建与本机页面检查。
- 改动限本工作树，可直接保留现有线上版本。范围清单 SHA-256 `53c86bd40648033f2a706503049cf93c817db9aff49ebd4e58984ad47cb63d12`。

### TX37 发布后复核 · 2026-12-30

任务 TX37-POSTCHECK。按负责人要求复核线上网站与 1.0.37 的十项优化、北京时间和两处实景轮播。基线 9f92ca5137f019eca559d7e1e81d29ffc886f115。现场公开页只读，业务检查使用隔离模拟数据，小程序用 iPhone 自动真机调试，不扫码。

1. 核对正式包文件、公开网站、两角色工作台及跨时区结果，记录真实设备与模拟器的区别。
2. 在本地复现网站早期图片加载失败后仍可切回空白的问题，先补浏览器回归场景，再修复实景轮播。
3. 复测两页单张失败、全部失败、恢复及正常轮播，执行相关网站检查并核查差异。本次不推送、部署、上传或改动正式包。

补充复现后将慢加载纳入同一轮复核。分别延迟两张照片，确认网页与小程序在单张可用时只显示可用照片，两张就绪后恢复轮播。小程序仅改本地源码并单独验证，原 9484 端口继续用于原版 1.0.37 真机复核。

MODIFY `PLANS.md`、`docs/exec-plans/active/project-completion.md`、`apps/user-web/src/app/web/visitor/campus-carousel.tsx`、`tests/e2e/user-web-next-public-institution.spec.mjs`、`apps/mini-program-taro/src/components/campus-scenes.tsx`、`apps/mini-program-taro/test/home-header-navigation.test.mjs`。CREATE 无产品或测试文件。复用同一记录 `artifacts/tx37-gallery/qa/post37-20261230-2208/verification.md`，测试产物隔离。回退可直接使用未修改的基线。

### TX37 学园实景轮播 · 2026-12-30

任务 TX37-GALLERY。负责人在首轮网站切换后追加优化。基线 e29899b9b9376a44d98ba9c54f6a84ab49d31ce4 已推送，早先两张上下排列的 1.0.37 仅用于复核，未上传。沿用本轮已授权的正式目标和发布门禁，验证记录继续写入 artifacts/tx37-ui/qa/verification.md。

1. 在隔离工作区优化已打码的两张实景照的亮度、清晰度、传输体积。保留公开招生电话、遮挡区域、原比例及真实场景。
2. 网站和小程序首页及独立学园介绍页各使用一个带绿色边框的实景轮播窗口，保持原有活动、校区资料和文化插画独立。验证自动切换、手动切换、窄屏和两张照片的加载。
3. 汇总工作区差异，核对 A1.470 十五项及最终候选包，复测后快进推送同一分支。此增量仅更新用户网站和小程序，后端、管理端版本、数据库和接口规则不变。保留回退版本，微信自动真机调试不扫码，审核通过后发布。

MODIFY
- `PLANS.md`
- `docs/exec-plans/active/project-completion.md`
- `apps/user-web/src/app/web/visitor/campus-carousel.tsx`
- `apps/user-web/src/app/web/visitor/route-view.tsx`
- `apps/user-web/src/styles/user-web.css`
- `apps/user-web/public/assets/tongxin/campus-hall.jpg`
- `apps/user-web/public/assets/tongxin/campus-reception.jpg`
- `tests/e2e/user-web-next-visitor-public.spec.mjs`
- `tests/e2e/user-web-next-public-institution.spec.mjs`（分开核对原插画与新增单窗实景照）
- `apps/mini-program-taro/src/pages/visitor/home/index.tsx`
- `apps/mini-program-taro/src/pages/visitor/home/index.css`
- `apps/mini-program-taro/src/pages/visitor/institution/index.tsx`
- `apps/mini-program-taro/test/visitor-home-images.test.mjs`
- `apps/mini-program-taro/test/home-header-navigation.test.mjs`（独立加载实景轮播，回归切换、隐藏和失败回退）

CREATE
- `apps/mini-program-taro/src/components/campus-scenes.tsx`
- `apps/mini-program-taro/src/components/campus-scenes.css`

### TX37 界面优化与合并发布 · 2026-12-30

任务 TX37-UI。负责人本轮十项优化和合并发布指令替代上轮暂缓上传要求。基线 df2c2ed2b14388741c8529fe6107404ac982817b，包含 1.0.36 之后的北京时间修复。保留 V42。仅用模拟班级和隔离环境测试，不接入真实儿童数据和生产数据库。

1. 两张指定照片在本机遮挡人员信息卡和二维码，按确认保留公开招生电话。网站与小程序仅在同芯校区介绍展示，保留原有校区内容。
2. 分工作区修改老师和家长首页、名单、任务、成长记录、账号与接送控件，同步指导和验证。仅处理会影响本轮验证的既有检查问题，不变更权限、账务与数据结构。
3. 在合并工作区核对差异，复测北京时间、页面、任务和权限，执行 A1.470 的 15 项验证及同包微信开发者工具复核。全部通过并核对版本与目标后，仅快进推送原分支，用已确认原脚本部署至既有站点并保留回退版本，微信 1.0.37 按平台审核流程上线。失败则停止受影响发布并核查状态。统一记录 artifacts/tx37-ui/qa/verification.md。

MODIFY
- `PLANS.md`
- `docs/exec-plans/active/project-completion.md`
- `apps/api/src/modules/campus-content/campus-text-preview.ts`
- `apps/api/test/campus-business-scope.integration.test.ts`
- `apps/api/test/staff-library-migration-history.test.mjs`
- `apps/mini-program-taro/src/app.css`
- `apps/mini-program-taro/src/components/staff-menu.ts`
- `apps/mini-program-taro/src/components/staff-progress.ts`
- `apps/mini-program-taro/src/components/operation-inbox.tsx`
- `apps/mini-program-taro/src/directory/panel.tsx`
- `apps/mini-program-taro/src/pages/parent/home/index.tsx`
- `apps/mini-program-taro/src/pages/parent/home/index.css`
- `apps/mini-program-taro/src/pages/staff/workbench/index.tsx`
- `apps/mini-program-taro/src/pages/staff/workbench/index.css`
- `apps/mini-program-taro/src/pages/staff/care-record/index.tsx`
- `apps/mini-program-taro/src/pages/staff/care-record/index.css`
- `apps/mini-program-taro/src/pages/visitor/home/index.tsx`
- `apps/mini-program-taro/src/pages/visitor/home/index.css`
- `apps/mini-program-taro/src/pages/parent/pickup/index.tsx`
- `apps/mini-program-taro/src/pages/account/index.css`
- `apps/mini-program-taro/test/staff-workbench-pages.test.mjs`
- `apps/mini-program-taro/test/home-header-navigation.test.mjs`
- `apps/mini-program-taro/test/staff-menu.test.mjs`
- `apps/mini-program-taro/test/staff-sync.test.mjs`
- `apps/mini-program-taro/test/visitor-home-images.test.mjs`
- `packages/contracts/src/mini-usage-guide.ts`
- `docs/user-guides/screenshots/mini-program/parent-home.png`
- `docs/user-guides/screenshots/mini-program/staff-workbench.png`
- `apps/admin-web/test/metadata-audit.test.mjs`
- `apps/user-web/src/app/web/visitor/route-view.tsx`
- `apps/user-web/src/styles/user-web.css`
- `tests/e2e/user-web-next-visitor-public.spec.mjs`

CREATE
- `apps/user-web/public/assets/tongxin/campus-hall.jpg`
- `apps/user-web/public/assets/tongxin/campus-reception.jpg`
- `apps/mini-program-taro/test/home-service-layout.test.mjs`

家长和老师首页用同一个北京业务日期计算星期，避免时区偏移。

追加 MODIFY
- `apps/mini-program-taro/src/beijing-time.ts`

同步账号入口、按机构显示品牌的测试与自动生成的小程序使用手册，保留原有账号和权限校验。

追加 MODIFY
- `apps/mini-program-taro/test/account-page.test.mjs`
- `apps/mini-program-taro/test/mini-experience.test.mjs`
- `docs/user-guides/mini-program.md`

### TX37 北京时间专项复核 · 2026-12-30

依据负责人要求对网站、管理端、小程序、共享规则与后端进行日期和时间复核，基线 52f12fcae78e030a2ccff7ed2924d3be2debceb0。仅在本地隔离工作区使用模拟数据。1.0.37 暂不上传，不提审，不发布，不推送，不部署，不接触生产数据。V42 不变。

1. 盘点时间读写、日历日期、筛选与到期判断，使用相同瞬间在不同时区复现偏差。
2. 仅修正与北京时间不一致的显示、默认值和归日。保留接口 UTC 时间戳、手选日期、无时区业务时分、实际计时、数据库与权限规则。网页和小程序分别在独立工作区修改后合并验证。
3. 复测北京时间午夜、月末、闰日、跨年、夏令时环境及偏移输入，执行各端单测、类型检查、构建和针对性页面验证。检查变更清单与 Git 状态，回退使用原始基线。统一验证记录见 artifacts/tx37-time/qa/verification.md。

MODIFY
- `PLANS.md`
- `docs/exec-plans/active/project-completion.md`
- `apps/api/src/local-synthetic/health-incident.service.ts`
- `apps/api/src/local-synthetic/staff-credentials.service.ts`
- `apps/api/test/local-synthetic-staff-credentials.test.ts`
- `apps/mini-program-taro/src/pages/parent/binding/index.tsx`
- `apps/mini-program-taro/src/pages/parent/health-notices/index.tsx`
- `apps/mini-program-taro/src/pages/parent/learning-summary/index.tsx`
- `apps/mini-program-taro/src/pages/parent/privacy/index.tsx`
- `apps/mini-program-taro/src/pages/staff/learning/index.tsx`
- `apps/mini-program-taro/src/pages/staff/leave/index.tsx`
- `apps/mini-program-taro/src/pages/staff/workbench/index.tsx`
- `apps/mini-program-taro/src/pages/visitor/meals/index.tsx`
- `apps/admin-web/src/app/admin/account/account-panel.tsx`
- `apps/admin-web/src/app/admin/audit-logs/audit-logs-panel.tsx`
- `apps/admin-web/src/app/admin/binding-review/binding-review-panel.tsx`
- `apps/admin-web/src/app/admin/consent-review/consent-review-panel.tsx`
- `apps/admin-web/src/app/admin/files/files-panel.tsx`
- `apps/admin-web/src/app/admin/privacy-requests/privacy-requests-panel.tsx`
- `apps/admin-web/src/app/admin/staff-credentials/staff-credentials-panel.tsx`
- `apps/admin-web/src/app/admin/student-transfers/student-transfers-panel.tsx`
- `apps/admin-web/src/local-review/resource-library.ts`
- `apps/admin-web/src/local-synthetic/staff-credentials.ts`
- `apps/admin-web/src/main.ts`
- `apps/admin-web/src/pages/consent-review.ts`
- `apps/admin-web/src/pages/file-lifecycle.ts`
- `apps/admin-web/src/pages/privacy-requests.ts`
- `apps/user-web/src/app/web/parent/binding/parent-binding-panel.tsx`
- `apps/user-web/src/app/web/parent/practice/practice-panel.tsx`
- `apps/user-web/src/app/web/staff/binding/staff-binding-panel.tsx`
- `apps/user-web/src/app/web/staff/learning/learning-review-panel.tsx`
- `apps/user-web/src/local-synthetic/monthly-feedback.ts`
- `apps/user-web/src/local-synthetic/parent-health-invite-client.ts`
- `apps/user-web/src/local-synthetic/parent-health-invite-client.test.ts`
- `apps/user-web/src/local-synthetic/staff-daily.ts`
- `apps/user-web/src/main.ts`
- `apps/user-web/src/pages/parent-consent.ts`
- `apps/user-web/src/pages/parent-learning.ts`

CREATE
- `apps/mini-program-taro/src/beijing-time.ts`
- `apps/mini-program-taro/test/beijing-time.test.mjs`
- `apps/admin-web/src/beijing-time.ts`
- `apps/admin-web/test/beijing-time.test.mjs`

小程序首轮页面回归中，五个隔离环境需要显式加载新时间模块。接入真实实现，并用跨年模拟时间验证“最近更新”显示和原有文案边界。

追加 MODIFY
- `apps/mini-program-taro/test/health-incident-pages.test.mjs`
- `apps/mini-program-taro/test/helpers/parent-binding-page-harness.mjs`
- `apps/mini-program-taro/test/home-header-navigation.test.mjs`
- `apps/mini-program-taro/test/leave-pages.test.mjs`
- `apps/mini-program-taro/test/staff-workbench-pages.test.mjs`

复测日期输入时，发现缴费资料和首个工作日预览会接受溢出日期。为验证本地网页的账单日期，也要去除其浏览器无法直接加载的工作区运行时导入，保留原有限额及编译期契约校验。

追加 MODIFY
- `apps/user-web/src/pages/parent-fees.ts`
- `apps/user-web/src/pages/parent-fees.test.ts`
- `apps/admin-web/src/app/admin/teacher-attendance/attendance-client.ts`
- `apps/admin-web/test/teacher-attendance-proxy.test.mjs`

补查接送凭证的旧版网页展示，只转换用户可见的到期时间，保留原始时间戳、时钟偏差保护和倒计时。

追加 MODIFY
- `apps/user-web/src/local-synthetic/parent-pickup.ts`
- `apps/user-web/src/local-synthetic/parent-pickup.test.ts`

本地复核结果（2026-12-30）

- 复查 912 份运行源码，7 个时区、12 个时刻和 11 项判断共 924 项通过。用户网站 65 项、管理网站 21 项浏览器回归通过。校区统计使用补齐模拟机构授权的本地测试副本，跨年和闰日按来源编号核对。
- 小程序自动化测试在两种模拟时区下各通过 534 项。微信开发者工具仅验证了同一构建的离线时间函数 89 项，未在 iPhone 上重测。本地构建保留，不上传。
- 修改文件的类型和代码规范检查通过。全量代码规范检查有 4 处与时间无关的既有错误，详细位置在验证记录中。本地检查结果不作为线上验收或发布结论。

### TX36 发布后复核 · 2026-12-30

按负责人要求复核已发布的 1.0.36 和网站共 46 项，基线 113b8c51ca0e3ddade8062e83a64987381741c5f。仅在隔离工作区修复并复测。线上只读公开内容，业务操作只用虚构账号与临时库。iPhone 使用微信自动调试，不扫码。本轮没有上传、推送或线上变更。验证记录统一存放在 artifacts/tx36/check-dec30/verification.md。

1. B09 复现时区差异导致老师新建孩子个人月报错月，核对跨年和手动选择月份。
2. 复用共享的北京时间月份判断。MODIFY 精确范围为 PLANS.md、docs/exec-plans/active/project-completion.md、apps/mini-program-taro/src/monthly-feedback/child-monthly.ts、apps/mini-program-taro/src/pages/staff/child-monthly/index.tsx、apps/mini-program-taro/test/child-monthly-pages.test.mjs、apps/mini-program-taro/test/helpers/child-monthly-page-harness.mjs。CREATE 无产品文件。V42 保持不变。
3. 运行月报页面和客户端测试、小程序类型检查、构建与真机验证。保留原始发布目录用于比对，回退可直接使用未改动的发布版本。

同一轮补充验证。网页老师成长记录以北京时间确定日期，小程序在 12 组时刻和时区组合中有 5 组默认日期与网页不一致。沿用工作日报的到校时钟，只改新建和保存后重置的默认日期，手动选择与历史记录保持原样。追加 MODIFY 范围为 PLANS.md、docs/exec-plans/active/project-completion.md、apps/mini-program-taro/src/pages/staff/care-record/index.tsx、apps/mini-program-taro/test/care-record-pages.test.mjs。CREATE 无产品文件。复核跨年、跨月和编辑路径，重跑小程序测试和构建，使用新版隔离包自动真机验证。

### TX36 · 2026-12-29 · 逐项修复审计 B01–B30 并实施建议 01–07，重点解决对象改选、收费汇总、草稿版本、收件范围、时钟、导航及页面易用性。

依据负责人 2026-12-29 指示，基于审计所核对的 7a1444dc06378019d778935c5ccdb62a41d78547，本轮工作记录 artifacts/tx36/。保留历史隔离边界、校区权限、既有部署目标和 V42。合成班级验证，不操作真实家庭或真实收款。业务决定确认前不改对应规则。

1. 复用审计的失败记录，先做针对性验证，再修复并复查边界。分离网页与小程序工作副本，集成核对共用契约。
2. 用隔离数据库、桌面与手机网页、微信开发者工具和 iPhone 自动真机调试复验。检查项目全量测试和 15 项本地发布矩阵，复核同源产物及目标，禁止降低断言。
3. 阻塞项清零后仅向既有远端指定分支快进，部署既有网站和后端并检查，异常回退。小程序 1.0.36 等待实际确认 1.0.35 审核通过，核对版本、哈希后上传提审并确认审核状态，1.0.36 审核通过后再发布。

- 2026-12-29 01:52 负责人答复：B01 旧版缺少对应确认时拒绝新建绑定并提示用网页。B04 管理员选在用班恢复原档，关联退园档案的班级禁止删除。B12 管理员可查看本机构作业。B15 同日规则防覆盖。B16 日报按人，月总结按班。B18 金额选填，空为待核价，0 为免费。B24/27 管理员核对登记全额结清，逾期保留待核对，更正留痕。B25 零家庭仍可单独二次确认，不对以后绑定的家庭开放历史。B26 保持撤回岗位权限。
- B16 多班日报保存责任班级快照，旧记录仍仅归属原有班级。B27 结清与更正追加审计凭据，金额按分核对，不接入支付。Prisma 按原锁文件生成，排除无关格式差异。
- 2026-12-29 02:02 负责人追加家长小程序九项调整，统一顶部全宽返回、进入刷新、移除多余标记/卡片与入口、全部使用指导和配图更新、按钮居中与图文换位。依要求 1.0.36 待 1.0.35 审核通过、全量复核通过后才可提审，1.0.36 获批后再按要求发布。02:03 负责人批准两项迁移、必要最小权限及本次使用既有 transfer.mjs 与按需补齐网关，保留回退，禁止导出生产资料。
- 家长端测试使用真实页面进出生命周期，保留身份切换、延迟回执和失败重试断言。
- B05、B17、B18 共用草稿内容比对和精确分币换算。编辑中只允许表单提交，比对保存回执后使用新版本送审。
- B08、B09、B16 区分老师班级和北京时间月份，仅在相同授权范围内保留未保存内容。旧端单班结构不变，多班需明确选择。
- B02/03/13/24/27 在原校区与绑定范围内，分页核对账目、分开总额与本页金额；明确区分家长反馈、机构核对和更正，原凭据保留。
- B15 校区同日规则新建冲突时重新核对当前规则，明确编辑才可变更。B20 日期错误保留选班。B21 已打开的请假页面只重读请假列表。
- B04 旧综合用例允许仍有关联退园档案的班级被删除。按已确认的规则，改为保留原班和离园档案，另设真正空班验证仍可归档。
- 校验工作日报覆盖班级和缴费结清记录的最小权限。追加保留边界用例，日常应用无权改写结清历史，已更正的待核对款不清理。
- S04 补齐其他机构的公开模板。没有已公开教师时一律不显示空入口，切换机构和过期响应不可沿用。
- S06 在网页按钮离线用例应用任何样式前，先等浏览器空白页能绘制画面。原有 1800 毫秒点击时限及所有可见性、键盘和布局断言不变。
- B10 导航收起后，访客组件测试包含 next/dynamic。单元测试打包与 next/link 采用同一方式解析动态模块。
- B04 退园档案原班已删除时，补测旧任课关系和新老师建号两条路径。明确归档的注册班级不能重新分配或用历史关系恢复，不影响未登记旧班。
- B04 班级在用清单按注册状态判断，未登记班级仅在仍有在园学生时兼容。补齐无扩展档案退园学生的默认字段校验。
- 补测家长首页读数登录失效、请假自动刷新同账号草稿及回执更新、隐藏操作页时的确认框失效、通知重试和切换身份。
- B05 新版退回后重新送审有原生确认，浏览器用例需验证修改的项目、先取消无写入、再确认仅提交一次。
- B10、B30 调整账号和任务页回归断言，检查消息只出现一次且保留顶部位置，桌面完整导航和窄屏展开/收起后继续验证全部链接及44像素热区。
- 实测 B10、B30 头部另有一个未打开的消息对话框关闭键，验证唯一常驻消息键和关闭键不可点击。浏览器接送核验在混合键盘和指针时会被平滑滚动挪动 50px，先定位后聚焦，仍顺序断言每个现场勾选和最终结果。
- B02/24 补测 401 条混合流水在小程序来回翻页，所有账单都失效时仍应提示待核对余额，不回显失效资料或付款入口。
- B02/B24/B27 用只提供必要列的隔离应用账号核对，发现家长汇总和流水的整行读取依赖额外权限。仅查询计算和显示所需字段，复核查询、反馈、结清和更正，不申请额外生产权限。
- B24 账单页打开跨过北京时间零点时，需让收款码和反馈按钮及时失效。以服务端剩余时长为准，测试前台过期、后台清除、慢响应、到期日最后一毫秒和次日的重新读取。
- 调班后如当天已有当前授权范围外的日报，继续拒绝读取和覆盖。冲突时说明先重新核对，仍看不到请联系管理员核对负责班级，保留日报和处理记录。未确认前不增加跨原班级的放弃权限。
- 327 像素模拟器实测，小屏媒体规则将成长轨迹和作业工具按钮高度缩至 23 像素。沿用 S01、S02 的触控尺寸，核对小屏按钮换行和宽度。
- 同批小屏实测，登记到校撤回和通知起草刷新按钮宽分别只有 36 和 38 像素。只为这些页面的紧凑操作补足触控宽度，复查日历和整页无溢出。
- S01 补测 320、390 像素宽度和 150%、200% 字号，老师工作台链接实测 24 像素行框与 27/33 像素文字不匹配。限老师任务页修正。
- S01 短屏编辑实测 320×568，班级日期可选但输入从 693/717 像素处开始。仅手机任务页收起重复路径、收紧间距与图文排版，保留正文、工具和工作台入口。
- B10、S06 成长轨迹综合回归用例按原有发布检查配置运行 HTTPS 合成服务。消息已移入页眉，改为核对单一非悬浮入口、表单与页脚的顺序及每条可见页脚链接的命中情况。
- 本地检查点。B24/27 更正后的提示明确仅有效期内可重新反馈，保留按当前版本登记的规则。B16 旧稿在失去原班权限后仍保护正文。两处例外处理尚待业务决定，不推定同意。使用指导已用隔离模拟器逐章核对 33 章、92 步、6 张原宽 780 像素配图及三种角色返回路径。小程序模拟器 51 页检查通过。iPhone 自动连接中断记为 INFRASTRUCTURE_ISSUE，未取得新包真机复测回执，禁止据此宣布发布。各项检查随候选提交重新执行。
- 同步本轮网页使用说明与配套手册。更新站内消息入口、名单、打卡、通知、送审及费用核对步骤，避免继续引用旧操作位置。
- 负责人确认 B24/B27 允许过期、更正后的原付款凭原反馈及线下复核重新登记结清，必须填写原因，仍不展示过期收款码。B16 仅原作者可明确确认放弃调班失权的草稿或退回稿并重填，不披露旧内容，保留旧记录，待审和确认状态不变。按 iPhone 393 点回执修正家长首页日期右侧边距，保留 2 点容差。
- 负责人补充：家长首页本身不显示「返回首页」，也不预留按钮位置；子页面仍保留顶部全宽返回按钮。同步更新使用指导家长首页配图，复测首页及各入口往返。
- 对齐家长首页去掉返回按钮后的机构导航验证。家长首页继续使用当前机构会话和标志，不再提供通往访客页的按钮。原有老师、管理端的机构首页跳转及重新登录隔离验证保留。
- 修正管理端缴费原因校验的静态检查问题。页面、请求端和服务端统一使用 parseFeeRegistration，保留一至一百二十字、控制字符、账单版本和动作校验。

MODIFY 允许路径，未实际修改的不纳入提交
- PLANS.md
- apps/admin-web/src/app/admin-routes.ts
- apps/admin-web/src/app/admin/accounts/managed-accounts-panel.tsx
- apps/admin-web/src/app/admin/accounts/managed-accounts.module.css
- apps/admin-web/src/app/admin/classes/classes-panel.tsx
- apps/admin-web/src/app/admin/fees/fees-client.ts
- apps/admin-web/src/app/admin/fees/fees-panel.module.css
- apps/admin-web/src/app/admin/fees/fees-panel.tsx
- apps/admin-web/src/app/admin/notice-review/notice-invite-client.ts
- apps/admin-web/src/app/admin/notice-review/notice-review-panel.tsx
- apps/admin-web/src/app/admin/statistics/campus-statistics-panel.tsx
- apps/admin-web/src/app/admin/teacher-attendance/attendance-client.ts
- apps/admin-web/src/app/admin/teacher-attendance/attendance-panel.tsx
- apps/admin-web/src/app/admin/teacher-attendance/attendance-rules.tsx
- apps/admin-web/src/app/api/admin/[...path]/handler.ts
- apps/admin-web/test/admin-auth-route.test.mjs
- apps/admin-web/test/button-styles.test.mjs
- apps/admin-web/test/next-admin-shell-browser.mjs
- apps/api/prisma/schema.prisma
- apps/api/src/generated/prisma/browser.ts
- apps/api/src/generated/prisma/client.ts
- apps/api/src/generated/prisma/commonInputTypes.ts
- apps/api/src/generated/prisma/enums.ts
- apps/api/src/generated/prisma/internal/class.ts
- apps/api/src/generated/prisma/internal/prismaNamespace.ts
- apps/api/src/generated/prisma/internal/prismaNamespaceBrowser.ts
- apps/api/src/generated/prisma/models.ts
- apps/api/src/generated/prisma/models/AIInstitutionSetting.ts
- apps/api/src/generated/prisma/models/AttendanceCorrection.ts
- apps/api/src/generated/prisma/models/AttendanceRecord.ts
- apps/api/src/generated/prisma/models/AttendanceRecordRevision.ts
- apps/api/src/generated/prisma/models/BindingApplication.ts
- apps/api/src/generated/prisma/models/Campus.ts
- apps/api/src/generated/prisma/models/CareRecord.ts
- apps/api/src/generated/prisma/models/CareRecordAttendanceSource.ts
- apps/api/src/generated/prisma/models/CareRecordAuditEvent.ts
- apps/api/src/generated/prisma/models/CareRecordMealPlanSource.ts
- apps/api/src/generated/prisma/models/CareRecordPickupRecordSource.ts
- apps/api/src/generated/prisma/models/CareRecordReceipt.ts
- apps/api/src/generated/prisma/models/CareRecordRevision.ts
- apps/api/src/generated/prisma/models/ChildMonthlyEvent.ts
- apps/api/src/generated/prisma/models/ChildMonthlyReceipt.ts
- apps/api/src/generated/prisma/models/ChildMonthlyReport.ts
- apps/api/src/generated/prisma/models/FeeDocument.ts
- apps/api/src/generated/prisma/models/FeeDocumentAuditEvent.ts
- apps/api/src/generated/prisma/models/FeeLedgerEntry.ts
- apps/api/src/generated/prisma/models/GuardianConsent.ts
- apps/api/src/generated/prisma/models/GuardianRelationship.ts
- apps/api/src/generated/prisma/models/GuardianRelationshipAuditEvent.ts
- apps/api/src/generated/prisma/models/HealthIncident.ts
- apps/api/src/generated/prisma/models/HealthIncidentReceipt.ts
- apps/api/src/generated/prisma/models/IdentitySecurityEvent.ts
- apps/api/src/generated/prisma/models/InstitutionContentPublicationEvent.ts
- apps/api/src/generated/prisma/models/InstitutionContentRecord.ts
- apps/api/src/generated/prisma/models/InviteAuthAccount.ts
- apps/api/src/generated/prisma/models/InviteAuthSession.ts
- apps/api/src/generated/prisma/models/LeaveRequest.ts
- apps/api/src/generated/prisma/models/LeaveRequestRevision.ts
- apps/api/src/generated/prisma/models/LicensingPlatformOwner.ts
- apps/api/src/generated/prisma/models/LicensingRequestReceipt.ts
- apps/api/src/generated/prisma/models/ManagedAccountAuditEvent.ts
- apps/api/src/generated/prisma/models/MealPlan.ts
- apps/api/src/generated/prisma/models/MealPlanItem.ts
- apps/api/src/generated/prisma/models/MealPublicationEvent.ts
- apps/api/src/generated/prisma/models/Membership.ts
- apps/api/src/generated/prisma/models/MembershipCampus.ts
- apps/api/src/generated/prisma/models/MembershipClass.ts
- apps/api/src/generated/prisma/models/MonthlyFeedbackEvent.ts
- apps/api/src/generated/prisma/models/MonthlyFeedbackReport.ts
- apps/api/src/generated/prisma/models/Notice.ts
- apps/api/src/generated/prisma/models/NoticeReceipt.ts
- apps/api/src/generated/prisma/models/OrganizationAdminInvitation.ts
- apps/api/src/generated/prisma/models/OrganizationAuthorizationEvent.ts
- apps/api/src/generated/prisma/models/OrganizationLicense.ts
- apps/api/src/generated/prisma/models/OrganizationLicenseCode.ts
- apps/api/src/generated/prisma/models/ParentLearningContactIntent.ts
- apps/api/src/generated/prisma/models/ParentLearningControl.ts
- apps/api/src/generated/prisma/models/ParentLearningSession.ts
- apps/api/src/generated/prisma/models/ParentLearningSummarySnapshot.ts
- apps/api/src/generated/prisma/models/PickupAuthorization.ts
- apps/api/src/generated/prisma/models/PickupCredential.ts
- apps/api/src/generated/prisma/models/PickupException.ts
- apps/api/src/generated/prisma/models/PickupRecord.ts
- apps/api/src/generated/prisma/models/StaffDailyReport.ts
- apps/api/src/generated/prisma/models/StaffDailyReportAttendanceSource.ts
- apps/api/src/generated/prisma/models/StaffDailyReportAuditEvent.ts
- apps/api/src/generated/prisma/models/StaffDailyReportCareRecordSource.ts
- apps/api/src/generated/prisma/models/StaffDailyReportPickupExceptionSource.ts
- apps/api/src/generated/prisma/models/StaffDailyReportPickupRecordSource.ts
- apps/api/src/generated/prisma/models/StaffDailyReportWorkTaskSource.ts
- apps/api/src/generated/prisma/models/StaffLibraryActivity.ts
- apps/api/src/generated/prisma/models/StaffLibraryItem.ts
- apps/api/src/generated/prisma/models/Student.ts
- apps/api/src/generated/prisma/models/StudentTransferAuditEvent.ts
- apps/api/src/generated/prisma/models/StudentTransferRequest.ts
- apps/api/src/generated/prisma/models/Tenant.ts
- apps/api/src/generated/prisma/models/User.ts
- apps/api/src/generated/prisma/models/UserProfileChangeRequest.ts
- apps/api/src/generated/prisma/models/WorkTask.ts
- apps/api/src/modules/directory/prisma-campus-directory.ts
- apps/api/src/modules/fees/prisma-fees.service.ts
- apps/api/src/modules/growth-trail/access.ts
- apps/api/src/modules/growth-trail/inbox.ts
- apps/api/src/modules/growth-trail/media.ts
- apps/api/src/modules/growth-trail/operation-inbox.ts
- apps/api/src/modules/growth-trail/prisma-growth-trail.service.ts
- apps/api/src/modules/monthly-feedback/monthly-source-freshness.ts
- apps/api/src/modules/monthly-feedback/prisma-monthly-feedback.service.ts
- apps/api/src/modules/notices/prisma-notice.service.ts
- apps/api/src/modules/pickup/prisma-parent-pickup.service.ts
- apps/api/src/modules/staff-daily/prisma-staff-daily.service.ts
- apps/api/src/modules/supplies/prisma-supply-request.service.ts
- apps/api/src/modules/teacher-attendance/projection.ts
- apps/api/src/modules/teacher-attendance/service.ts
- apps/api/src/nest/api-tokens.ts
- apps/api/src/nest/campus-directory.module.ts
- apps/api/src/nest/fees.controller.ts
- apps/api/src/nest/growth-trail.module.ts
- apps/api/src/nest/identity.controller.ts
- apps/api/src/nest/invite-account.store.ts
- apps/api/src/nest/monthly-feedback.controller.ts
- apps/api/src/nest/parent-notices.controller.ts
- apps/api/src/nest/parent-pickup.controller.ts
- apps/api/src/nest/prisma-invite-account.store.ts
- apps/api/src/nest/prisma-managed-account-editor.ts
- apps/api/src/nest/staff-daily.controller.ts
- apps/api/test/campus-directory.integration.test.ts
- apps/api/test/campus-directory.test.ts
- apps/api/test/campus-files.integration.test.ts
- apps/api/test/class-directory.integration.test.ts
- apps/api/test/dec24-operation-inbox.integration.test.ts
- apps/api/test/growth-trail.integration.test.ts
- apps/api/test/managed-account-edit.integration.test.ts
- apps/api/test/prisma-fees.integration.test.ts
- apps/api/test/prisma-invite-account.store.test.ts
- apps/api/test/prisma-monthly-feedback.integration.test.ts
- apps/api/test/prisma-notice.integration.test.ts
- apps/api/test/prisma-parent-pickup.integration.test.ts
- apps/api/test/prisma-staff-daily.integration.test.ts
- apps/api/test/prisma-supply-request.integration.test.ts
- apps/api/test/teacher-attendance.test.ts
- apps/mini-program-taro/config/index.ts
- apps/mini-program-taro/src/app.config.ts
- apps/mini-program-taro/src/app.css
- apps/mini-program-taro/src/auth/invite-session.ts
- apps/mini-program-taro/src/community/panel.tsx
- apps/mini-program-taro/src/components/discard-draft-button.tsx
- apps/mini-program-taro/src/components/family-today.ts
- apps/mini-program-taro/src/components/operation-inbox.tsx
- apps/mini-program-taro/src/components/role-home.css
- apps/mini-program-taro/src/components/staff-menu.ts
- apps/mini-program-taro/src/components/supply-panel.tsx
- apps/mini-program-taro/src/components/teacher-leaves.tsx
- apps/mini-program-taro/src/components/trail-inbox.tsx
- apps/mini-program-taro/src/directory/classes.tsx
- apps/mini-program-taro/src/directory/panel.tsx
- apps/mini-program-taro/src/directory/people-search.css
- apps/mini-program-taro/src/fees/parent-fees.ts
- apps/mini-program-taro/src/monthly-feedback/staff-monthly.ts
- apps/mini-program-taro/src/navigation.ts
- apps/mini-program-taro/src/notices/parent-notices.ts
- apps/mini-program-taro/src/notices/staff-notices.ts
- apps/mini-program-taro/src/organization/public-boundary.tsx
- apps/mini-program-taro/src/pages/account/index.css
- apps/mini-program-taro/src/pages/account/index.tsx
- apps/mini-program-taro/src/pages/parent/binding/index.css
- apps/mini-program-taro/src/pages/parent/binding/index.tsx
- apps/mini-program-taro/src/pages/parent/care-record/index.css
- apps/mini-program-taro/src/pages/parent/care-record/index.tsx
- apps/mini-program-taro/src/pages/parent/child-monthly/index.css
- apps/mini-program-taro/src/pages/parent/child-monthly/index.tsx
- apps/mini-program-taro/src/pages/parent/children/index.tsx
- apps/mini-program-taro/src/pages/parent/fees/index.css
- apps/mini-program-taro/src/pages/parent/fees/index.tsx
- apps/mini-program-taro/src/pages/parent/health-notices/index.css
- apps/mini-program-taro/src/pages/parent/health-notices/index.tsx
- apps/mini-program-taro/src/pages/parent/home/index.css
- apps/mini-program-taro/src/pages/parent/home/index.tsx
- apps/mini-program-taro/src/pages/parent/learning-summary/index.tsx
- apps/mini-program-taro/src/pages/parent/learning/index.css
- apps/mini-program-taro/src/pages/parent/learning/index.tsx
- apps/mini-program-taro/src/pages/parent/leave/index.css
- apps/mini-program-taro/src/pages/parent/leave/index.tsx
- apps/mini-program-taro/src/pages/parent/notices/index.css
- apps/mini-program-taro/src/pages/parent/notices/index.tsx
- apps/mini-program-taro/src/pages/parent/pickup/index.css
- apps/mini-program-taro/src/pages/parent/pickup/index.tsx
- apps/mini-program-taro/src/pages/parent/privacy/index.tsx
- apps/mini-program-taro/src/pages/staff/attendance/index.tsx
- apps/mini-program-taro/src/pages/staff/daily-report/index.tsx
- apps/mini-program-taro/src/pages/staff/monthly/index.tsx
- apps/mini-program-taro/src/pages/staff/notices/index.tsx
- apps/mini-program-taro/src/pages/staff/workbench/index.css
- apps/mini-program-taro/src/pages/staff/workbench/index.tsx
- apps/mini-program-taro/src/pages/usage-guide/index.css
- apps/mini-program-taro/src/pages/usage-guide/index.tsx
- apps/mini-program-taro/src/pages/visitor/day-flow/index.css
- apps/mini-program-taro/src/pages/visitor/home/index.tsx
- apps/mini-program-taro/src/pickup/parent-pickup.ts
- apps/mini-program-taro/src/staff-daily/staff-daily.ts
- apps/mini-program-taro/src/supplies/supply-workflow.ts
- apps/mini-program-taro/src/trail/board-page.tsx
- apps/mini-program-taro/src/trail/editor.tsx
- apps/mini-program-taro/src/trail/index.css
- apps/mini-program-taro/test/account-page.test.mjs
- apps/mini-program-taro/test/action-styles.test.mjs
- apps/mini-program-taro/test/care-record.test.mjs
- apps/mini-program-taro/test/child-monthly-pages.test.mjs
- apps/mini-program-taro/test/dec24-workflows.test.mjs
- apps/mini-program-taro/test/growth-trail.test.mjs
- apps/mini-program-taro/test/health-incident-pages.test.mjs
- apps/mini-program-taro/test/helpers/parent-binding-page-harness.mjs
- apps/mini-program-taro/test/helpers/staff-monthly-page-harness.mjs
- apps/mini-program-taro/test/home-header-navigation.test.mjs
- apps/mini-program-taro/test/leave-pages.test.mjs
- apps/mini-program-taro/test/navigation.test.mjs
- apps/mini-program-taro/test/organization-pages.test.mjs
- apps/mini-program-taro/test/parent-binding-page.test.mjs
- apps/mini-program-taro/test/parent-fee-page.test.mjs
- apps/mini-program-taro/test/parent-fees.test.mjs
- apps/mini-program-taro/test/parent-fixed-pickers.test.mjs
- apps/mini-program-taro/test/parent-learning-pages.test.mjs
- apps/mini-program-taro/test/parent-learning-session-page.test.mjs
- apps/mini-program-taro/test/parent-notices-page.test.mjs
- apps/mini-program-taro/test/parent-notices.test.mjs
- apps/mini-program-taro/test/pickup-client.test.mjs
- apps/mini-program-taro/test/pickup-pages.test.mjs
- apps/mini-program-taro/test/refresh-alignment.test.mjs
- apps/mini-program-taro/test/staff-attendance.test.mjs
- apps/mini-program-taro/test/staff-daily-client.test.mjs
- apps/mini-program-taro/test/staff-daily-pages.test.mjs
- apps/mini-program-taro/test/staff-menu.test.mjs
- apps/mini-program-taro/test/staff-monthly-client.test.mjs
- apps/mini-program-taro/test/staff-monthly-page.test.mjs
- apps/mini-program-taro/test/staff-notices.test.mjs
- apps/mini-program-taro/test/staff-workbench-pages.test.mjs
- apps/mini-program-taro/test/supply-workflow.test.mjs
- apps/mini-program-taro/test/usage-guide.test.mjs
- apps/mini-program-taro/test/visitor-contact.test.mjs
- apps/user-web/src/app/api-local/[...path]/handler.ts
- apps/user-web/src/app/api-local/growth-trail-proxy.ts
- apps/user-web/src/app/inbox-button.tsx
- apps/user-web/src/app/layout.page.tsx
- apps/user-web/src/app/web/directory-panel.tsx
- apps/user-web/src/app/web/growth-trail/trail-dom.ts
- apps/user-web/src/app/web/growth-trail/trail-editor.tsx
- apps/user-web/src/app/web/growth-trail/trail-messages.tsx
- apps/user-web/src/app/web/growth-trail/trail-panel.tsx
- apps/user-web/src/app/web/growth-trail/trail.module.css
- apps/user-web/src/app/web/operation-messages.tsx
- apps/user-web/src/app/web/parent/fees/parent-fees-panel.tsx
- apps/user-web/src/app/web/parent/home/parent-health-panel.tsx
- apps/user-web/src/app/web/parent/home/parent-home-panel.tsx
- apps/user-web/src/app/web/parent/home/parent-notices-panel.tsx
- apps/user-web/src/app/web/site-inbox.tsx
- apps/user-web/src/app/web/staff/attendance/attendance-panel.tsx
- apps/user-web/src/app/web/staff/business-date.ts
- apps/user-web/src/app/web/staff/child-monthly/staff-child-monthly-panel.tsx
- apps/user-web/src/app/web/staff/daily/staff-daily-panel.tsx
- apps/user-web/src/app/web/staff/daily/staff-daily.module.css
- apps/user-web/src/app/web/staff/discard-draft-button.tsx
- apps/user-web/src/app/web/staff/layout.page.tsx
- apps/user-web/src/app/web/staff/monthly/staff-monthly-panel.tsx
- apps/user-web/src/app/web/staff/roles.css
- apps/user-web/src/app/web/staff/staff-navigation.tsx
- apps/user-web/src/app/web/staff/staff-page.tsx
- apps/user-web/src/app/web/staff/supplies/supply-panel.tsx
- apps/user-web/src/app/web/staff/workbench/notice-author-panel.tsx
- apps/user-web/src/app/web/staff/workbench/staff-workbench.module.css
- apps/user-web/src/app/web/visitor/site-header.tsx
- apps/user-web/src/local-synthetic/invite-staff-child-monthly-client.ts
- apps/user-web/src/local-synthetic/invite-staff-daily-client.test.ts
- apps/user-web/src/local-synthetic/invite-staff-daily-client.ts
- apps/user-web/src/local-synthetic/invite-staff-monthly-client.test.ts
- apps/user-web/src/local-synthetic/invite-staff-monthly-client.ts
- apps/user-web/src/local-synthetic/parent-fees-invite-client.test.ts
- apps/user-web/src/local-synthetic/parent-fees-invite-client.ts
- apps/user-web/src/local-synthetic/parent-health-invite-client.ts
- apps/user-web/src/local-synthetic/parent-notices-invite-client.test.ts
- apps/user-web/src/local-synthetic/parent-notices-invite-client.ts
- apps/user-web/src/local-synthetic/parent-pickup.ts
- apps/user-web/src/pages/parent-fees.ts
- apps/user-web/test-next-unit.mjs
- apps/user-web/test/next-user-web-account-browser.mjs
- docs/exec-plans/active/project-completion.md
- docs/user-guides/mini-program.md
- docs/user-guides/screenshots/mini-program/admin-classes.png
- docs/user-guides/screenshots/mini-program/admin-workbench.png
- docs/user-guides/screenshots/mini-program/parent-binding.png
- docs/user-guides/screenshots/mini-program/parent-home.png
- docs/user-guides/screenshots/mini-program/staff-attendance.png
- docs/user-guides/screenshots/mini-program/staff-workbench.png
- docs/user-guides/website.md
- packages/brand-assets/web-interface.css
- packages/brand-assets/website-fee-collections-proxy.ts
- packages/brand-assets/website-navigation.tsx
- packages/brand-assets/website-notice-author-proxy.ts
- packages/contracts/src/campus-directory.ts
- packages/contracts/src/fee-collections.ts
- packages/contracts/src/growth-trail-client.ts
- packages/contracts/src/growth-trail-inbox.ts
- packages/contracts/src/growth-trail.ts
- packages/contracts/src/index.ts
- packages/contracts/src/mini-usage-guide.ts
- packages/contracts/src/monthly-feedback.ts
- packages/contracts/src/notice.ts
- packages/contracts/src/staff-daily.ts
- packages/contracts/src/supply-workflow.ts
- packages/contracts/src/website-usage-guide.ts
- packages/contracts/src/workbench-draft.ts
- packages/contracts/test/campus-directory.test.ts
- packages/contracts/test/growth-trail.test.ts
- scripts/maintenance/test-workbench-record-retention.mjs
- scripts/maintenance/workbench-record-retention.sql
- tests/e2e/campus-directory.spec.mjs
- tests/e2e/growth-trail.spec.mjs
- tests/e2e/teacher-attendance.spec.mjs
- tests/e2e/user-web-next-admin-staff-tasks.spec.mjs
- tests/e2e/user-web-next-staff-daily-invite.spec.mjs
- tests/e2e/user-web-next-staff-daily.spec.mjs
- tests/e2e/user-web-next-staff-monthly-invite.spec.mjs
- tests/e2e/user-web-next-staff-pickup.spec.mjs
- tests/e2e/website-operation-audit.spec.mjs
- tests/e2e/website-role-navigation.spec.mjs
- tests/e2e/website-supply-workflow.spec.mjs

CREATE 允许路径，未实际新增的不纳入提交
- apps/admin-web/src/app/admin/homework/page.page.tsx
- apps/api/prisma/migrations/202612290001_daily_covered_classes/migration.sql
- apps/api/prisma/migrations/202612290002_fee_settlement_events/migration.sql
- apps/api/src/modules/fees/fee-view.ts
- apps/api/test/tx36-operations.test.ts
- apps/mini-program-taro/test/tx36-operations.test.mjs
- docs/operations/daily-and-settlements-privileges.sql
- packages/contracts/test/tx36-operations.test.ts
- tests/e2e/tx36-convenience.spec.mjs

### TX-SHIP35 · 2026-12-28 联系电话、接送码与校区资料

依据负责人 12 月 28 日 Notion 清单 444a6ddae8bd803ea9a9e72e2de79f93 及修复、验证、上传审核和部署要求。基线 619a94224838d43d4e833db278ff94edae198f67（负责人确认小程序 1.0.34 已发布）。工作和核验记录位于 artifacts/tx-ship35/ 。不变更 V42、依赖、数据库结构、账号和角色权限。保留管理员明确发布及校区、班级、有效期、撤回和接送授权校验。

1. 用合成数据在独立工作树复现。家长账号使用同款卡片和“联系电话”标题；核对本人和委托接送码、时钟、发码后授权变化及过期处理；核对管理员发布、老师查看、班级编号、授权过滤和小程序网关。
2. 先补回归断言，修复后跑隔离数据库、网页浏览器、网关、15 项发布检查和微信开发者工具同包检查。仅使用模拟身份与测试文件，不查生产数据库或处理真实人员资料。
3. 通过后核对原分支、现网、产物和应用身份，快进推送并部署到既有目标。仅在得到本轮网关确认后补齐已登录资料接口，异常则恢复原配置与版本。部署后复查入口与资源，再以 1.0.35 上传提审并核对审核状态，禁止自动发布。

允许 MODIFY（未实际改动的路径不提交），无新增产品文件。
- PLANS.md
- docs/exec-plans/active/project-completion.md
- packages/contracts/src/campus-files.ts
- apps/user-web/src/app/web/account/account-panel.tsx
- apps/user-web/src/app/web/directory-panel.tsx
- apps/user-web/src/app/web/account/account-panel.module.css
- tests/e2e/campus-directory.spec.mjs
- apps/user-web/src/local-synthetic/parent-pickup.ts
- apps/user-web/src/local-synthetic/parent-pickup.test.ts
- apps/user-web/src/app/web/parent/pickup/parent-pickup-panel.tsx
- tests/e2e/user-web-next-parent-pickup.spec.mjs
- apps/user-web/src/app/api-local/[...path]/handler.ts
- apps/user-web/src/app/web/staff/library-panel.tsx
- tests/e2e/user-web-next-staff-library.spec.mjs
- apps/admin-web/src/app/admin/content/campus-files-panel.tsx
- apps/admin-web/src/app/admin/staff-library-panel.tsx
- apps/admin-web/src/app/api/admin/[...path]/handler.ts
- tests/e2e/website-community.spec.mjs
- apps/api/src/modules/staff-library/prisma-staff-library.ts
- apps/api/test/staff-library.storage.test.ts
- docs/operations/trial-mini-api.nginx.conf
- scripts/campus-file-gateway.mjs
- scripts/campus-file-gateway.test.mjs
- scripts/staff-mini-gateway.test.mjs
- apps/mini-program-taro/src/pages/admin/campus-files/index.tsx
- apps/mini-program-taro/src/library/index.tsx
- apps/mini-program-taro/test/dec24-workflows.test.mjs

### TX-SHIP34 · 2026-12-28 网站部署与小程序 1.0.34 提审

负责人要求推送部署网站，上传小程序并提交审核。基于已发布的小程序 1.0.33 源提交 b858b8b4bef33c623eaa44dce25c4ec907cf1391，整合网站基线 bac5c2a0bfdbeae9246ceb73c4a8afa8fd166c79 之后的提交和以下两端复核写集。只向原仓库的 feature/phase-1b-task-19-final-delivery-acceptance 做快进推送。下方两段仅记录发布授权之前的本地复测情况。

1. 在独立工作树按校验清单整合下方文件。保留 1.0.33 登录、请假、健康记录与使用指导修正。仅合并计划文件 PLANS.md 和 docs/exec-plans/active/project-completion.md 的增量。正式包不带模拟服务或测试账户。
2. 运行 15 项发布检查和微信开发者工具同包验证。核对构建、目标、发布文件与回退版本。业务写入测试只用隔离数据。无数据库、权限、网关、生产数据或依赖变更。
3. 全部通过后，推送指定分支、切换既有腾讯云两端网站，保留后端和旧版回退路径。复核线上页面与资源。微信以 1.0.34 上传，按实际改动提交审核，核对后台。若网站读回失败，恢复先前网站。发布记录保存在 artifacts/tx-ship34/。

#### TX-VERIFY33 · 网站复核阶段记录（已结束）

负责人确认小程序 1.0.33 已发布，要求重新复核 37 条并修复、复测发现的问题。网站基线 bac5c2a0bfdbeae9246ceb73c4a8afa8fd166c79，真机包基线 b858b8b4bef33c623eaa44dce25c4ec907cf1391。仅使用独立工作树、匿名只读线上检查和合成业务数据。此次不操作生产数据、远端部署和微信审核。

1. 对照 Notion 原文和已发布文件，复核网站、后台和 iPhone 实际操作。验收证据单独存放在工作区 artifacts/tx-dec28-verify33/。
2. 第 7 条复核发现 /home「学园的一天」缓冲可用而播放进度仍为零。使用浏览器限制首段视频传输速度，先证明问题，再仅修正自动模式的首次起播。保留静音、手动暂停、点播、轮换、重试与用户播放设置。
3. 复测慢网、普通网速、三端关联操作和受影响的网站用例，核对差异。仅回退下列精确文件的本轮修改即可撤销，依赖与数据不变。

MODIFY PLANS.md
MODIFY docs/exec-plans/active/project-completion.md
MODIFY tests/e2e/user-web-next-visitor-public.spec.mjs
MODIFY apps/user-web/src/app/web/visitor/school-day.tsx

第 30 条增补。实测网页「登记资格材料」为整行、粗体且高度偏大。仅为主操作的原生展开控件复用按钮样式并保留键盘展开，核对与「提交授权码」一致。补测三档宽度、折叠开合及登记和编辑，按第 21 条检查页面不出现版本号、两次修改历史和过期提交保护不受影响。第 6 条按本轮授权仅查线上清理定时器状态、上次结果和下次执行时间，不读取生产库或触发任务。

MODIFY apps/admin-web/src/app/admin/staff-credentials/persistent-staff-credentials-panel.tsx
MODIFY packages/brand-assets/web-interface.css
MODIFY apps/admin-web/test/button-styles.test.mjs
MODIFY tests/e2e/website-staff-credentials.spec.mjs
MODIFY packages/brand-assets/workspace-standard.css

实页补充核对。静止状态相同后，再对齐主按钮悬停的明暗反馈与按下时的缩放，保留减少动态效果偏好与键盘焦点。

第 23、24 条补充核对。模型供应商页的自定义编号仍在行内临时填写。改为选择下拉末项后打开弹窗，在当前配置页分供应商添加、选择、移除临时编号，预置型号不可更改。保留已保存值，只有显式保存才更新配置。弹窗操作不请求服务器，不接入真实模型、密钥或付费服务。使用模拟浏览器用例验证输入、删除、切换、取消与原有保存、权限流程，复测管理端。

MODIFY apps/admin-web/src/app/admin/model-providers/provider-panel.tsx
MODIFY apps/admin-web/src/app/admin/model-providers/providers.module.css
MODIFY apps/admin-web/test/model-providers-ui.test.mjs

本轮本地复测结果（2026-12-28）：用户端 65 项、管理端 21 项、补充流程与契约 54 项均通过。慢网视频、两种构建下的模型配置弹窗、三档宽度的资格按钮与键盘操作复测通过。根测试 1,278 项直接通过，15 项有条件跳过的测试在隔离数据库或已构建的网页中分别补测通过。生产站点只做匿名检查，六个已停用地址仍返回 404。基线和本地修复的区别见 artifacts/tx-dec28-verify33/evidence-37.json。未推送或部署。


#### TX-VERIFY33 · 小程序复核阶段记录（已结束）

按负责人要求对照 37 条复核网站与发布包并修复、复测。小程序基线 b858b8b4bef33c623eaa44dce25c4ec907cf1391。网站在独立工作树核对。使用合成班级和本机隔离服务。此次不操作生产数据、推送、上传或提审。

1. 第 23、24 条，复现工作日报、班级月度总结、孩子月报的自定义入口只能填写说明，先增加失败测试。
2. 在各表单保留内置值和原说明，增加下拉末项弹窗、添加、选择及删除。沿用 CUSTOM 和说明字段，按登录会话、机构、校区、表单及字段隔离内存中的自定义项，不保存凭据和儿童资料。无接口、权限、依赖或数据库变更。
3. 复查旧草稿，切换用户、校区，校验无效值及超长内容，运行小程序测试、类型检查、构建、微信模拟器和 iPhone 隔离复测。记录存放于工作区 artifacts/tx-dec28-verify33/。撤销本次精确差异即可回退。

本次小程序精确写集
- MODIFY `PLANS.md`
- MODIFY `docs/exec-plans/active/project-completion.md`
- MODIFY `apps/mini-program-taro/src/auth/invite-session.ts`
- MODIFY `apps/mini-program-taro/src/pages/staff/daily-report/index.tsx`
- MODIFY `apps/mini-program-taro/src/pages/staff/monthly/index.tsx`
- MODIFY `apps/mini-program-taro/src/pages/staff/child-monthly/index.tsx`
- MODIFY `apps/mini-program-taro/test/helpers/staff-monthly-page-harness.mjs`
- MODIFY `apps/mini-program-taro/test/helpers/child-monthly-page-harness.mjs`
- MODIFY `apps/mini-program-taro/test/staff-monthly-page.test.mjs`
- MODIFY `apps/mini-program-taro/test/invite-session.test.mjs`
- CREATE `apps/mini-program-taro/src/components/report-choices.tsx`
- CREATE `apps/mini-program-taro/src/components/report-choices.css`
- CREATE `apps/mini-program-taro/test/helpers/report-choice-host.mjs`

本轮本地复测结果（2026-12-28）：基线发布清单逐一匹配 236 个文件，真机验证 9 个公开页面和隔离项目中 42 个不同的业务页面。报表修复后类型检查、505 项测试、本地正式构建、微信模拟器及 iPhone 复测通过。真机检查 13 个原生下拉框和三类报表的新增、重开、删除选项与保存修改，补测异常考勤回执刷新、独立打卡卡片及家长不可见。证据见 artifacts/tx-dec28-verify33/evidence-37.json。未上传、提审或发布新版本。


### TX-QA33 · 2026-12-27 补测与条件发布

本地小程序 1.0.33 使用指导的源文件已变，补齐同一份手册中的登录、请假和到校登记说明。仅在小程序本地候选提交中同步，验证使用指导一致性和小程序全套测试。

MODIFY docs/user-guides/mini-program.md

负责人要求补齐 Notion 第 13、22、27 条及两个仓库级失败项，在 1.0.32 审核期间仅本地保留小程序 1.0.33。延续下方 TX-QA32 精确写集和同一隔离工作树，基线 d98388331ff334b2237c06f9b038d3a7d4f9812c。

1. 修复依赖方向检查与当前结构入口。现行检查核对完整准入包版本、锁文件、V42、冻结证据及公开教师边界。历史检查仅在原历史提交的隔离副本以原脚本重放，获准只读核验的 04、05 ZIP 不入库。
2. 仅用合成数据验证三角色消息、页面文案和摄像头接送，保留首次确认和重扫断言。新测试、隔离包和脱敏回执在所属工作区 artifacts/tx-dec27-qa33/，不进入部署。若发现产品问题，先在此追加精确文件。
3. 复核仓库测试、15 项发布矩阵、同一小程序产物与真机，全部通过才推送指定分支及部署既有网站后端。上线仅匿名只读复核。无新增迁移、权限、依赖或审核版本变更。回退保留既有发布版本和构建，按本次显式差异撤销。

MODIFY PLANS.md
MODIFY docs/exec-plans/active/project-completion.md
MODIFY package.json
MODIFY tests/contracts/package-boundaries.test.mjs
CREATE scripts/verify-workspace-structure.mjs

第 22 条二次扫描补充网页登录初始状态和请假用语，核对三端请假入口及登录状态，保留受邀注册流程。

MODIFY apps/user-web/src/local-synthetic/invite-session.ts
MODIFY packages/brand-assets/teacher-leaves.tsx
MODIFY apps/user-web/src/app/web/staff/attendance/page.page.tsx


第 22 条按页面和组件检查正式界面。去掉重复的授权范围说明、受邀账号引导及误用的合成数据提示，保留真实示例说明、必要的隐私提示和出错原因。清理仅属于已删除说明的样式。验证网站、Taro 编译产物、业务提示及使用指导。

MODIFY apps/admin-web/src/app/admin/binding-review/binding-review-panel.tsx
MODIFY apps/admin-web/src/app/admin/care-record-review/care-record-review-panel.tsx
MODIFY apps/admin-web/src/app/admin/leave-review/leave-review-panel.tsx
MODIFY apps/admin-web/src/app/admin/notice-review/notice-invite-client.ts
MODIFY apps/admin-web/src/app/admin/notice-review/notice-review-panel.tsx
MODIFY apps/user-web/src/app/web/login/page.page.tsx
MODIFY apps/user-web/src/app/web/parent/home/parent-home-panel.tsx
MODIFY apps/user-web/src/app/web/staff/leave/page.page.tsx
MODIFY apps/user-web/src/app/web/staff/pickup/staff-pickup-panel.tsx
MODIFY apps/mini-program-taro/src/auth/invite-session.ts
MODIFY apps/mini-program-taro/src/pages/auth/login/index.tsx
MODIFY apps/mini-program-taro/src/pages/account/index.tsx
MODIFY apps/mini-program-taro/src/pages/staff/health-report/index.tsx
MODIFY apps/mini-program-taro/src/pages/staff/leave/index.tsx
MODIFY apps/mini-program-taro/src/pages/staff/daily-report/index.tsx
MODIFY apps/mini-program-taro/src/pages/auth/login/index.css
MODIFY apps/mini-program-taro/src/pages/staff/leave/index.css
MODIFY apps/admin-web/src/app/admin-shell.css
MODIFY packages/contracts/src/mini-usage-guide.ts


第 13、22 条追加验证与最小修复。补测发现原发布教师调离后仍会看到原班通知状态，按现有通知服务班级范围收紧站内信息查询，不扩大账号权限。按业务已经记录的动作补齐创建校区、考勤纠错、任务等状态的对应中文提示，核实授权角色、同班和未关联范围，仅调整确证的问题。使用合成 PostgreSQL 复现事件、分页与权限边界，回归合同及集成测试。

MODIFY packages/contracts/src/operation-audit.ts
MODIFY packages/contracts/test/operation-audit.test.ts
MODIFY apps/api/src/modules/growth-trail/operation-inbox.ts
MODIFY apps/api/test/dec24-operation-inbox.integration.test.ts


### TX-QA32 · 2026-12-27 网站及 iPhone 复核

根据负责人要求，对照 d98388331ff334b2237c06f9b038d3a7d4f9812c 和审核中的 1.0.32 复核。线上只做匿名读取，业务写入仅使用本机隔离库与模拟班级。iPhone 已复现考勤冲突导致老师审批请假返回 409 但同版申请仍在待审列表，网页不能误报申请已变更。

1. 用老师网页控制器测试覆盖同版冲突、已重新提交和已移出待审三种情况，验证不自动重试。
2. 仅修正网页老师审核提示，复查网页测试、类型、构建及浏览器流程。保留现有服务端权限、考勤校验与小程序审核包。
3. 在既有 tx-dec24 独立工作树本地验证，测试产物留在所属工作区的 artifacts/tx-dec27-qa32/ 及原测试输出目录。无生产数据写入，无微信提审变更。回退仅移除此批差异。

MODIFY PLANS.md
MODIFY docs/exec-plans/active/project-completion.md
MODIFY apps/user-web/src/local-synthetic/leave-client.test.ts
MODIFY apps/user-web/src/local-synthetic/leave-client.ts

同一轮复核对照 Notion 第 18、22 条。补测机构管理员“不通过”及老师重读同一笔申请，统一网页审核说明和网站、小程序共用的结果标签。仅更改面向用户的名称，不改数据库取值、审批能力、历史记录、已上传的小程序包或服务器。复测两端网页、合成数据库、Taro 构建与隔离终端。

MODIFY tests/e2e/website-supply-workflow.spec.mjs
MODIFY apps/user-web/src/app/web/staff/supplies/supply-panel.tsx
MODIFY packages/contracts/src/supply-workflow.ts

全量测试复查第 5、9、21 条，旧断言仍期待“费用与流水”、遗漏老师与家长作业路径并要求提醒里显示“版本”。同步精确路径、顺序、文案断言，保留原权限和过期回执校验，不改登录或消息逻辑。

MODIFY apps/user-web/src/local-synthetic/invite-session.test.ts
MODIFY apps/user-web/src/local-synthetic/parent-notices.test.ts

本轮小程序增加 dec24-workflows.test.mjs 后，发布检查仍固定在 65 份测试。与 a086ade73 对比确认仅新增该文件，在保留精确数量校验及原必测项的同时要求新文件也存在。只改发布检查测试，不改发布命令、冻结校验或依赖。

MODIFY scripts/local-release-preflight.test.mjs

继续核查第 18、22 条，物资审核拒绝后，管理网站和小程序共用的操作记录仍把结果写作“登记缺货”。在上述物资跨角色测试补验同班同校区的操作记录，统一该项显示，不改事件名、存储及权限。复测网页和小程序，调试回执按实际平台分别记录。

MODIFY packages/contracts/src/operation-audit.ts

### TX-DEC24 · 12 月 24 日网站和小程序优化

需求来源 https://app.notion.com/p/440a6ddae8bd80d5a527eb0083d83005 。逐条验收原记录第 1 至 37 项。基线 a086ade734ebabd6e895e0e42198623758c25627。仅使用合成数据。已发布小程序 1.0.31，本轮全部验证通过后一起上传 1.0.32。

1. 核对原条目、适用角色及原有入口，在独立工作树中实现并记录写集。
2. 按角色验证操作、数据隔离、消息投递、文件、表单和历史兼容，复测网站、模拟器及 iPhone。
3. 发布前核对 Git、线上与微信版本。永久清理真实记录、新的生产迁移或权限独立核对负责人授权。


web
MODIFY apps/user-web/src/app/web/parent/home/page.page.tsx
MODIFY apps/user-web/src/app/web/parent/home/family-services.tsx
MODIFY apps/user-web/src/app/web/parent/home/parent-home-panel.tsx
MODIFY apps/user-web/src/app/web/parent/home/parent-home.module.css
MODIFY apps/user-web/src/app/web/parent/home/parent-notices-panel.tsx
MODIFY apps/user-web/src/app/web/parent/fees/page.page.tsx
MODIFY apps/user-web/src/app/web/parent/fees/parent-fees-panel.tsx
MODIFY apps/user-web/src/app/web/visitor/site-header.tsx
MODIFY apps/user-web/src/app/web/visitor/welcome-film.tsx
MODIFY apps/user-web/src/app/web/account/account-panel.tsx
MODIFY apps/user-web/src/app/web/directory-panel.tsx
MODIFY apps/user-web/src/app/web/site-inbox.tsx
MODIFY apps/admin-web/src/app/admin-site-inbox.tsx
MODIFY apps/user-web/src/app/web/staff/staff-navigation.tsx
MODIFY apps/user-web/src/app/web/staff/library-panel.tsx
MODIFY apps/user-web/src/app/web/staff/resources/page.page.tsx
MODIFY apps/user-web/src/app/web/staff/guides/page.page.tsx
MODIFY packages/brand-assets/website-navigation.tsx
MODIFY apps/admin-web/src/app/admin-routes.ts
MODIFY apps/user-web/src/app/select-tools.tsx
MODIFY apps/user-web/src/app/web/parent/leave/leave-panel.tsx
MODIFY apps/user-web/src/app/web/staff/attendance/attendance-panel.tsx
MODIFY apps/user-web/src/app/web/staff/attendance/attendance.module.css
MODIFY apps/user-web/src/app/web/staff/supplies/supply-panel.tsx
MODIFY apps/user-web/src/app/web/staff/supplies/supply-choices.tsx
MODIFY apps/user-web/src/app/web/staff/workbench/notice-author-panel.tsx
MODIFY apps/admin-web/src/app/admin/teacher-attendance/attendance-panel.tsx
MODIFY apps/admin-web/src/app/admin/teacher-attendance/attendance-rules.tsx
MODIFY apps/admin-web/src/app/admin/supply-request-review/supply-request-review-panel.tsx
MODIFY apps/admin-web/src/app/admin/staff-daily-review/staff-daily-review-panel.tsx
MODIFY apps/admin-web/src/app/admin/staff-credentials/persistent-staff-credentials-panel.tsx
MODIFY apps/admin-web/src/app/admin/content/campus-files-panel.tsx
MODIFY apps/admin-web/src/app/admin/staff-library-panel.tsx
MODIFY apps/admin-web/src/app/admin/resources/page.page.tsx
MODIFY apps/admin-web/src/app/admin/guides/page.page.tsx
MODIFY apps/admin-web/src/app/admin/staff-operations/page.page.tsx
MODIFY apps/admin-web/src/app/admin/consent-review/page.page.tsx
MODIFY apps/admin-web/src/app/admin/privacy-requests/page.page.tsx
MODIFY apps/admin-web/src/app/admin/learning/page.page.tsx
MODIFY apps/admin-web/src/app/admin/learning-safety/page.page.tsx
MODIFY apps/admin-web/src/app/admin/health-incident-review/page.page.tsx
CREATE apps/user-web/src/app/web/operation-messages.tsx
MODIFY apps/user-web/src/app/api-local/[...path]/handler.ts
MODIFY apps/user-web/src/app/api-local/growth-trail-proxy.ts
MODIFY apps/admin-web/src/app/api/admin/[...path]/handler.ts
MODIFY packages/brand-assets/website-supply-proxy.ts
MODIFY packages/brand-assets/website-directory-proxy.ts
MODIFY apps/user-web/src/local-synthetic/leave-client.ts
MODIFY apps/admin-web/src/app/admin/audit-logs/persistent-audit-panel.tsx
MODIFY apps/admin-web/src/app/admin/binding-review/binding-review-panel.tsx
MODIFY apps/admin-web/src/app/admin/care-record-review/care-record-review-panel.tsx
MODIFY apps/admin-web/src/app/admin/child-monthly-review/child-monthly-review-panel.tsx
MODIFY apps/admin-web/src/app/admin/consent-review/campus-consent-panel.tsx
MODIFY apps/admin-web/src/app/admin/consent-review/consent-review-panel.tsx
MODIFY apps/admin-web/src/app/admin/content/content-panel.tsx
MODIFY apps/admin-web/src/app/admin/content/gallery-panel.tsx
MODIFY apps/admin-web/src/app/admin/content/links-panel.tsx
MODIFY apps/admin-web/src/app/admin/fees/fees-panel.tsx
MODIFY apps/admin-web/src/app/admin/files/files-panel.tsx
MODIFY apps/admin-web/src/app/admin/guides/guides-panel.tsx
MODIFY apps/admin-web/src/app/admin/health-incident-review/health-incident-review-panel.tsx
MODIFY apps/admin-web/src/app/admin/home-content/campus-introduction-panel.tsx
MODIFY apps/admin-web/src/app/admin/home-content/home-content-panel.tsx
MODIFY apps/admin-web/src/app/admin/meals/meals-panel.tsx
MODIFY apps/admin-web/src/app/admin/monthly-feedback-review/monthly-feedback-review-panel.tsx
MODIFY apps/admin-web/src/app/admin/notice-review/notice-review-panel.tsx
MODIFY apps/admin-web/src/app/admin/pickup-review/pickup-review-panel.tsx
MODIFY apps/admin-web/src/app/admin/platform-operations/persistent-platform-panel.tsx
MODIFY apps/admin-web/src/app/admin/platform-operations/platform-operations-panel.tsx
MODIFY apps/admin-web/src/app/admin/privacy-requests/campus-privacy-panel.tsx
MODIFY apps/admin-web/src/app/admin/public-teachers/public-teachers-panel.tsx
MODIFY apps/admin-web/src/app/admin/resources/resources-panel.tsx
MODIFY apps/admin-web/src/app/admin/staff-credentials/staff-credentials-panel.tsx
MODIFY apps/admin-web/src/app/admin/staff-operations/campus-staff-operations-panel.tsx
MODIFY apps/admin-web/src/app/admin/statistics/campus-statistics-panel.tsx
MODIFY apps/admin-web/src/app/admin/statistics/statistics-panel.tsx
MODIFY apps/user-web/src/app/web/community-panel.tsx
MODIFY apps/user-web/src/app/web/login/login-panel.tsx
MODIFY apps/user-web/src/app/web/parent/binding/parent-binding-panel.tsx
MODIFY apps/user-web/src/app/web/parent/monthly/parent-monthly-panel.tsx
MODIFY apps/user-web/src/app/web/staff/binding/staff-binding-panel.tsx
MODIFY apps/user-web/src/app/web/staff/care/staff-care-panel.tsx
MODIFY apps/user-web/src/app/web/staff/child-monthly/page.page.tsx
MODIFY apps/user-web/src/app/web/staff/child-monthly/staff-child-monthly-panel.tsx
MODIFY apps/user-web/src/app/web/staff/daily/staff-daily-panel.tsx
MODIFY apps/user-web/src/app/web/staff/monthly/page.page.tsx
MODIFY apps/user-web/src/app/web/staff/monthly/staff-monthly-panel.tsx
MODIFY apps/user-web/src/app/web/staff/pickup/page.page.tsx
MODIFY apps/admin-web/src/app/layout.page.tsx
MODIFY apps/user-web/src/app/layout.page.tsx
MODIFY packages/brand-assets/website-campus-proxy.ts
MODIFY apps/user-web/src/app/web/staff/pickup/staff-pickup-panel.tsx
MODIFY tests/e2e/campus-directory.spec.mjs
MODIFY tests/e2e/teacher-attendance.spec.mjs
MODIFY tests/e2e/user-web-next-staff-library.spec.mjs
MODIFY tests/e2e/user-web-next-parent-staff-leave.spec.mjs
MODIFY tests/e2e/user-web-next-visitor-public.spec.mjs
MODIFY tests/e2e/website-supply-workflow.spec.mjs
MODIFY tests/e2e/website-operation-audit.spec.mjs
MODIFY tests/e2e/website-role-navigation.spec.mjs
MODIFY tests/e2e/website-staff-credentials.spec.mjs
MODIFY tests/e2e/user-web-next-care-review-parent-confirmation.spec.mjs
MODIFY tests/e2e/user-web-next-parent-fees-invite.spec.mjs
MODIFY tests/e2e/user-web-next-parent-fees-monthly.spec.mjs
MODIFY tests/e2e/user-web-next-staff-daily.spec.mjs
MODIFY tests/e2e/website-contact-inbox.spec.mjs
MODIFY tests/e2e/growth-trail.spec.mjs
MODIFY tests/e2e/organization-licensing-browser.spec.mjs
MODIFY tests/e2e/website-community.spec.mjs
MODIFY apps/admin-web/test/admin-navigation.test.mjs
MODIFY apps/admin-web/test/supply-proxy.test.mjs
MODIFY apps/admin-web/src/app/admin/workbench/queue-summary.ts
MODIFY apps/admin-web/test/workbench-summary.test.mjs
MODIFY apps/admin-web/test/notion-campus-workspace.test.mjs
MODIFY apps/admin-web/test/next-admin-shell-browser.mjs
MODIFY apps/admin-web/src/app/admin/care-record-review/care-record-client.ts
MODIFY apps/admin-web/src/app/admin/child-monthly-review/child-monthly-review-client.ts
MODIFY apps/admin-web/src/app/admin/monthly-feedback-review/monthly-feedback-review-client.ts
MODIFY apps/admin-web/src/app/admin/notice-review/notice-invite-client.ts
MODIFY apps/admin-web/src/app/admin/staff-daily-review/staff-daily-review-client.ts
MODIFY apps/admin-web/src/app/admin/staff-tasks/staff-tasks-client.ts
MODIFY apps/user-web/src/local-synthetic/care-record-client.ts
MODIFY apps/user-web/src/local-synthetic/invite-session.ts
MODIFY apps/user-web/src/local-synthetic/monthly-feedback-client.ts
MODIFY apps/user-web/src/local-synthetic/parent-care-invite-client.ts
MODIFY apps/user-web/src/local-synthetic/parent-health-invite-client.ts
MODIFY apps/user-web/src/local-synthetic/parent-notices-invite-client.ts
MODIFY apps/user-web/src/local-synthetic/parent-notices.ts
MODIFY apps/user-web/src/local-synthetic/task-assignment.ts
MODIFY apps/user-web/src/local-synthetic/monthly-feedback.ts
MODIFY apps/admin-web/src/app/admin/login/login-panel.tsx
MODIFY apps/admin-web/test/managed-account-edit-browser.mjs
MODIFY apps/admin-web/test/next-admin-care-record-browser.mjs
MODIFY apps/admin-web/test/next-admin-resources-browser.mjs
MODIFY apps/admin-web/test/resource-library.test.mjs
MODIFY tests/e2e/user-web-next-visitor.spec.mjs
MODIFY tests/e2e/website-campus-statistics.spec.mjs
MODIFY tests/e2e/website-pickup-exception.spec.mjs
CREATE apps/user-web/src/app/web/staff/published-file-preview.tsx
CREATE apps/user-web/src/app/web/staff/office-preview.ts
CREATE apps/user-web/test/office-preview.test.mjs
MODIFY apps/admin-web/src/app/admin/activities/activities-panel.tsx
MODIFY apps/user-web/src/pages/parent-consent.ts
MODIFY tests/e2e/user-web-next-parent-binding-invite.spec.mjs
MODIFY tests/e2e/user-web-next-staff-monthly-invite.spec.mjs
MODIFY apps/admin-web/src/app/admin/child-monthly-review/page.page.tsx
MODIFY apps/admin-web/src/app/admin/leave-review/leave-review-panel.tsx
MODIFY apps/admin-web/src/app/admin/monthly-feedback-review/page.page.tsx
MODIFY apps/admin-web/src/app/admin/staff-daily-review/page.page.tsx
MODIFY apps/admin-web/src/app/admin/staff-tasks/page.page.tsx
MODIFY apps/user-web/src/app/web/parent/binding/page.page.tsx
MODIFY apps/user-web/src/app/web/parent/pickup/page.page.tsx
MODIFY apps/user-web/src/app/web/parent/pickup/parent-pickup-panel.tsx
MODIFY apps/user-web/src/app/web/parent/learning/learning-panel.tsx
MODIFY apps/user-web/src/app/web/parent/home/parent-health-panel.tsx
MODIFY apps/user-web/src/app/web/staff/daily/page.page.tsx
MODIFY apps/user-web/src/app/web/staff/care-review/staff-care-review-panel.tsx
MODIFY apps/user-web/src/app/web/staff/care/page.page.tsx
MODIFY apps/user-web/src/app/web/staff/workbench/page.page.tsx
MODIFY apps/user-web/src/app/web/staff/workbench/staff-workbench-panel.tsx
MODIFY apps/user-web/src/app/web/staff/leave/page.page.tsx
MODIFY apps/user-web/src/local-synthetic/invite-staff-care-client.ts
MODIFY apps/user-web/src/local-synthetic/invite-staff-child-monthly-client.ts
MODIFY apps/user-web/src/local-synthetic/invite-staff-daily-client.ts
MODIFY apps/user-web/src/local-synthetic/invite-staff-monthly-client.ts
MODIFY apps/user-web/src/local-synthetic/invite-staff-task-client.ts
MODIFY apps/user-web/src/local-synthetic/parent-fees-invite-client.ts
MODIFY apps/user-web/src/local-synthetic/parent-learning-invite-client.ts
MODIFY apps/user-web/src/local-synthetic/parent-monthly-invite-client.ts
MODIFY apps/user-web/src/local-synthetic/parent-pickup.ts
MODIFY apps/user-web/src/local-synthetic/staff-binding-client.ts
MODIFY apps/user-web/src/local-synthetic/invite-staff-daily-client.test.ts

mini
CREATE apps/mini-program-taro/src/library/index.tsx
CREATE apps/mini-program-taro/src/library/index.config.ts
CREATE apps/mini-program-taro/src/library/index.css
CREATE apps/mini-program-taro/src/components/operation-inbox.tsx
CREATE apps/mini-program-taro/src/components/custom-choice-picker.tsx
CREATE apps/mini-program-taro/test/dec24-workflows.test.mjs
MODIFY apps/mini-program-taro/src/app.config.ts
MODIFY apps/mini-program-taro/src/components/staff-menu.ts
MODIFY apps/mini-program-taro/src/components/supply-panel.tsx
MODIFY apps/mini-program-taro/src/components/supply-panel.css
MODIFY apps/mini-program-taro/src/pages/parent/home/index.tsx
MODIFY apps/mini-program-taro/src/pages/parent/notices/index.tsx
MODIFY apps/mini-program-taro/src/pages/parent/notices/index.config.ts
MODIFY apps/mini-program-taro/src/pages/staff/workbench/index.tsx
MODIFY apps/mini-program-taro/src/pages/staff/leave/index.tsx
MODIFY apps/mini-program-taro/src/leave/leave-requests.ts
MODIFY apps/mini-program-taro/src/pages/staff/attendance/index.tsx
MODIFY apps/mini-program-taro/src/pages/staff/attendance/index.css
MODIFY apps/mini-program-taro/src/community/panel.tsx
MODIFY apps/mini-program-taro/src/pages/admin/operations/index.tsx
MODIFY apps/mini-program-taro/src/pages/admin/audit/index.tsx
MODIFY apps/mini-program-taro/src/pages/admin/staff-credentials/index.tsx
MODIFY apps/mini-program-taro/src/pages/admin/statistics/index.tsx
MODIFY apps/mini-program-taro/src/pages/parent/learning/index.tsx
MODIFY apps/mini-program-taro/src/pages/staff/monthly/index.tsx
MODIFY apps/mini-program-taro/src/pages/staff/child-monthly/index.tsx
MODIFY apps/mini-program-taro/src/pages/parent/child-monthly/index.tsx
MODIFY apps/mini-program-taro/src/pages/parent/health-notices/index.tsx
MODIFY apps/mini-program-taro/src/pages/auth/login/index.tsx
MODIFY apps/mini-program-taro/src/auth/invite-session.ts
MODIFY apps/mini-program-taro/src/directory/classes.tsx
MODIFY apps/mini-program-taro/src/operations/campus-operations.ts
MODIFY apps/mini-program-taro/src/learning/parent-learning-sessions.ts
MODIFY apps/mini-program-taro/src/binding/staff-binding-review.ts
MODIFY apps/mini-program-taro/src/care-record/care-record.ts
MODIFY apps/mini-program-taro/src/staff-daily/staff-daily.ts
MODIFY apps/mini-program-taro/src/pickup/parent-pickup.ts
MODIFY apps/mini-program-taro/src/pages/staff/daily-report/index.tsx
MODIFY apps/mini-program-taro/src/supplies/supply-workflow.ts
MODIFY apps/mini-program-taro/src/auth/runtime-session.ts
MODIFY apps/mini-program-taro/src/pages/staff/pickup/index.tsx
MODIFY apps/mini-program-taro/src/pages/admin/campus-files/index.tsx
MODIFY apps/mini-program-taro/test/child-monthly-pages.test.mjs
MODIFY apps/mini-program-taro/test/home-header-navigation.test.mjs
MODIFY apps/mini-program-taro/test/parent-notices-page.test.mjs
MODIFY apps/mini-program-taro/test/parent-fixed-pickers.test.mjs
MODIFY apps/mini-program-taro/test/staff-binding-review.test.mjs
MODIFY apps/mini-program-taro/test/supply-workflow.test.mjs
MODIFY apps/mini-program-taro/test/invite-session.test.mjs
MODIFY apps/mini-program-taro/test/staff-workbench-pages.test.mjs
MODIFY apps/mini-program-taro/test/leave-pages.test.mjs
MODIFY apps/mini-program-taro/test/pickup-pages.test.mjs
MODIFY apps/mini-program-taro/test/community-photo-picker.test.mjs
MODIFY apps/mini-program-taro/test/mini-experience.test.mjs
MODIFY apps/mini-program-taro/test/staff-monthly-page.test.mjs
MODIFY apps/mini-program-taro/test/staff-menu.test.mjs
MODIFY apps/mini-program-taro/src/pages/auth/login/index.css

api
MODIFY packages/contracts/src/campus-directory.ts
MODIFY packages/contracts/test/campus-directory.test.ts
MODIFY apps/api/src/modules/directory/prisma-campus-directory.ts
MODIFY apps/api/src/nest/campus-directory.module.ts
MODIFY apps/api/test/campus-directory.integration.test.ts
MODIFY packages/contracts/src/supply-workflow.ts
MODIFY packages/contracts/test/supply-workflow.test.ts
MODIFY apps/api/src/modules/supplies/prisma-supply-request.service.ts
MODIFY apps/api/src/nest/supply-request.controller.ts
MODIFY apps/api/test/prisma-supply-request.integration.test.ts
CREATE apps/api/prisma/migrations/202612260001_supply_purchase_amount/migration.sql
CREATE docs/operations/supply-purchase-amount-privileges.sql
MODIFY apps/api/src/modules/leave/prisma-leave.service.ts
MODIFY apps/api/src/nest/leave.controller.ts
MODIFY apps/api/test/prisma-leave.integration.test.ts
MODIFY apps/api/src/modules/teacher-attendance/service.ts
MODIFY apps/api/test/teacher-attendance.test.ts
MODIFY apps/api/src/modules/pickup/prisma-parent-pickup.service.ts
MODIFY apps/api/test/prisma-parent-pickup.integration.test.ts
MODIFY packages/contracts/src/growth-trail.ts
MODIFY apps/api/src/modules/growth-trail/prisma-growth-trail.service.ts
MODIFY packages/contracts/test/growth-trail.test.ts
MODIFY apps/api/src/modules/staff-library/operations.ts
MODIFY apps/api/src/modules/staff-library/prisma-staff-library.ts
MODIFY apps/api/src/nest/staff-library.controller.ts
MODIFY apps/api/src/modules/campus-content/prisma-campus-files.service.ts
MODIFY apps/api/test/staff-library.storage.test.ts
MODIFY apps/api/test/staff-library.routes.test.ts
MODIFY docs/operations/trial-mini-api.nginx.conf
MODIFY scripts/staff-mini-gateway.test.mjs
MODIFY scripts/campus-file-gateway.mjs
MODIFY scripts/campus-file-gateway.test.mjs
CREATE apps/api/src/modules/growth-trail/operation-inbox.ts
CREATE apps/api/test/dec24-operation-inbox.integration.test.ts
CREATE apps/api/prisma/migrations/202612260002_published_campus_files/migration.sql
CREATE docs/operations/published-campus-files-privileges.sql
MODIFY packages/contracts/src/campus-files.ts
MODIFY apps/api/src/nest/campus-content.module.ts
MODIFY packages/contracts/src/growth-trail-client.ts
MODIFY apps/api/src/modules/audit/prisma-operation-audit.service.ts
MODIFY scripts/web-campus-gateway.mjs
MODIFY docs/operations/trial-web-backend.nginx.conf
MODIFY apps/api/src/nest/growth-trail.module.ts
MODIFY apps/api/src/modules/growth-trail/access.ts
MODIFY apps/api/test/growth-trail.integration.test.ts
CREATE apps/api/prisma/migrations/202612260004_operational_message_events/migration.sql
CREATE docs/operations/operational-message-privileges.sql
MODIFY apps/api/src/local-synthetic/staff-daily.service.ts
MODIFY apps/api/test/local-synthetic-staff-daily.test.ts
MODIFY apps/api/src/local-synthetic/repository.ts

integration
MODIFY PLANS.md
MODIFY docs/exec-plans/active/project-completion.md
MODIFY packages/contracts/src/website-usage-guide.ts
MODIFY packages/contracts/src/mini-usage-guide.ts
MODIFY docs/user-guides/website.md
MODIFY docs/user-guides/mini-program.md
MODIFY apps/mini-program-taro/test/usage-guide.test.mjs
CREATE scripts/maintenance/workbench-record-retention.sql
CREATE docs/operations/workbench-record-retention.md
CREATE scripts/maintenance/test-workbench-record-retention.mjs
MODIFY packages/contracts/src/website-role.ts
CREATE apps/api/prisma/migrations/202612260003_workbench_retention/migration.sql
MODIFY apps/api/src/modules/directory/campus-points.ts
CREATE docs/operations/workbench-record-retention-privileges.sql
CREATE docs/operations/student-care-record-retention.service
CREATE docs/operations/student-care-record-retention.timer
MODIFY packages/contracts/src/usage-guide.ts
CREATE scripts/maintenance/run-workbench-record-retention.py
CREATE apps/api/test/support/disposable-workbench-database.ts
MODIFY apps/api/test/prisma-guardian-binding.integration.test.ts
MODIFY apps/api/test/prisma-care-record.integration.test.ts
MODIFY packages/brand-assets/website-campus-content-proxy.ts
MODIFY packages/brand-assets/website-campus-governance-proxy.ts

<!-- TX-DEC24-END -->

### TX-HOMEWORK32 · 班级作业与家长小程序首页

负责人要求老师在网站或小程序选班、编辑、确认发布作业，家长从两端查看已授权班级的日期与内容。复用成长轨迹编辑器、附件和班级校验。作业单独显示，使用单向发布。家长小程序导航集中到顶部，孩子资料与学习摘要独立。网页与小程序暂停家长学习设置和固定练习。两端日报的刷新移至标题右侧。

1. 验证成长轨迹与作业分离、二次确认、家长绑定、跨班和跨机构隔离、编辑删除、附件以及旧客户端兼容。
2. 用隔离数据复核网站与同包小程序的导航、日期、学习入口和老师发布到家长阅读流程。按发布矩阵核对构建。
3. 按实际变更和审核状态发布。生产迁移追加记录类型字段，由现有运行账号写入；生产库变更等待负责人批准。证据目录 artifacts/tx-homework32/。

基线 297594c5ec681502af3ede06393a57ae7482bb84，本轮计划写集 SHA-256 88406f27f851323f00bf687fc548864efce6b29a932ac07d08de5bf2d0cf518d。

MODIFY PLANS.md
MODIFY apps/api/src/modules/growth-trail/access.ts
MODIFY apps/api/src/modules/growth-trail/media.ts
MODIFY apps/api/src/modules/growth-trail/prisma-growth-trail.service.ts
MODIFY apps/api/src/nest/api-tokens.ts
MODIFY apps/api/src/nest/parent-learning-session.controller.ts
MODIFY apps/api/src/nest/parent-learning-session.module.ts
MODIFY apps/api/src/nest/parent-learning.controller.ts
MODIFY apps/api/src/nest/parent-learning.module.ts
MODIFY apps/api/src/nest/production-api-options.ts
MODIFY apps/api/test/growth-trail.integration.test.ts
MODIFY apps/api/test/parent-learning-session.controller.test.ts
MODIFY apps/api/test/parent-learning.controller.test.ts
MODIFY apps/mini-program-taro/src/app.config.ts
MODIFY apps/mini-program-taro/src/auth/runtime-session.ts
MODIFY apps/mini-program-taro/src/components/staff-menu.ts
MODIFY apps/mini-program-taro/src/pages/account/index.tsx
MODIFY apps/mini-program-taro/src/pages/parent/binding/index.tsx
MODIFY apps/mini-program-taro/src/pages/parent/care-record/index.tsx
MODIFY apps/mini-program-taro/src/pages/parent/child-monthly/index.tsx
MODIFY apps/mini-program-taro/src/pages/parent/fees/index.tsx
MODIFY apps/mini-program-taro/src/pages/parent/home/index.css
MODIFY apps/mini-program-taro/src/pages/parent/home/index.tsx
MODIFY apps/mini-program-taro/src/pages/parent/notices/index.tsx
MODIFY apps/mini-program-taro/src/pages/parent/pickup/index.tsx
MODIFY apps/mini-program-taro/src/pages/staff/daily-report/index.css
MODIFY apps/mini-program-taro/src/pages/staff/daily-report/index.tsx
MODIFY apps/mini-program-taro/src/trail/editor.tsx
MODIFY apps/mini-program-taro/src/trail/index.tsx
MODIFY apps/mini-program-taro/src/trail/publication.ts
MODIFY apps/mini-program-taro/src/trail/reader.tsx
MODIFY apps/mini-program-taro/test/action-styles.test.mjs
MODIFY apps/mini-program-taro/test/growth-trail.test.mjs
MODIFY apps/mini-program-taro/test/health-incident-pages.test.mjs
MODIFY apps/mini-program-taro/test/home-header-navigation.test.mjs
MODIFY apps/mini-program-taro/test/mini-experience.test.mjs
MODIFY apps/mini-program-taro/test/organization-pages.test.mjs
MODIFY apps/mini-program-taro/test/parent-fee-page.test.mjs
MODIFY apps/mini-program-taro/test/parent-fixed-pickers.test.mjs
MODIFY apps/mini-program-taro/test/parent-learning-pages.test.mjs
MODIFY apps/mini-program-taro/test/parent-learning-session-page.test.mjs
MODIFY apps/mini-program-taro/test/parent-notices-page.test.mjs
MODIFY apps/mini-program-taro/test/staff-monthly-page.test.mjs
MODIFY apps/user-web/src/app/web/growth-trail/trail-dom.ts
MODIFY apps/user-web/src/app/web/growth-trail/trail-editor.tsx
MODIFY apps/user-web/src/app/web/growth-trail/trail-panel.tsx
MODIFY apps/user-web/src/app/web/parent/home/family-services.tsx
MODIFY apps/user-web/src/app/web/parent/learning/learning-panel.tsx
MODIFY apps/user-web/src/app/web/parent/learning/page.page.tsx
MODIFY apps/user-web/src/app/web/parent/practice/page.page.tsx
MODIFY apps/user-web/src/app/web/staff/daily/page.page.tsx
MODIFY apps/user-web/src/app/web/staff/daily/staff-daily-panel.tsx
MODIFY apps/user-web/src/app/web/staff/daily/staff-daily.module.css
MODIFY apps/user-web/src/app/web/staff/staff-navigation.tsx
MODIFY apps/user-web/src/app/web/visitor/site-header.tsx
MODIFY docs/exec-plans/active/project-completion.md
MODIFY docs/operations/growth-trail-privileges.sql
MODIFY docs/user-guides/mini-program.md
MODIFY docs/user-guides/website.md
MODIFY packages/contracts/src/growth-trail-client.ts
MODIFY packages/contracts/src/growth-trail.ts
MODIFY packages/contracts/src/mini-usage-guide.ts
MODIFY packages/contracts/src/website-role.ts
MODIFY packages/contracts/src/website-usage-guide.ts
MODIFY tests/e2e/growth-trail.spec.mjs
MODIFY tests/e2e/user-web-next-care-review-parent-confirmation.spec.mjs
MODIFY tests/e2e/user-web-next-parent-learning.spec.mjs
CREATE apps/api/prisma/migrations/202612220001_class_homework/migration.sql
CREATE apps/mini-program-taro/src/pages/parent/children/index.config.ts
CREATE apps/mini-program-taro/src/pages/parent/children/index.tsx
CREATE apps/mini-program-taro/src/pages/parent/learning-summary/index.config.ts
CREATE apps/mini-program-taro/src/pages/parent/learning-summary/index.tsx
CREATE apps/mini-program-taro/src/trail/board-page.tsx
CREATE apps/mini-program-taro/src/trail/homework.config.ts
CREATE apps/mini-program-taro/src/trail/homework.tsx
CREATE apps/user-web/src/app/web/parent/homework/page.page.tsx
CREATE apps/user-web/src/app/web/staff/homework/page.page.tsx

### TX-RETIRE31 · 移除家长自助评价

负责人根据微信审核反馈要求同步移除网站与小程序家长的「我的评价」。本次以 a8f4723caad9910bfd823553faed94910e8341ca 为基线，写集 SHA-256 为 9ffcf8634338c00817817372292b8b9ced68d714b8309566fc659c6d07882877。

1. 移除家长入口、使用指导和自助评价界面。旧网址回到家长首页，小程序取消该页面。网关转发与现有数据结构沿用，停用家长评价的读取、提交、修改和撤回接口。
2. 用隔离资料验证旧入口与旧客户端请求，管理员继续处理历史评价并可撤下公开展示。原有成长轨迹保留。复测两个端的导航、角色边界、网站浏览流程与小程序构建。
3. 核对构建与测试回执。沿用实际功能填写版本变更，发布按已有授权和平台审核流程执行。证据在 artifacts/tx-retire31/。

MODIFY PLANS.md
MODIFY docs/exec-plans/active/project-completion.md
MODIFY apps/api/src/nest/website-community.module.ts
MODIFY apps/api/test/website-community.test.ts
MODIFY apps/api/test/website-community.integration.test.ts
MODIFY apps/mini-program-taro/src/app.config.ts
MODIFY apps/mini-program-taro/src/community/panel.tsx
MODIFY apps/mini-program-taro/src/pages/admin/community/index.tsx
MODIFY apps/mini-program-taro/src/pages/parent/home/index.tsx
MODIFY apps/mini-program-taro/test/community-photo-picker.test.mjs
MODIFY apps/mini-program-taro/test/staff-monthly-page.test.mjs
MODIFY apps/user-web/src/app/web/community-panel.tsx
MODIFY apps/user-web/src/app/web/parent/home/family-services.tsx
MODIFY apps/user-web/src/app/web/parent/reviews/page.page.tsx
MODIFY apps/user-web/src/app/web/visitor/site-header.tsx
MODIFY apps/user-web/src/local-synthetic/invite-session.test.ts
MODIFY apps/user-web/test/website-community-proxy.test.mjs
MODIFY packages/brand-assets/website-community-proxy.ts
MODIFY packages/brand-assets/web-interface.css
MODIFY packages/contracts/src/mini-usage-guide.ts
MODIFY packages/contracts/src/website-community.ts
MODIFY packages/contracts/src/website-role.ts
MODIFY packages/contracts/src/website-usage-guide.ts
MODIFY packages/contracts/test/website-community.test.ts
MODIFY tests/e2e/user-web-next-care-review-parent-confirmation.spec.mjs
MODIFY tests/e2e/website-community.spec.mjs
MODIFY docs/user-guides/website.md
MODIFY docs/user-guides/mini-program.md
MODIFY apps/mini-program-taro/test/action-styles.test.mjs
DELETE apps/mini-program-taro/src/pages/parent/reviews/index.config.ts
DELETE apps/mini-program-taro/src/pages/parent/reviews/index.tsx
DELETE apps/user-web/src/app/web/parent/reviews/review-panel.tsx

### TX-PRIVATE31 · 小程序班级笔记单向发布

负责人确认个人主体继续使用，保留老师发布、家长阅读与独立家长评价，仅取消小程序今日成长轨迹的分享和互动。基线 61325350370d5fd982237e6fb683004bc12b12bd，写集 SHA-256 403544b7db65effe2a05347cf27b326abd660a05acf54e4c0cb97058a1f241af。本轮小程序在独立工作树实施。网站与服务端继续提供原功能。既有数据不变，不开新服务、不改数据库和网关。

1. 移除笔记分享、点赞、评论、回复和互动提醒。发布消息、附件、编辑、删除、权限校验和安全举报保留。新旧入口行为一致。
2. 用模拟资料验证角色边界、消息翻页、旧链接和附件。复用同基线网站与后端验证，重跑小程序测试、类型、构建、产物及微信开发者工具检查。
3. 核对应用及新旧包，按实质调整重新上传 1.0.31 并申请审核。说明受邀班级发布与家长评价仍保留。不改主体、不撤审、不直接发布。证据在 artifacts/tx-private31/，通过或驳回以微信为准。

MODIFY PLANS.md
MODIFY docs/exec-plans/active/project-completion.md
MODIFY apps/mini-program-taro/src/components/trail-inbox.tsx
MODIFY apps/mini-program-taro/src/trail/index.config.ts
MODIFY apps/mini-program-taro/src/trail/index.css
MODIFY apps/mini-program-taro/src/trail/index.tsx
MODIFY apps/mini-program-taro/src/trail/reader.tsx
MODIFY apps/mini-program-taro/test/growth-trail.test.mjs
MODIFY apps/mini-program-taro/test/home-header-navigation.test.mjs
CREATE apps/mini-program-taro/src/trail/publication.ts
DELETE apps/mini-program-taro/src/trail/icons.tsx

### TX-MODELS · 跨机构会话回归样本

上次检查点 f7273b41425b5ad0bb5000268decb039536ce670。累计写集不变，SHA-256 b5b743b6889d4f9f9fcf1e0c84a88409e3503e885f51874ccefe4235c0ccc1a7。本次仅调整回归样本，产品文件与原授权范围不变。测试机与模拟数据库相差约 983 毫秒，直接批量写入的旧设备登录时间落在权限变更后，已在独立模拟库复现。改用与线上相同的会话创建和机构选择路径建立旧设备，保留旧权限拒绝、新登录和其他机构可用的全部断言。复核部署产物、回归矩阵和发布后检查，证据在 artifacts/tx-models22f/。

CREATE 无新增受跟踪文件
MODIFY PLANS.md
MODIFY docs/exec-plans/active/project-completion.md
MODIFY apps/api/test/managed-account-edit.integration.test.ts

### TX-MODELS · 发布复核追加物资与成长记录验证

检查点 0bdcb5f011a8009fca089281abf3597fd74d10d2。基线 9514adce4b3a095ef9ccdf2f366480ac98b23b21。累计写集 SHA-256 b5b743b6889d4f9f9fcf1e0c84a88409e3503e885f51874ccefe4235c0ccc1a7。负责人要求对复核发现的问题修复并复测。

1. 模拟库复现物资申请提交时违反更新时间约束。编辑和流转保证更新时间不会早于上一版，不调整审批、权限或数据库约束。使用模拟数据验证数据库时间回拨。
2. 成长记录跨角色验证补齐测试服务中漏接的家长通知、健康记录接口，明确等候两个成功响应和表单定位完成。保留所有原断言。重验发布门禁、同包微信工具、隔离流程与 Linux 产物，部署后复核。前述发布边界不变，附加证据在 artifacts/tx-models22v/。

CREATE 无新增受跟踪文件
MODIFY PLANS.md
MODIFY docs/exec-plans/active/project-completion.md
MODIFY apps/api/src/modules/supplies/prisma-supply-request.service.ts
MODIFY apps/api/test/prisma-supply-request.integration.test.ts
MODIFY tests/e2e/user-web-next-care-review-parent-confirmation.spec.mjs

### TX-MODELS · 网站发布及登录时间复测

负责人要求推送部署本轮优化并全面复核，问题修复后复测。基线 9514adce4b3a095ef9ccdf2f366480ac98b23b21，本地模型配置检查点 0f20e61bc8df510e24b82be5e2f5d13412fae130。累计写集 SHA-256 167746cab15b664315df15c958ab1d3eb16b596d84b93512921f94f216808fb1。

1. 独立模拟库已复现数据库时钟快约 44 毫秒时，应用端填入的登录时间早于权限恢复。使用会话表已有的数据库时间默认值，在登录存储和机构切换两层验证。保留原失效规则、过期时间、其他机构及权限隔离。
2. 在新候选上验证本地发布矩阵、数据库、模型配置、同包开发者工具和 Linux 包。推送既有分支，部署原网站与配套后端。核对回退版本，复查线上匿名入口和资源、隔离三角色流程与密码核对。无数据库迁移、业务权限或网关规则变更，无真实账号或模型调用，不上传小程序。证据在 artifacts/tx-models22/ 与 artifacts/tx-models22r/。

CREATE 无新增受跟踪文件
MODIFY PLANS.md
MODIFY docs/exec-plans/active/project-completion.md
MODIFY apps/api/src/nest/prisma-invite-session.store.ts
MODIFY apps/api/test/local-synthetic-prisma-invite-auth-session.test.ts
MODIFY apps/api/test/organization-licensing.test.ts
MODIFY apps/api/test/managed-account-edit.integration.test.ts

### TX-MODELS · 管理网站模型选择和配置记录

基线 9514adce4b3a095ef9ccdf2f366480ac98b23b21。按负责人本轮要求扩充模型供应商、联动用途及显示配置记录，核对 AI 原方案与实际用途。只做本地实现和模拟验证，不接触生产凭据、真实账号和儿童资料，不调用计费接口，不推送部署。既有 .gitignore 差异不动。

1. 用合成账号、内存配置库、模拟供应商验证选择、原配置兼容、跨机构拒绝和敏感操作。
2. 沿用机构授权、操作员名单、加密存储和原密码复核。列表每家一条当前配置，查看单条需本人密码，每次限时显示。仅写不含密钥的操作记录。无需变更数据库结构、外部权限、依赖或小程序。
3. 验证接口、管理端构建、桌面及手机宽度浏览器交互，核对 Git 写集。有问题仅回退本批改动。隔离测试输出留在忽略的构建目录。

CREATE apps/admin-web/src/app/admin/model-providers/provider-records.tsx
MODIFY PLANS.md
MODIFY docs/exec-plans/active/project-completion.md
MODIFY apps/admin-web/src/app/admin/model-providers/provider-panel.tsx
MODIFY apps/admin-web/src/app/admin/model-providers/providers.module.css
MODIFY apps/admin-web/src/app/api/admin/model-providers/handler.mjs
MODIFY apps/admin-web/src/app/api/admin/model-providers/providers.mjs
MODIFY apps/admin-web/src/app/api/admin/model-providers/route.js
MODIFY apps/admin-web/src/app/api/admin/model-providers/store.mjs
MODIFY apps/admin-web/test/model-providers-server.test.mjs
MODIFY apps/admin-web/test/model-providers-ui.test.mjs
MODIFY apps/api/src/nest/api-tokens.ts
MODIFY apps/api/src/nest/identity.controller.ts
MODIFY apps/api/src/nest/invite-auth.service.ts
MODIFY apps/api/test/identity-account-management.test.ts

本地复核结果　PASS（2026-12-22）。新增用例先复现旧版缺少模型菜单、验证接口和记录功能。六家供应商共 14 个预设，保留自定义编号和原有图片测试。当前模型仅用于显式连接测试，学习练习仍为 FIXED_LOCAL。按产品规格 docs/ai/AI_LEARNING_ASSISTANT_PRODUCT_SPEC.md 第 5、7 节区分原方案与现有功能。

- TypeScript 编译 API，Node 运行 identity-account-management 9 项。管理端 identity-account-proxy、learning-institution-setting-proxy、model-providers-server 共 19 项。model-providers-ui 2 项，next-admin-shell-browser 的导航、权限、账号、登录跳转及现有路由共 12 项。合计 42 项通过，另用本地 Nest HTTP、模型处理器和内存 SQLite 串联登录、保存、错密、查看、重读及注销拒绝。
- 改动脚本 ESLint、Next build --webpack 和 Git 差异检查通过。修正通用表单样式覆盖下拉箭头与窄屏按钮拉伸，验证 320、390 和桌面宽度。检查普通读取隐藏密钥、验证后仅显示一条、20 秒隐藏、更换供应商隐藏、密码失败限流、版本冲突、跨机构及无授权拒绝。预览在 apps/admin-web/.next/model-config-preview.png 和 model-key-preview.png，均为模拟数据。
- 只做本地检查点。未读取真实凭据，未验证真实模型额度、供应商响应或线上部署。配置目录按公开资料预置，实际开通范围取决于供应商账号。

### TX-FIX31 · 追加复测及修复机构旧登录的时钟偏差

本轮发布复核发现停用恢复后旧登录可切回的偶发现象。隔离 HTTP 测试将应用时间调慢 30 秒后复现。沿用负责人已确定的规则，已选其他机构继续可用，切回恢复机构须重新登录。基线 58298d51644d183a79c4c107e86b048ea9830a19，本地检查点 6b266f90db1ed41bd682337c55940552631b726d 尚未推送，累计写集 SHA-256 64ed5bd55ca7b9b5225413893ccf0c38768a6a6a2812ae84072198af12bf05f8。

1. 模拟应用时钟前后偏差，覆盖原机构旧登录失效、其他机构可用及重登成功。用数据库时间标记成员变更，与登录创建时间保持一致。无需变更数据库结构、角色权限、网关或依赖。
2. 新提交重新验证发布矩阵、独立数据库及同包微信开发者工具，重建并校验 Linux 产物。按本轮授权推送部署，验证线上公开资源和隔离的三角色流程，再上传 1.0.31 并核实在审。异常时恢复上一已验证版本。证据保留在 artifacts/tx-fix31/ 和 artifacts/tx-fix31r/。

CREATE 无新增受跟踪文件
MODIFY 本次追加 PLANS.md、docs/exec-plans/active/project-completion.md、apps/api/src/nest/prisma-invite-account.store.ts、apps/api/src/nest/prisma-managed-account-editor.ts、apps/api/src/modules/licensing/store.ts、apps/api/test/managed-account-edit.integration.test.ts、apps/api/test/organization-licensing.test.ts，前次范围见紧接的 TX-FIX31 清单。

### TX-FIX31 · 网站与后端修复发布、小程序 1.0.31 送审

负责人本轮要求推送部署 TX-QA30 修复，复核网站，发现问题后修正并复验。小程序上传并提交审核，确认显示审核中。上一轮本地验证的限制止于该轮。基线 58298d51644d183a79c4c107e86b048ea9830a19，写集 SHA-256 1fd5e2a97cef2e12fbd529642e47f5e93513d36fd931cfbd80d0721b7b47d9e9。

1. 复算 45 个文件和 447 项证据。复跑本地发布矩阵 15 项，对照同一 Taro 候选包在微信开发者工具中的实测回执，核对隔离数据库、浏览器和 Linux 包。仅使用模拟数据。
2. 通过全部门禁后向 origin 的 feature/phase-1b-task-19-final-delivery-acceptance 定向推送并回读。按旧版指纹校验腾讯云原站后切换用户端、管理端和 API。保留旧版以备回退，失败时恢复旧版并复核。无生产数据库操作、网关规则修改或权限变更。
3. 验证线上公开页面和静态资源，在隔离环境复核对应产物的角色流程。确认无阻塞后上传同一 1.0.31，核对微信回执和版本管理审核状态。本轮不直接发布小程序。命令和记录见 artifacts/tx-fix31/。

CREATE 无新增受跟踪文件（仅保留本地构建和验证证据）
MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、packages/contracts/src/growth-trail-client.ts、packages/contracts/test/growth-trail.test.ts、apps/user-web/src/app/web/growth-trail/trail-panel.tsx、apps/mini-program-taro/src/trail/reader.tsx、apps/mini-program-taro/src/trail/index.tsx、tests/e2e/growth-trail.spec.mjs、apps/mini-program-taro/src/pages/staff/pickup/index.tsx、apps/mini-program-taro/src/pages/parent/pickup/index.tsx、apps/mini-program-taro/test/pickup-pages.test.mjs、apps/mini-program-taro/test/growth-trail.test.mjs、apps/mini-program-taro/src/pages/parent/learning/index.tsx、apps/mini-program-taro/test/parent-learning-session-page.test.mjs、apps/mini-program-taro/src/pages/parent/fees/index.tsx、apps/mini-program-taro/test/parent-fee-page.test.mjs、apps/mini-program-taro/src/pages/admin/staff-credentials/index.tsx、apps/mini-program-taro/test/staff-credentials.test.mjs、apps/mini-program-taro/src/auth/invite-session.ts、apps/mini-program-taro/test/organization-access.test.mjs、apps/mini-program-taro/src/pages/account/index.tsx、apps/mini-program-taro/src/pages/staff/workbench/index.tsx、apps/mini-program-taro/src/pages/parent/home/index.tsx、apps/mini-program-taro/test/home-header-navigation.test.mjs、apps/admin-web/src/app/admin/content/campus-files-panel.tsx、tests/e2e/website-community.spec.mjs、apps/mini-program-taro/src/pages/staff/arrivals/index.css、apps/mini-program-taro/test/action-styles.test.mjs、apps/admin-web/src/app/admin/login/login-panel.tsx、apps/api/src/modules/notices/prisma-notice.service.ts、apps/api/src/modules/health-incidents/prisma-health-incident-review.service.ts、apps/api/test/prisma-notice.integration.test.ts、apps/api/test/prisma-health-incident-review.integration.test.ts、apps/admin-web/src/app/admin/staff-library-panel.tsx、apps/admin-web/src/app/admin/resources/resources-panel.module.css、apps/admin-web/src/app/admin/staff-tasks/staff-tasks-panel.tsx、tests/e2e/user-web-next-admin-staff-tasks.spec.mjs、apps/user-web/src/app/web/parent/binding/parent-binding-panel.tsx、tests/e2e/user-web-next-parent-binding-invite.spec.mjs、apps/api/src/modules/staff-library/prisma-staff-library.ts、apps/admin-web/src/app/api/admin/[...path]/handler.ts、apps/api/test/staff-library.storage.test.ts、apps/admin-web/test/invited-staff-library.test.mjs、apps/admin-web/src/app/admin/health-incident-review/health-incident-review-panel.tsx、apps/admin-web/test/next-admin-shell-browser.mjs

### TX-QA30 · 网站与小程序 1.0.30 发布后逐功能复测与修复

负责人确认 1.0.30 已发布，要求分别详测网站、小程序，发现问题立即修复。基线 58298d51644d183a79c4c107e86b048ea9830a19，本地写集 SHA-256 d9cfef63586847305d131d6a4e80a22c44ea3b4b0c3ae7cb585fa852027d820a。

1. 核验发布指纹，线上仅公开只读。隔离数据库使用模拟资料，按访客、家长、老师、机构管理及权限分别核对路由、细项和跨端闭环。
2. 先复现再修复，重点覆盖成长轨迹点赞、评论、消息、撤回、分页、网络中断和表单交互。只改证据指向的范围，不改生产数据和授权。
3. 回归单测、构建、浏览器、微信开发者工具和隔离数据库。复测记录见 artifacts/tx-qa30/。本批不推送、部署、上传或提审。回退只涉及本批写集，保留原工作区改动和旧版产物。

CREATE 无（另存本轮隔离测试证据）
MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、packages/contracts/src/growth-trail-client.ts、packages/contracts/test/growth-trail.test.ts、apps/user-web/src/app/web/growth-trail/trail-panel.tsx、apps/mini-program-taro/src/trail/reader.tsx、apps/mini-program-taro/src/trail/index.tsx、tests/e2e/growth-trail.spec.mjs、apps/mini-program-taro/src/pages/staff/pickup/index.tsx、apps/mini-program-taro/src/pages/parent/pickup/index.tsx、apps/mini-program-taro/test/pickup-pages.test.mjs、apps/mini-program-taro/test/growth-trail.test.mjs、apps/mini-program-taro/src/pages/parent/learning/index.tsx、apps/mini-program-taro/test/parent-learning-session-page.test.mjs、apps/mini-program-taro/src/pages/parent/fees/index.tsx、apps/mini-program-taro/test/parent-fee-page.test.mjs、apps/mini-program-taro/src/pages/admin/staff-credentials/index.tsx、apps/mini-program-taro/test/staff-credentials.test.mjs、apps/mini-program-taro/src/auth/invite-session.ts、apps/mini-program-taro/test/organization-access.test.mjs、apps/mini-program-taro/src/pages/account/index.tsx、apps/mini-program-taro/src/pages/staff/workbench/index.tsx、apps/mini-program-taro/src/pages/parent/home/index.tsx、apps/mini-program-taro/test/home-header-navigation.test.mjs、apps/admin-web/src/app/admin/content/campus-files-panel.tsx、tests/e2e/website-community.spec.mjs、apps/mini-program-taro/src/pages/staff/arrivals/index.css、apps/mini-program-taro/test/action-styles.test.mjs、apps/admin-web/src/app/admin/login/login-panel.tsx、apps/api/src/modules/notices/prisma-notice.service.ts、apps/api/src/modules/health-incidents/prisma-health-incident-review.service.ts、apps/api/test/prisma-notice.integration.test.ts、apps/api/test/prisma-health-incident-review.integration.test.ts、apps/admin-web/src/app/admin/staff-library-panel.tsx、apps/admin-web/src/app/admin/resources/resources-panel.module.css、apps/admin-web/src/app/admin/staff-tasks/staff-tasks-panel.tsx、tests/e2e/user-web-next-admin-staff-tasks.spec.mjs、apps/user-web/src/app/web/parent/binding/parent-binding-panel.tsx、tests/e2e/user-web-next-parent-binding-invite.spec.mjs、apps/api/src/modules/staff-library/prisma-staff-library.ts、apps/admin-web/src/app/api/admin/[...path]/handler.ts、apps/api/test/staff-library.storage.test.ts、apps/admin-web/test/invited-staff-library.test.mjs、apps/admin-web/src/app/admin/health-incident-review/health-incident-review-panel.tsx、apps/admin-web/test/next-admin-shell-browser.mjs

复测补充。负责人选择的三条健康摘要与家长实际读到的文字逐条不一致。校准审核界面的可选摘要和发布预览，对照现有接口逐项复测。保持家长收到的内容、角色权限及审批规则不变。

资料发布对象复测补充。模拟班级更名后，选择器和发布确认仍显示旧名。仅使用当前授权校区的现用名称显示，仍以原班级标识提交。已归档班级不再被历史学生记录带回候选集。保留既有接口兼容性，补测投影和存储。

复测补充。家长网页只有一个受邀对象时，在首次提交、未通过或解除后重新提交之前显示当前账号已有的申请对象标签。保持已审核孩子、多人选择和权限判断不变。验证首次申请、撤回、拒绝重提、审批和月报联动。

任务分派补测。操作实际保留取消历史，但原按钮写成删除任务且单击即执行。明确为取消任务并先确认，在有权限账号下核对保留、确认、历史及老师端状态，不增加权限。

发布给老师的窄屏适配。限制发布表单的最小宽度，长标题换行，发布行动和内部文件管理分开。

负责人确认恢复管理员单独的“发布给老师”入口。现有校区资源、校区管理规范页使用原资料发布与撤回服务，内部文件不复制、不转为教师资料。复测未发布、指定范围、发布、阅读、撤回和内部文件隔离。

补测多校区家长首页。按已选校区核对有效成员校区关联，保留单一机构成员、当前校区、原有能力和已审批关系的所有约束。验证未授权校区、跨校区读取和回执隔离，不涉及授权规则或数据库结构变更。

补充复现。管理员从账号管理、学习辅助页重新登录均落在校区概览。只补齐这两个既有站内返回地址，保留角色、机构和授权检查，其余不在列表中的地址继续回到校区概览。回归复用 website-community 测试。

复测补充：小程序窄屏短窗口下登记到校的吸底提交按钮遮挡班级和姓名筛选，为低高度视口改为随名单滚动，保留足够高度时的快捷提交。

复测补充：网站后台校区资源和使用指导共用的图标 File 覆盖了浏览器文件类型，替换按钮未弹出确认、未提交。图标改用别名，新增隔离浏览器替换取消、确认和内容回读检查。

复测补充：小程序在有效页面退出时自身会清除机构，被误判为切换机构，导致原账号资料仍在屏幕上。仅调整当前页面的注销回执与返回登录的页面栈，保持过期页面拦截和服务端授权不变。练习提示正文与按钮对齐第 0 至 3 层。

复测补充：微信管理员编辑资格材料后取消，登记表单仍沿用上一条的签发日期、到期日期、责任岗位与类别。重置为当前校区新建初值并复核原记录不变。

复测补充：小程序费用资料或收款码读取失败时提示重新读取，但已有资料时没有重读入口。补充当前页面恢复操作、重读时清除旧资料和确认期间防重复操作验证。

复测补充：小程序家长固定题目页在模拟器点选授权后仍无法提交，编译组件只有勾选组接收变更事件。补充该页和对应用例，保留主动同意、撤回和角色限制。

本轮复核结果（北京时间 2026-12-22，TX-QA30）

- 共 21 组问题在本地修正并复测。成长轨迹覆盖点赞与取消、评论及回复、删除、翻页、重复点击、提交成功后回读中断、跨端通知及权限变化。按负责人决定，网站管理端在校区资源和校区管理规范各自提供「发布给老师」，明确确认后才按范围可见，内部文件继续私有。
- 网站匿名只读复查 93 个入口、182 个文件及 27 项接口响应。隔时再核对 27 个入口和 8 个文件。隔离站点 94 个不同地址、103 次分角色访问，另完成 16 个业务流程和 19 组浏览器补充检查（23 个用例）。使用指导两种管理入口分别检查。
- 微信开发者工具模拟器及 iPhone 实机各检查 50 个不同页面、67 次分角色访问及 28 组业务操作。真机调试断线后重新接入，从头重跑受影响的专项。使用独立测试包和本地服务，影像、扫码、定位等采用模拟输入。未用真实家庭资料、生产登录或真实支付。
- 隔离 PostgreSQL 55 组共 193 项通过。本地小程序三次构建逐文件核对一致。根命令受隔离目录依赖链接限制，部分历史脚本仍不兼容，未修改旧断言。详见 `artifacts/tx-qa30/report.html` 与 `artifacts/tx-qa30/SHA256.json`，列明复现、当前结果、旧脚本限制、文件清单与证据校验值。
- 结果范围为本地修复及上述复测，待负责人验收。未推送、部署、上传、提交审核或修改线上资料，未触碰原有忽略规则。

### TX-NOTIFY21 · 今日成长轨迹站内消息

负责人要求网站和小程序老师接收发布、点赞、回复等互动消息，家长接收所属班级新笔记，授权通过门禁后推送部署、上传并提交审核。基线 1239fb2cf58de14356c8488c0adcc196914086eb，写集 SHA-256 db08c8d456b7e27c27419e3bb4b8db3cc671e82f2b375eb28161a788ff682442。

1. 使用既有 feed 和现有表，按当前身份、校区、班级和发布受众显示最新有效消息，复核撤权、去重和详情跳转。仅隔离模拟数据。
2. 通过 15 项发布矩阵、微信开发者工具同包复核后核对远端与构建，推送既有目标，切换既有网站与 API，保留回退。无新增网关、数据库或权限改动。
3. 部署后只读复核，微信核对版本无冲突后上传 1.0.30 并核实提审，阻塞则保留产物与证据。运行记录 artifacts/tx-notify21/。

CREATE apps/api/src/modules/growth-trail/inbox.ts、packages/contracts/src/growth-trail-inbox.ts、apps/user-web/src/app/web/growth-trail/trail-messages.tsx、apps/mini-program-taro/src/components/trail-inbox.tsx
MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、packages/contracts/src/mini-usage-guide.ts、packages/contracts/src/website-usage-guide.ts、docs/user-guides/mini-program.md、docs/user-guides/website.md、apps/api/src/modules/growth-trail/prisma-growth-trail.service.ts、packages/contracts/src/growth-trail.ts、packages/contracts/src/growth-trail-client.ts、packages/contracts/test/growth-trail.test.ts、apps/api/test/growth-trail.integration.test.ts、apps/user-web/src/app/web/site-inbox.tsx、apps/user-web/src/app/web/growth-trail/trail-panel.tsx、apps/user-web/test/growth-trail-proxy.test.mjs、tests/e2e/growth-trail.spec.mjs、apps/mini-program-taro/src/pages/parent/home/index.tsx、apps/mini-program-taro/src/pages/parent/notices/index.tsx、apps/mini-program-taro/src/pages/staff/workbench/index.tsx、apps/mini-program-taro/src/trail/index.tsx、apps/mini-program-taro/test/growth-trail.test.mjs、apps/mini-program-taro/test/home-header-navigation.test.mjs、apps/mini-program-taro/test/parent-notices-page.test.mjs、apps/mini-program-taro/test/staff-workbench-pages.test.mjs

### TX-ENTRY21 · 手机页脚与家长入口

2026-12-21 负责人要求修复手机页脚遮挡，网站家长入口为「进入同芯智慧陪伴学园」，小程序家长入口为「进入同芯智慧陪伴园区」。1.0.28 已发布，开发版同号、当前无在审版本。授权推送、双网页部署与全面复核，按流程上传 1.0.29 并提审。基线 341bd315105816e9edb5c392833379832e5ab580，本轮写集 SHA-256 f046316a5068115a04d8accb49626ee8a71dd16dfc29eb509d01af6e5c6206ee。

1. 复现遮挡，核对角色分流、分享和实际点击，检查 15 项矩阵及同包微信开发者工具。合并已发布 1.0.28 的 39 个留存源码与测试，保留原始上传包，不纳入既有 .gitignore 修改。
2. 核对 origin 的 feature/phase-1b-task-19-final-delivery-acceptance，推送验过的提交。仅切换现有网站用户及管理端，保留上版可回退，不修改网关、接口、数据库或权限。
3. 复核部署包、公开页面及角色隔离，业务写入仅用模拟数据。核对微信上传回执及后台审核状态，不直接发布。

MODIFY PLANS.md、apps/mini-program-taro/src/app.config.ts、apps/mini-program-taro/src/auth/invite-session.ts、apps/mini-program-taro/src/auth/runtime-session.ts、apps/mini-program-taro/src/community/panel.tsx、apps/mini-program-taro/src/components/staff-menu.ts、apps/mini-program-taro/src/components/teacher-leaves.tsx、apps/mini-program-taro/src/leave/leave-requests.ts、apps/mini-program-taro/src/monthly-feedback/child-monthly.ts、apps/mini-program-taro/src/organization/public-boundary.tsx、apps/mini-program-taro/src/pages/account/index.tsx、apps/mini-program-taro/src/pages/auth/login/index.tsx、apps/mini-program-taro/src/pages/organization/index.tsx、apps/mini-program-taro/src/pages/parent/binding/index.tsx、apps/mini-program-taro/src/pages/parent/child-monthly/index.tsx、apps/mini-program-taro/src/pages/parent/home/index.tsx、apps/mini-program-taro/src/pages/parent/leave/index.css、apps/mini-program-taro/src/pages/parent/leave/index.tsx、apps/mini-program-taro/src/pages/staff/leave/index.tsx、apps/mini-program-taro/src/pages/staff/workbench/index.tsx、apps/mini-program-taro/test/action-styles.test.mjs、apps/mini-program-taro/test/child-monthly-client.test.mjs、apps/mini-program-taro/test/child-monthly-pages.test.mjs、apps/mini-program-taro/test/home-header-navigation.test.mjs、apps/mini-program-taro/test/leave-pages.test.mjs、apps/mini-program-taro/test/leave-requests.test.mjs、apps/mini-program-taro/test/organization-access.test.mjs、apps/mini-program-taro/test/organization-pages.test.mjs、apps/mini-program-taro/test/parent-binding-page.test.mjs、apps/user-web/src/app/web/login/login-panel.tsx、apps/user-web/src/styles/user-web.css、docs/exec-plans/active/project-completion.md、docs/user-guides/mini-program.md、docs/user-guides/website.md、packages/brand-assets/web-interface.css、packages/contracts/src/mini-usage-guide.ts、packages/contracts/src/website-usage-guide.ts、scripts/local-release-preflight.test.mjs、tests/e2e/user-web-next-parent-binding-invite.spec.mjs、tests/e2e/user-web-next-visitor-public.spec.mjs、tests/e2e/website-role-navigation.spec.mjs。
CREATE apps/mini-program-taro/src/trail/blocks.ts、apps/mini-program-taro/src/trail/editor.tsx、apps/mini-program-taro/src/trail/files.ts、apps/mini-program-taro/src/trail/icons.tsx、apps/mini-program-taro/src/trail/index.config.ts、apps/mini-program-taro/src/trail/index.css、apps/mini-program-taro/src/trail/index.tsx、apps/mini-program-taro/src/trail/reader.tsx、apps/mini-program-taro/test/growth-trail.test.mjs、apps/mini-program-taro/test/parent-fixed-pickers.test.mjs。
仅本地 artifacts/tx-entry21/ 下的构建、检查与发布回执，以及 apps/{user-web,admin-web}/.next-tx-entry21-*-web/、apps/api/.dist-tx-entry21-api/、apps/mini-program-taro/dist-tx-entry21-mini/ 等独立产物。

### TX-PARENT-ENTRY21 · 家长登录入口文案

2026-12-21 负责人指定网站家长登录后的入口为「进入同芯智慧陪伴学园」。保留跳转、其他角色及成长轨迹分享入口。仅本地验证，使用模拟账号核对登录、恢复会话、跳转与窄屏显示。基线 341bd315105816e9edb5c392833379832e5ab580，写集 SHA-256 471015dba4bc25124510c3870f3ebe10587d357e9789c14bc8f5373ec5ad392f。

MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、apps/user-web/src/app/web/login/login-panel.tsx、tests/e2e/user-web-next-parent-binding-invite.spec.mjs、tests/e2e/website-role-navigation.spec.mjs。
CREATE 本地检查与构建产物 artifacts/tx-parent-entry21/、apps/user-web/.next-tx-parent-entry21/，沿用用户网页已配置的临时构建输出。

### TX-TRAIL-LIVE21 · 今日成长轨迹上线与 1.0.28 本地复测

2026-12-21 负责人明确批准本轮数据库迁移、数据库权限和网关变更，要求推送并部署网站及接口、上线后全面复核，修复问题并复测。小程序 1.0.28 仅本地构建及 iPhone 真机复核，1.0.27 审核通过前不上传、不提交、不撤回。基线 9a005a785e4dcb9f7377a060335b1add9144ab3d，本轮代码 99 文件清单 SHA-256 d9f0bfcb9118bd2f4ffc61ab0c100648bb8eefe8391ac66a3f896cfd9fcac4d1。已核实清单及差异归属。

1. 按下节同一写集及本节补充，执行 15 项发布检查、临时库与实际 Linux 候选产物验证、同包微信开发者工具复核。保留原有改动和旧包。
2. 仅向 origin 的 feature/phase-1b-task-19-final-delivery-acceptance 快进推送核对过的网页、接口和运维变更，沿用既有腾讯云环境、应用身份和保密配置。仅本次两份迁移、最小授权和相关路由。先备份并保留旧服务回切，不读真实学生资料，不输出密钥，不改其他站点。
3. 部署后比对版本、文件、公开页面、登录保护和运行状态，三角色写入限隔离模拟环境。1.0.28 以同包模拟器与 iPhone 实测为依据，问题先复现再修复复测。

推送范围（包含下节 99 个文件中的 72 个） PLANS.md、docs/exec-plans/active/project-completion.md、packages/contracts/openapi/v1.json、packages/contracts/package.json、packages/contracts/src/index.ts、packages/contracts/src/credential-qr.ts、packages/contracts/src/website-role.ts、packages/contracts/src/website-usage-guide.ts、apps/api/package.json、apps/api/src/modules/campus-content/private-media.ts、apps/api/src/nest/api.module.ts、apps/api/src/nest/api-tokens.ts、apps/api/src/nest/production-api-options.ts、apps/user-web/src/app/api-local/[...path]/handler.ts、apps/user-web/src/app/web/staff/staff-navigation.tsx、apps/user-web/src/app/web/parent/home/family-services.tsx、apps/user-web/src/app/web/visitor/site-header.tsx、apps/user-web/src/app/web/login/login-panel.tsx、docs/operations/trial-mini-api.nginx.conf、docs/operations/trial-web-backend.nginx.conf、packages/contracts/test/schema.test.ts、apps/user-web/src/local-synthetic/invite-session.test.ts、scripts/campus-file-gateway.mjs、docs/user-guides/mini-program.md、docs/user-guides/website.md、apps/admin-web/src/app/admin-routes.ts、apps/admin-web/src/app/api/admin/[...path]/handler.ts、apps/user-web/src/app/select-tools.tsx、apps/user-web/src/local-synthetic/leave-client.ts、apps/user-web/src/local-synthetic/leave-client.test.ts、apps/user-web/src/local-synthetic/parent-monthly-invite-client.ts、apps/user-web/src/local-synthetic/parent-monthly-invite-client.test.ts、apps/user-web/src/app/web/parent/leave/leave-panel.tsx、apps/user-web/src/app/web/parent/leave/leave-panel.module.css、packages/contracts/src/leave.ts、apps/api/prisma/schema.prisma、apps/api/src/generated/prisma/internal/class.ts、apps/api/src/generated/prisma/internal/prismaNamespace.ts、apps/api/src/generated/prisma/internal/prismaNamespaceBrowser.ts、apps/api/src/generated/prisma/models/LeaveRequest.ts、apps/api/src/modules/leave/prisma-leave.service.ts、apps/api/src/nest/leave.controller.ts、apps/api/test/prisma-leave.integration.test.ts、packages/contracts/src/child-monthly.ts、apps/user-web/src/app/web/parent/monthly/parent-monthly-panel.tsx、tests/e2e/user-web-next-parent-monthly-invite.spec.mjs、packages/contracts/src/growth-trail.ts、packages/contracts/src/growth-trail-client.ts、packages/contracts/test/growth-trail.test.ts、apps/api/prisma/migrations/202612210001_growth_trail/migration.sql、apps/api/src/modules/growth-trail/prisma-growth-trail.service.ts、apps/api/src/modules/growth-trail/media.ts、apps/api/src/nest/growth-trail.module.ts、apps/api/test/growth-trail.integration.test.ts、apps/user-web/src/app/api-local/growth-trail-proxy.ts、apps/user-web/src/app/web/staff/growth-trail/page.page.tsx、apps/user-web/src/app/web/parent/growth-trail/page.page.tsx、apps/user-web/src/app/web/growth-trail/page.page.tsx、apps/user-web/src/app/web/growth-trail/trail-panel.tsx、apps/user-web/src/app/web/growth-trail/trail-editor.tsx、apps/user-web/src/app/web/growth-trail/trail-dom.ts、apps/user-web/src/app/web/growth-trail/trail.module.css、apps/user-web/test/growth-trail-proxy.test.mjs、tests/e2e/growth-trail.spec.mjs、scripts/growth-trail-gateway.test.mjs、apps/api/src/modules/growth-trail/access.ts、scripts/growth-trail-gateway.mjs、apps/user-web/src/app/web/growth-trail/trail-camera.tsx、apps/user-web/src/app/web/growth-trail/trail-content.tsx、apps/admin-web/src/app/admin/growth-trail/page.page.tsx、apps/api/prisma/migrations/202612210002_parent_leave_note/migration.sql、docs/operations/growth-trail-privileges.sql。
仅本地保留 apps/mini-program-taro/src/community/panel.tsx、apps/mini-program-taro/src/components/teacher-leaves.tsx、apps/mini-program-taro/src/organization/public-boundary.tsx、apps/mini-program-taro/src/pages/account/index.tsx、apps/mini-program-taro/src/pages/organization/index.tsx、apps/mini-program-taro/src/pages/parent/binding/index.tsx、apps/mini-program-taro/src/pages/parent/home/index.tsx、apps/mini-program-taro/src/pages/staff/workbench/index.tsx、apps/mini-program-taro/test/action-styles.test.mjs、apps/mini-program-taro/test/home-header-navigation.test.mjs、apps/mini-program-taro/test/organization-access.test.mjs、apps/mini-program-taro/test/organization-pages.test.mjs、apps/mini-program-taro/test/parent-binding-page.test.mjs、packages/contracts/src/mini-usage-guide.ts、apps/mini-program-taro/src/app.config.ts、apps/mini-program-taro/src/auth/invite-session.ts、apps/mini-program-taro/src/auth/runtime-session.ts、apps/mini-program-taro/src/components/staff-menu.ts、apps/mini-program-taro/src/leave/leave-requests.ts、apps/mini-program-taro/src/monthly-feedback/child-monthly.ts、apps/mini-program-taro/src/pages/parent/child-monthly/index.tsx、apps/mini-program-taro/src/pages/parent/leave/index.tsx、apps/mini-program-taro/src/pages/parent/leave/index.css、apps/mini-program-taro/src/pages/staff/leave/index.tsx、apps/mini-program-taro/test/child-monthly-client.test.mjs、apps/mini-program-taro/test/child-monthly-pages.test.mjs、apps/mini-program-taro/test/leave-requests.test.mjs、apps/mini-program-taro/test/leave-pages.test.mjs、apps/mini-program-taro/src/trail/index.config.ts、apps/mini-program-taro/src/trail/index.tsx、apps/mini-program-taro/src/trail/index.css、apps/mini-program-taro/src/trail/editor.tsx、apps/mini-program-taro/src/trail/blocks.ts、apps/mini-program-taro/src/trail/files.ts、apps/mini-program-taro/src/trail/icons.tsx、apps/mini-program-taro/test/growth-trail.test.mjs、apps/mini-program-taro/src/trail/reader.tsx、apps/mini-program-taro/test/parent-fixed-pickers.test.mjs、scripts/local-release-preflight.test.mjs。本轮额外 MODIFY scripts/local-release-preflight.test.mjs，核对实际新增的两份测试清单。原有 .gitignore 和其余路径保持原状。
CREATE 仅本地 artifacts/tx-trail-live21/ 下的检查工具、回执、备份配置、构建中间文件和 1.0.28 留存包，apps/api/.dist-tx-trail-live21-api/、apps/user-web/.next-tx-trail-live21-user-web/、apps/admin-web/.next-tx-trail-live21-admin-web/、apps/mini-program-taro/dist-tx-trail-live21-mini/、packages/contracts/dist-tx-trail-live21/。额外修复先在本节补记路径。

补充 MODIFY tests/e2e/user-web-next-care-review-parent-confirmation.spec.mjs。网页复核发现家长首页导航检查仍固定八个入口。新增「今日成长轨迹」的精确地址及相应方向图标核验，保留全部原有验证，复测整组。Prisma 通过项目的正常生成流程按 ESM 生成，与原本地隔离包相比仅恢复 PostgreSQL 两个编译器导入的 .mjs 后缀，与线上基线的扩展名一致。

补充 MODIFY apps/admin-web/test/next-admin-shell-browser.mjs。管理员导航新增「今日成长轨迹」，同步覆盖完整分组、标题、只读空状态验证。

补充 MODIFY scripts/growth-trail-gateway.mjs、scripts/growth-trail-gateway.test.mjs。按本轮实际网关重复转发请假时段头的复现结果，去除重复，保留旧版兼容，并对已部署的月报姓名选项路由去重。负责人另批准现有服务器为主域和 www 使用免费的 Let’s Encrypt 证书并启用自动续期。原站点证书 2026-12-21 09:59:59 +08:00 到期。证书操作独立留档，仅使用现有域名，续期服务使用发行版依赖，严禁提交私钥、账号和令牌。

补充 MODIFY apps/user-web/src/app/web/growth-trail/trail.module.css、tests/e2e/growth-trail.spec.mjs。2026-12-21 生产包首次回读通过，已部署 28fb2a4（迁移 81→83、数据库访问权限和网关已回读）。隔离浏览器复核发现教师轨迹编辑器字号与相邻按钮在 320/390/768/1365 宽度仅隔 2–5px，未达到现有检查 8px。补充实际几何断言，统一留白后重跑受影响门禁、同版本发布与复核。数据库与后端不重复部署。小程序 1.0.28 继续本地，iPhone 连接调试中。

首次上线已核验 28fb2a44，备份目录校验、两份迁移、83 项迁移登记、权限、网关、服务和文件回读均通过。负责人授权的主域名与 www 免费证书已启用，自动续期演练通过。首次上线检查覆盖 93 个公开或需登录的入口和 181 个静态文件。隔离环境使用同一构建包，管理员与家长阅读、老师发布和互动流程通过。发现手机上编辑工具间隔过窄，本次增量只更新网站与验证记录，原数据库、接口进程、小程序版本和证书均保持不动。

### TX-GROWTH-TRAIL · 今日成长轨迹（网站、微信小程序和共用服务）

基线 9a005a785e4dcb9f7377a060335b1add9144ab3d。负责人要求设计并实现老师按班级、日期记录图文视频，二次确认后发布，家长阅读，双方分享、点赞、评论及回复。与个人成长记录分离，复用受邀登录、当前校区、班级分配和已批准关系。分享只定位笔记，不能绕过授权。仅模拟数据和一次性本机数据库验证，无新增依赖、不读取真实资料或密钥。本轮不推送、不部署、不执行线上迁移和网关变更，不动在审 1.0.27。

1. 先用失败用例确定共享格式和角色边界，实现只允许安全样式的结构化内容、按班级投递、互动、媒体分片和版本冲突保护。执行契约及真实本机 PostgreSQL/NestJS 双角色测试。
2. 两端加入导航、编辑与确认、历史详情、分享和讨论，补充使用指导。检查粘贴、摄像、调整高度、重复提交、变更与撤回、越权或关系失效。
3. 运行两端检查、构建、隔离浏览器与可用的微信工具验证，记录实际覆盖和发布前条件。发现缺陷按范围修复复验，不能以模拟代替真机。

MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、packages/contracts/openapi/v1.json、packages/contracts/package.json、packages/contracts/src/index.ts、packages/contracts/src/credential-qr.ts、packages/contracts/src/website-role.ts、packages/contracts/src/website-usage-guide.ts、packages/contracts/src/mini-usage-guide.ts、apps/api/package.json、apps/api/src/modules/campus-content/private-media.ts、apps/api/src/nest/api.module.ts、apps/api/src/nest/api-tokens.ts、apps/api/src/nest/production-api-options.ts、apps/user-web/src/app/api-local/[...path]/handler.ts、apps/user-web/src/app/web/staff/staff-navigation.tsx、apps/user-web/src/app/web/parent/home/family-services.tsx、apps/user-web/src/app/web/visitor/site-header.tsx、apps/user-web/src/app/web/login/login-panel.tsx、apps/mini-program-taro/src/app.config.ts、apps/mini-program-taro/src/auth/invite-session.ts、apps/mini-program-taro/src/auth/runtime-session.ts、apps/mini-program-taro/src/components/staff-menu.ts、apps/mini-program-taro/src/pages/parent/home/index.tsx、docs/operations/trial-mini-api.nginx.conf、docs/operations/trial-web-backend.nginx.conf。
CREATE packages/contracts/src/growth-trail.ts、packages/contracts/src/growth-trail-client.ts、packages/contracts/test/growth-trail.test.ts、apps/api/prisma/migrations/202612210001_growth_trail/migration.sql、apps/api/src/modules/growth-trail/prisma-growth-trail.service.ts、apps/api/src/modules/growth-trail/media.ts、apps/api/src/nest/growth-trail.module.ts、apps/api/test/growth-trail.integration.test.ts、apps/user-web/src/app/api-local/growth-trail-proxy.ts、apps/user-web/src/app/web/staff/growth-trail/page.page.tsx、apps/user-web/src/app/web/parent/growth-trail/page.page.tsx、apps/user-web/src/app/web/growth-trail/page.page.tsx、apps/user-web/src/app/web/growth-trail/trail-panel.tsx、apps/user-web/src/app/web/growth-trail/trail-editor.tsx、apps/user-web/src/app/web/growth-trail/trail-dom.ts、apps/user-web/src/app/web/growth-trail/trail.module.css、apps/user-web/test/growth-trail-proxy.test.mjs、apps/mini-program-taro/src/trail/index.config.ts、apps/mini-program-taro/src/trail/index.tsx、apps/mini-program-taro/src/trail/index.css、apps/mini-program-taro/src/trail/editor.tsx、apps/mini-program-taro/src/trail/blocks.ts、apps/mini-program-taro/src/trail/files.ts、apps/mini-program-taro/src/trail/icons.tsx、apps/mini-program-taro/test/growth-trail.test.mjs、tests/e2e/growth-trail.spec.mjs、scripts/growth-trail-gateway.test.mjs。
补充 MODIFY packages/contracts/test/schema.test.ts、apps/user-web/src/local-synthetic/invite-session.test.ts。
补充 CREATE apps/api/src/modules/growth-trail/access.ts。
补充 MODIFY scripts/campus-file-gateway.mjs。补充 CREATE scripts/growth-trail-gateway.mjs。
补充 CREATE apps/user-web/src/app/web/growth-trail/trail-camera.tsx、apps/user-web/src/app/web/growth-trail/trail-content.tsx、apps/mini-program-taro/src/trail/reader.tsx。
补充 MODIFY docs/user-guides/mini-program.md、docs/user-guides/website.md。
补充 MODIFY apps/admin-web/src/app/admin-routes.ts、apps/admin-web/src/app/api/admin/[...path]/handler.ts、apps/mini-program-taro/src/community/panel.tsx。补充 CREATE apps/admin-web/src/app/admin/growth-trail/page.page.tsx。
负责人补充要求已发布笔记对机构管理员可见。网站管理端与小程序通过当前机构、校区的在职机构管理员身份只读查看班级笔记、互动与附件，校验平台账号、跨校区、未发布附件及写操作拒绝。
补充 MODIFY apps/user-web/src/app/select-tools.tsx、apps/user-web/src/local-synthetic/leave-client.ts、apps/user-web/src/local-synthetic/leave-client.test.ts、apps/user-web/src/local-synthetic/parent-monthly-invite-client.ts、apps/user-web/src/local-synthetic/parent-monthly-invite-client.test.ts、apps/user-web/src/app/web/parent/leave/leave-panel.tsx、apps/user-web/src/app/web/parent/leave/leave-panel.module.css、apps/mini-program-taro/src/leave/leave-requests.ts、apps/mini-program-taro/src/monthly-feedback/child-monthly.ts、apps/mini-program-taro/src/pages/parent/child-monthly/index.tsx、apps/mini-program-taro/src/pages/parent/leave/index.tsx、apps/mini-program-taro/src/pages/parent/leave/index.css、apps/mini-program-taro/src/pages/staff/leave/index.tsx、apps/mini-program-taro/test/child-monthly-client.test.mjs、apps/mini-program-taro/test/child-monthly-pages.test.mjs、apps/mini-program-taro/test/leave-requests.test.mjs、apps/mini-program-taro/test/leave-pages.test.mjs、packages/contracts/src/leave.ts、apps/api/prisma/schema.prisma、apps/api/src/generated/prisma/internal/class.ts、apps/api/src/generated/prisma/internal/prismaNamespace.ts、apps/api/src/generated/prisma/internal/prismaNamespaceBrowser.ts、apps/api/src/generated/prisma/models/LeaveRequest.ts、apps/api/src/modules/leave/prisma-leave.service.ts、apps/api/src/nest/leave.controller.ts、apps/api/test/prisma-leave.integration.test.ts。补充 CREATE apps/api/prisma/migrations/202612210002_parent_leave_note/migration.sql。
追加家长端。按有效绑定读取姓名、班级，覆盖未发布月报的孩子。网页家长范围关闭下拉自定义，保留原生菜单。家长请假新增选填的 200 字事由，仅向有权申请者及审核老师返回，不写常规日志或通用消息。仅本地编写可空字段迁移并用隔离库验证，不接入生产数据。
补充 MODIFY packages/contracts/src/child-monthly.ts。
补充 MODIFY apps/user-web/src/app/web/parent/monthly/parent-monthly-panel.tsx。
补充 CREATE apps/mini-program-taro/test/parent-fixed-pickers.test.mjs。
补充 CREATE docs/operations/growth-trail-privileges.sql。
补充 MODIFY tests/e2e/user-web-next-parent-monthly-invite.spec.mjs。
2026-12-21 本地复核记录（北京时间）

- 共享契约 80 项、用户网页 283 项、小程序 480 项、网关 21 项通过。管理网页 352 项中的 351 项通过，缺正式构建跳过的用例已在独立构建补测通过。网站两端、API 及 Taro 均完成编译。修改前后比对，3 个旧文件原有 15 处 lint 报错未增加。新增源码 lint 与格式检查通过。
- 全新隔离库完成 83 项迁移。班级笔记在普通及最小权限测试环境各通过 6 项，额外的 5 类越权操作均被拒绝。请假流程 1 项、校区及绑定 13 项、月报数据及接口 34 项通过。NGINX 实测 17 项，重复应用网关模板保持内容不变。
- 本机 Edge 和微信开发者工具模拟器以虚构身份互测，网站家长 12 个入口和 9 个可操作下拉框、小程序 12 个家长页面及 3 个共用页面已核对。老师发布、家长阅读和互动可跨端回看。管理员在授权校区只读。两端二维码读码、绑定后暂无报告、多孩切换及请假退回重提已核验。临时服务与一次性数据库已关闭。证据在 artifacts/tx-growth-trail/readout.md 和 files.sha256。
- 未使用线上账号、真实学生资料、手机相机或 iPhone。模拟器在隔离项目内注入测试驱动并模拟选择媒体，结束后两个目录各 229 个文件均恢复为本地编译结果。本轮未执行生产迁移、授权、推送、部署或小程序上传送审。上线前另行确认两项迁移、最小权限及网关变更，按发布流程复核真机。

CREATE（仅本地、非产品）artifacts/tx-growth-trail/ 下的临时测试工具、模拟材料、隔离构建与脱敏证据。已有未提交改动原样保留并在其上增量实现，排除所有无关文件及旧产物。回退仅撤销本条对应差异，销毁本次专用临时库，线上无变更。

### TX-QA20-WEB · 网站和后端上线复核

2026-12-20 负责人明确要求推送、部署本轮网站和后端，复核并修复复测。基线 362faf3ca3b3c61efb47e2b125b526dc85c5587a，沿用 origin 的 feature/phase-1b-task-19-final-delivery-acceptance 以及既有腾讯云用户网站、管理网站、接口服务。上线前复验下节 15 项及开发者工具同包记录、文件范围、远端分支和旧版本，核对 Linux 网站和接口产物，实际运行隔离模拟业务。发布时仅更换应用版本，沿用既有网站切换流程，保留可恢复版本，不改网关路由、数据库结构、权限或正式业务资料。上线后逐一回读部署清单、服务状态、登录保护、公开页面与资源，另在隔离环境复测三角色流程。若需追加代码修复，先在本节补记路径。

MODIFY PLANS.md、docs/exec-plans/active/project-completion.md。提交范围限此两份记录和下节已审查的网站、接口与对应测试。小程序代码、scripts/local-release-preflight.test.mjs 的小程序清单断言、已有 .gitignore 改动和本地证据不纳入推送。CREATE 仅本地 artifacts/tx-qa20-web/ 下的打包、上线、检查工具与脱敏记录、apps/api/.dist-tx-qa20-web-api/、packages/contracts/dist-tx-qa20-web/ 编译目录。小程序 1.0.27 留在本地，未确认 1.0.26 通过前不上传、不提审。

### TX-QA20 · 网站与小程序全流程复查

基线 362faf3ca3b3c61efb47e2b125b526dc85c5587a。按本轮要求，盘点访客、家长、老师、机构和平台管理等入口，核对两端的真实调用、失败重试、数据归属、审批结果和跨端一致性，先复现再修复并复测。业务规则取舍单列给负责人确认。线上只进行匿名读取，业务写入和多角色联测只用合成资料、隔离浏览器和一次性本机测试库。不读取真实账号和生产数据，不调整线上权限或网关，不覆盖 1.0.27 留存包，不上传提审。

MODIFY PLANS.md、docs/exec-plans/active/project-completion.md。CREATE 本地 artifacts/qa20/ 下的隔离验证脚本、报告、测试项目和回执，apps/api/.dist-qa20-api/、apps/admin-web/.next-qa20-admin-web/、apps/user-web/.next-qa20-user-web/、apps/mini-program-taro/dist-qa20-mini/ 为隔离输出。Prisma 生成目录在 Git 中有记录，仅在 artifacts/qa20/ 内同提交的源代码副本中运行生成及根测试命令，比对结果，不覆盖原目录。在 apps/api/dist/tx-verify-*/ 运行仓库自带的隔离集成测试。定位具体缺陷后在产品改动之前补记精确写集。回退仅限本节写集。

MODIFY apps/admin-web/test/admin-auth-route.test.mjs、apps/user-web/test-next-unit.mjs、apps/api/test/managed-account-edit.integration.test.ts、apps/api/test/prisma-health-incident-review.integration.test.ts、apps/api/test/prisma-staff-task-workbench.integration.test.ts、apps/api/test/staff-library.storage.test.ts。扩展验证发现旧测试与机构授权、成员唯一约束、角色和班级目录、成长记录带照片查询、Next 组件导入不匹配。仅更新对应测试数据和运行入口，保留原有功能、角色拒绝和跨校区边界断言，增加约束冲突检查，不调整生产权限。

MODIFY apps/api/src/nest/prisma-invite-account.store.ts、apps/api/test/managed-account-edit.integration.test.ts。按负责人决定，停用或移除机构成员时，使该机构和未选机构的旧登录失效。恢复时复核停用期间的登录。保留已明确选择其他机构的登录。用隔离数据库验证两个角色、跨机构、多设备及恢复后重新登录。

MODIFY apps/user-web/src/pages/visitor-public-institution.test.ts。静态首页回归需要等待读取异步数据后再核实转义，学园介绍按已批准的绘本方案核对副标题及删除项。

MODIFY tests/e2e/website-community.spec.mjs。重现社区评价跨角色浏览器复测在专业服务页等待旧版封面超时，改为定位实际的绘本作息区，并保留各尺寸、互动和撤回检查。

MODIFY apps/mini-program-taro/src/pages/account/index.tsx、apps/mini-program-taro/test/account-page.test.mjs。已确认只从小程序老师角色的“我的账号”移除“切换机构”入口，保留返回工作台及校区和所属机构信息，复测其他两角色入口。

MODIFY apps/mini-program-taro/src/components/teacher-leaves.tsx、apps/mini-program-taro/test/home-header-navigation.test.mjs。复现并修复老师工作台切回后请假结果误报，隐藏时清理数据与中止旧回执，重新核对相同校区中的有效老师身份。账号分角色导航测试复用同一页面挂载工具，替代上一项计划的 account-page.test.mjs 编辑。

MODIFY apps/mini-program-taro/src/pages/parent/binding/index.tsx、apps/mini-program-taro/test/parent-binding-page.test.mjs、apps/user-web/src/app/web/parent/binding/parent-binding-panel.tsx、apps/user-web/src/pages/parent-consent.ts、apps/user-web/src/pages/parent-consent.test.ts、tests/e2e/user-web-next-parent-binding-invite.spec.mjs。隔离实测机构管理员可处理监护关系，普通老师无审核权限。家长端申请、等待、重绑和解除文案统一为机构审核，保留实际授权策略和学生请假流程。补充提交前后双端检查。

MODIFY apps/api/test/organization-licensing-http.test.ts。已按负责人决定变更停用及恢复语义。真实 HTTP 多机构回归中核对被停用机构会话、已选其他机构会话、恢复后旧登录、恢复后新登录，不放宽未选择机构、换校区或授权过期的原有断言。

CREATE apps/mini-program-taro/dist-qa20-next-mini/。本轮 1.0.27 在 artifacts/qa20/qa20-next/run 下独立编译并复核，保留之前的本地包和全部原始证据，不上传、不提审。

MODIFY apps/mini-program-taro/src/organization/public-boundary.tsx、apps/mini-program-taro/src/pages/staff/workbench/index.tsx、apps/mini-program-taro/src/pages/parent/home/index.tsx、apps/mini-program-taro/test/organization-pages.test.mjs、apps/mini-program-taro/test/home-header-navigation.test.mjs。按本轮要求调整同芯小程序页面顶部。选择已确认的同芯机构时，访客首页及家长首页显示“同芯智慧学园”，老师工作台显示“同芯教师助手”。保留其他机构的独立品牌、业务页标题、分享和正式机构名称，核验切换机构及 45 秒刷新。

MODIFY apps/mini-program-taro/src/community/panel.tsx、apps/mini-program-taro/test/action-styles.test.mjs。DevTools 实测管理员社区概览上的搜索框与固定导航重叠 2px。搜索移到顶部校区选择下方，保留固定底栏功能及编辑表单时防遮挡规则。在编译包重新测量输入框、选择器与按钮位置。

MODIFY apps/api/src/modules/licensing/store.ts、apps/api/src/nest/prisma-managed-account-editor.ts、apps/api/test/managed-account-edit.integration.test.ts、apps/api/test/organization-licensing-http.test.ts、packages/brand-assets/website-licensing-proxy.ts、tests/e2e/organization-licensing-web.test.mjs、apps/mini-program-taro/src/pages/organization/index.tsx、apps/mini-program-taro/test/organization-pages.test.mjs。负责人确认甲机构原登录继续可用，乙机构恢复后从甲切回乙也需重新登录。选择时核对该用户目标机构最近的停用、移除或恢复记录与登录时间，只对目标机构提示重新登录，保留原机构。校区编辑时补齐未选机构的旧会话回收。复用既有表和索引，不新增迁移、不改生产权限。以两个机构、多个设备、无选中机构、停用、调校、恢复、重登和两端错误回执验收。

MODIFY apps/api/test/organization-licensing.test.ts、tests/e2e/user-web-next-staff-monthly-invite.spec.mjs。以受限运行角色检验恢复后的旧登录与新登录，不扩大数据库读取权限。月报测试等工作进度加载后再进页，保留网络错误断言，快速切换另测。

CREATE apps/mini-program-taro/dist-qa20-final-mini/。按本轮变更生成 1.0.27 本地候选，校验与隔离模拟包的区别并单独核验，保留原包。

MODIFY scripts/local-release-preflight.test.mjs。发布检查已收集 63 个小程序测试文件，补上旧清单漏计的 staff-sync.test.mjs，明确检查角色首页、机构切换和家长绑定。

MODIFY apps/api/src/modules/pickup/prisma-pickup-exception.service.ts、apps/api/test/prisma-pickup-exception.integration.test.ts。隔离 PostgreSQL 四路同时上报同一接送异常，部分冲突以 P2010 封装而未映射 409。复用已有冲突识别，测试保留其他数据库错误、仅成功一次及离校凭据不变。

MODIFY apps/mini-program-taro/test/organization-access.test.mjs。验证小程序真实会话在切换被拒后重读原机构、丢弃过期请求、只给原机构发送后续业务请求，重新登录后才进入恢复的机构。

MODIFY apps/user-web/src/local-synthetic/parent-fees-invite-client.ts、apps/user-web/src/local-synthetic/parent-fees-invite-client.test.ts。邀请家长费用页面在已审核后沿用旧演示提示，误称合成关系、只读。改为说明已更新及提交后仍需机构核对收款，保留独立演示流程和所有数据校验。

**本地复核结果（2026-12-20）**

- 依负责人确认，乙机构成员停用或移除时撤除已选乙和未选机构的旧会话。乙恢复后，原设备需重登，从甲切回乙也需重登，已选甲的会话仍能使用甲。隔离库受限角色、三个浏览器会话、网页与小程序切换提示和后续请求均已复测。校区或权限变更若更新目标成员版本，也可能要求重登。另修复老师工作台返回时的校区误报、接送异常并发错误、家长绑定和费用误导文案、管理员搜索框与底栏交叠。小程序首页与家长首页显示「同芯智慧学园」，教师首页显示「同芯教师助手」，老师账号页取消切换机构按钮。
- 本轮 15 项本地检查分组执行，退出码均为 0。用户端 65、管理端 21 项浏览器检查通过。临时 PostgreSQL 的 54 组 187 项均通过，包括普通接口运行时需数据库的 14 项。另完成七个模拟账号流程及 108 项导航检查。99 组网页角色与页面组合在四种宽度下共测量 396 次，家长电话框与保存按钮间隔均为 16 像素，另复测底部和顶部浮动控件各 60 次。线上仅匿名只读核对 89 条路由、173 份文件、9 项公开接口和 6 项访客限制。
- 小程序本地测试 471 项通过。模拟器与 iPhone 的隔离模拟账号包各覆盖 49 页、61 次访问、145 个输入或选择控件及 363 个按钮。留存包与开发者工具副本的 226 份候选文件逐项一致，模拟器与 iPhone 另复核首页及四个公开页面、四角和轮播。60 张图片仅逐一核对线上响应头。未用真实身份办理业务，未查真实学生资料，未连接生产数据库。
- 额外检查仍有历史失败，涉及旧依赖及路径、原生小程序旧页面、旧导航脚本和全仓代码规范。现行导航另行复测，通过项未抵销旧脚本失败。本轮 38 个代码和测试文件未新增规范问题。完整记录见本地 artifacts/qa20/report.html 和 artifacts/qa20/evidence.json，清单列出命令、文件和 146 份证据的摘要。报告已在 320、390、768、1365 像素宽度下复核全部展开的 310 行内容。
- 本轮未推送、未部署、未上传或提审。1.0.27 继续保留在 artifacts/qa20/mini/Tongxin-1.0.27/，文件清单 SHA-256 为 1f977f95e170cda302db2ef3644e05b9ca4ddbed3934b57d1f9634159b6d6298。待确认 1.0.26 通过审核后再按发布条件处理。报告 SHA-256 为 2b3b09c10fb6fb83d683e8c3726559e51f522b8f18615a6ba50b13575cbd881d，验证清单 SHA-256 为 80d8b1b5e62a2d2faccdff3250bf3b496f6a2be1fcf79264e8efb6d0d8a149b3。

### TX-LINK-ROUND · 家长绑定上线与小程序相框复测

基线 d5c0bbbd4e30d14f590212a02ef947a6424f239c。复现照片上角错误，将圆角限定在播放窗口，验证轮播与登录隔离。核对 15 项本地验证、同包开发者工具与 iPhone 复测，按负责人指示推送指定分支并向既有网站发布家长绑定修复。发布后检查页面、资源与接口，家长流程仅使用隔离模拟数据。不读生产库，不改权限或网关。1.0.27 本地留存，1.0.26 通过前不上传、不送审。

MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、apps/mini-program-taro/src/pages/visitor/home/index.css、apps/mini-program-taro/test/visitor-day-flow.test.mjs。CREATE 仅本地 artifacts/tx-link-round/ 下的构建与复核工具、产物及回执，apps/mini-program-taro/dist-tx-link-round-mini/。回退仅限本轮写集和部署前网站版本。

### TX-PARENT-LINK · 家长查看已绑定学生

基线 b362f6bc8e766f585a5433fc5aa66a67990d82f0，上一轮表单修复已核对指定远端。本轮按负责人反馈，修复网站和小程序已有绑定但无新邀请时的展示，单独验证新申请、已解除和数据不一致时的边界。先模拟复现，再修改并跑类型检查、客户端测试、浏览器回归和隔离构建。只使用合成数据与现有授权查询，不接入真实账号、学生或数据库，不改服务权限。小程序 1.0.27 仅本地留存，1.0.26 通过之前不得上传或提审。

MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、apps/user-web/src/pages/parent-consent.ts、apps/user-web/src/app/web/parent/binding/page.page.tsx、apps/user-web/src/app/web/parent/binding/parent-binding-panel.tsx、apps/user-web/src/pages/parent-consent-invite.test.ts、tests/e2e/user-web-next-parent-binding-invite.spec.mjs、apps/mini-program-taro/src/pages/parent/binding/index.tsx、apps/mini-program-taro/test/parent-binding-page.test.mjs。CREATE 仅本地未跟踪的 artifacts/tx-parent-link/ 下的隔离模拟项目、测试构建、核验脚本与回执，apps/mini-program-taro/dist-tx-parent-link-mini/、apps/user-web/.next-tx-parent-link-user-web/ 为独立构建输出。不得改写旧包。回退限定本节写集。

CREATE 追加仅本地 artifacts/tx-parent-link-final/、apps/mini-program-taro/dist-tx-parent-link-final-mini/、apps/mini-program-taro/dist-tx-parent-link-demo-mini/，用于保留首轮包和复测轮的独立构建、无网络模拟项目。CREATE 本地 apps/api/.dist-tx-parent-link-api/、apps/admin-web/.next-tx-parent-link-admin-web/，供网页端完整联测使用。

定位与修复。机构为家长建档时会建立已通过的申请及有效关系，新邀请可以为空。原网页用邀请列表校验全部历史申请，导致这类账号误报连接错误。原小程序在邀请为空时无法显示已绑定孩子的姓名。现使用原有的本校区关系展示查询，按学生和申请核对有效关系，单独校验申请资格。网页去掉正式账号的试用提示。刷新失败清除旧显示，关系解除后不保留原关系中的姓名，未新增权限或业务写入。

本地验证。先复现上述两端问题和刷新失败时的残留状态。通过 48 项定向测试（含小程序套件内的相关项目），以真实建档函数、关系查询和内存模拟数据复核 0 个邀请和 1 个孩子。网页联测首次缺少隔离构建，补齐后月度测试还需独立本机库。用同一套件和临时库重跑通过 65 项，库已停止。另核对已绑定账号的 1280、390、320 像素页面，无重复申请。小程序通过 466 项，微信开发者工具隔离模拟页 6 项检查通过。首轮输出目录已有保护，另建目录打包后复核 226 个文件，仅家长绑定页脚本与表单版有差异。同包模拟器检查未登录转登录页和五个访客页面通过。未用真实家长账号，未在 iPhone 上复测本次新增的绑定修复，旧版真机回执不沿用。

当前版本。15 项本地矩阵中复跑 9 项，其余 6 项针对未修改的 API 和管理端，核对并复用已有成功回执。记录见 artifacts/tx-parent-link/release/hold.json，1.0.27 最新本地候选为 artifacts/tx-parent-link/release/Tongxin-1.0.27/，清单 SHA-256 为 e1722a4d4892d28941b518b4bb6583a3454f0b019d397df070fab1e5ec444851。前一份仅含表单调整的本地包已被本次候选取代，不用于提审。当前仅保存本地绑定修复，未部署、上传或提审。待确认 1.0.26 通过后，复核当时后台状态、最新代码及同包真机，再按负责人安排上传和提交审核。

### TX-MINI-FORM-AUDIT · 小程序表单与按钮间距

基线 1dc86fb91dd383a28a814384c35b099a523ec128。按负责人要求检查小程序全部注册页和共用表单，查找按钮与输入框、文本域或选择器贴合、覆盖或挤压，复现后只修正对应布局，模拟器和 iPhone 复测。仅用访客、未登录状态及隔离的模拟数据和无网络布局样例，不提交业务数据，不读取真实账号内容，不上传提审。

MODIFY PLANS.md、docs/exec-plans/active/project-completion.md。CREATE 仅本地 artifacts/tx-mini-form-audit/ 下的巡检、编译、模拟布局项目、终端复测脚本与脱敏回执，apps/mini-program-taro/dist-tx-mini-form-audit-mini/ 及 apps/mini-program-taro/dist-tx-mini-form-check-mini/ 为独立构建与开发者工具目录。产品及测试具体写集按定位结果在本节补充后实施。

MODIFY apps/mini-program-taro/src/pages/parent/home/index.css、apps/mini-program-taro/src/directory/panel.tsx、apps/mini-program-taro/src/directory/people-search.tsx、apps/mini-program-taro/src/pages/staff/pickup/index.css、apps/mini-program-taro/src/pages/staff/arrivals/index.tsx、apps/mini-program-taro/src/community/panel.tsx、apps/mini-program-taro/src/community/dashboard.css、apps/mini-program-taro/test/action-styles.test.mjs。初查已复现家长搜索、学生联系人和接送异常按钮贴边，登记到校更正和校区编辑时底部操作可能遮挡控件。按已有布局留出间距并在编辑期间让提交或导航随表单排列，保留按钮与业务逻辑。

真机复测增补 MODIFY apps/mini-program-taro/src/pages/account/index.css、apps/mini-program-taro/src/directory/people-search.css、apps/mini-program-taro/src/pages/staff/daily-report/index.css。iOS 宽 393 像素时，账号、共用人员搜索和日报日期的 12 至 13rpx 间距实测仅 6 像素，增至 16rpx 并在上述测试文件覆盖。CREATE 独立复测日志 artifacts/tx-mini-form-r2/run/、构建 apps/mini-program-taro/dist-tx-mini-form-r2-mini/ 及其开发者工具副本 apps/mini-program-taro/dist-tx-mini-form-r2check-mini/。

聚焦检查补充。家长电话卡片在视口下沿时保存按钮会被底部导航覆盖，聚焦后自动滚动到当前卡片，在已列的 directory/panel.tsx 和 action-styles.test.mjs 处理。CREATE 复测日志 artifacts/tx-mini-form-r3/run/、独立构建 apps/mini-program-taro/dist-tx-mini-form-r3-mini/ 及开发者工具副本 apps/mini-program-taro/dist-tx-mini-form-r3check-mini/。

本地复测通过。类型、构建和 464 项测试通过。49 个页面的 135 处输入或选择控件定义在隔离布局样例中覆盖，四种宽度 196 组及六页补充 360 组检查通过。微信模拟器和 iPhone 各复测 49 个样例共 621 个控件。iPhone 实测键盘高度 329 像素，电话输入框与保存按钮相距 10 像素，聚焦后保存按钮到底部导航约 90 像素。受限角色仅模拟数据，未执行真实登录或业务写入，未上传或提审。最终构建清单 SHA-256 为 bfba0f64c01b3365020ad2f6c79413297ff7c2ae95268e81a186777d48934420，见 artifacts/tx-mini-form-audit/report.md。

负责人要求推送本轮优化，并把 1.0.27 暂存本地。沿用 origin 的 feature/phase-1b-task-19-final-delivery-acceptance 分支。CREATE 仅本地 artifacts/tx-mini-form-audit/hold-1027/ 下的发布前核对、隔离项目和记录。1.0.26 仍在审核，明确通过后才可按要求上传并提交 1.0.27 审核，不撤回或重复提交。后续如有修订，仅选用最终复核通过的本地包。

### TX-FORM-TOOLS · 网页表单上线后复测修正

负责人要求上线后全面复核并修复复测。基线 8da956c97b548cdb8bcae826bb395c05784ce25b。从相同发布包与模拟账号复现通用「自定义选项」浮在上一行输入框或站内信息上方。原联系电话与名单保存同步通过。仅为网页选择框的辅助按钮留出位置，保留选项添加、删除、置顶、键盘与校区权限。

MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、apps/user-web/src/app/select-tools.tsx、packages/brand-assets/workspace-standard.css、tests/e2e/website-supply-workflow.spec.mjs。CREATE 仅本地 artifacts/tx-form-tools/ 下的测试、打包、部署与复核脚本和回执，apps/user-web/.next-tx-form-tools-user-web/、apps/admin-web/.next-tx-form-tools-admin-web/、apps/api/.dist-tx-form-tools-api/ 为隔离构建目录。复核受影响网页、15 项发布记录及同包开发者工具结果，沿用原目标推送网站补丁，检查线上状态与隔离账号交互。无小程序、接口、生产数据或权限变更。

### TX-WEB-FORM-GAP · 网页表单间距

MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、packages/brand-assets/web-interface.css、tests/e2e/campus-directory.spec.mjs。CREATE 仅本地 artifacts/tx-web-form-gap/ 下的检查脚本、日志和复核结果，apps/user-web/.next-tx-web-form-gap-user-web/、apps/admin-web/.next-tx-web-form-gap-admin-web/、apps/api/.dist-tx-web-form-gap-api/ 为隔离构建目录。

按家长首页反馈复现联系电话输入框与保存按钮贴合，排查用户网页和管理网页同类控件。仅修正已定位的间距问题。用隔离模拟账号复测桌面、窄屏及焦点状态，验证保存与名单同步，检查两端的构建、类型及样式影响。不接触真实数据，不改业务权限、接口或在审小程序。

复现后追加 MODIFY apps/user-web/src/app/web/staff/learning/learning-review-panel.tsx、apps/user-web/src/app/organization/organization.module.css、packages/brand-assets/website-people-search.css。学习跟进的日期和刷新按钮间隔为 0，机构邀请和授权表单为 6.4px，人员搜索为 6px。复用现有网格并调整相邻间距，保留原有横排和纵排。

窄屏进一步复现底部浮动入口遮挡已聚焦字段。追加 MODIFY packages/brand-assets/website-navigation.tsx，仅在表单焦点与站内信息按钮相遇时，将控件滚到可用区域；保留入口位置和弹窗行为。检查组织管理的多字段分组及下方按钮。

本地复核通过。用户端及管理端构建、类型检查、Lint 均通过。65 项用户网页、21 项管理网页、名单同步与访客联系各 1 项通过。另以模拟账号检查 99 个页面与角色组合，4 种宽度共 396 次。联系电话与保存按钮相隔 16px，含焦点外框仍有 10px 净空。详见 artifacts/tx-web-form-gap/report.md。本轮仅网页本地优化，未推送或部署。

负责人追加要求推送、部署并全面复核。基线 b98a56363ce9e5870ad15135dd2d59bf6d9028a5，沿用已配置的 GitHub 发布分支和腾讯云网站目标。CREATE 仅本地 artifacts/tx-web-form-gap/linux/、artifacts/tx-web-form-gap/release/ 下的校验、打包、上线和复测脚本及回执。复核 15 项发布结果及未变化的小程序同包记录。核对正式包哈希及线上旧版，分批验证并切换用户和管理网站，保留回退版本。上线后匿名只读核验线上文件、页面、导航和访问限制，模拟数据复核角色页面与表单，不改动生产业务数据、接口或在审小程序。

### TX-STAFF-126 追加 · 保留标志内的黄色图案

MODIFY apps/mini-program-taro/test/home-header-navigation.test.mjs，检查相框白色和黄色两层均为装饰，均不能触发跳页。

MODIFY apps/mini-program-taro/src/pages/visitor/home/index.tsx、apps/mini-program-taro/src/pages/visitor/home/index.css、apps/mini-program-taro/test/visitor-day-flow.test.mjs。沿用原始 LOGO，在相框内保留黄色图案，标志向左上略移，右侧白字、绿底、其他位置品牌图及业务保持不变。CREATE 本地 artifacts/tx-staff-126r5/、apps/mini-program-taro/dist-tx-staff-126{r5,v5}-mini/。1.0.26 仅提审最新包，同包核对模拟器与 iPhone，R4 仅作对照。

### TX-STAFF-126 追加 · 白色标志和标语

MODIFY apps/mini-program-taro/src/pages/visitor/home/index.css、apps/mini-program-taro/test/visitor-day-flow.test.mjs。仅将相框的标志与右侧两行字改成白色，保留标志内的镂空、上下同绿及其他位置现有标志，随工作台高度修正一起验证并打包 1.0.26。

### TX-STAFF-126 复测 · 工作台按钮高度

MODIFY apps/mini-program-taro/src/pages/staff/workbench/index.css、apps/mini-program-taro/test/staff-sync.test.mjs，移除首页返回和刷新按钮对通用高度的覆盖。CREATE 本地 artifacts/tx-staff-126r4/、apps/mini-program-taro/dist-tx-staff-126{r4,v4}-mini/。验证四档宽度、重跑 Mini 三项与同包设备检查，复用相同网站与服务端结果。

### TX-STAFF-126 追加 · 相框同色

修改 apps/mini-program-taro/src/pages/visitor/home/index.css 和 apps/mini-program-taro/test/visitor-day-flow.test.mjs。顶部与绿色底边共用底色，提升标志和标语对比度。CREATE 本地 artifacts/tx-staff-126r3/、apps/mini-program-taro/dist-tx-staff-126{r3,v3}-mini/。复用无变更的网站、接口验证，重新执行 Mini 三项、开发者工具与真机核验后提审。

### TX-STAFF-126 · 老师小程序与家长网页

基线 5a6ef7846。按负责人 13 项及补充选项，家长只读当前有效绑定，老师小程序简化导航、统一按钮、调整搜索和相框，接送现场核对两项，系统复核有效授权。新增仅当前老师和校区最近 20 条已核验记录的只读接口及网关，兼容旧版。仅用隔离模拟数据，无数据库迁移、权限扩大或真实业务写入。复查发布矩阵、产物哈希、开发者工具和 iPhone 后使用 1.0.26 上传提审，不撤回在审版本。
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、apps/user-web/src/app/web/account/account-panel.tsx、apps/user-web/test/next-user-web-account-browser.mjs。网页隔离于 tx-126-parent-web/student-care。
- MODIFY apps/api/src/modules/pickup/prisma-parent-pickup.service.ts、apps/api/src/nest/{api-tokens,parent-pickup.controller}.ts、apps/api/test/{parent-pickup-controller.test,prisma-parent-pickup.integration.test}.ts、docs/operations/trial-mini-api.nginx.conf、scripts/staff-mini-gateway.test.mjs、packages/contracts/openapi/v1.json、packages/contracts/test/schema.test.ts、packages/contracts/src/mini-usage-guide.ts、docs/user-guides/mini-program.md。
- MODIFY apps/mini-program-taro/src/{app.css,components/staff-jobs.tsx,components/supply-panel.tsx,directory/panel.tsx,directory/people-search.css,pickup/parent-pickup.ts,pages/auth/login/index.tsx,pages/account/index.tsx,pages/usage-guide/index.tsx,pages/visitor/home/index.tsx,pages/visitor/home/index.css}、apps/mini-program-taro/src/pages/staff/{arrivals,attendance,care-record,child-monthly,daily-report,health-report,learning,leave,monthly,notices,pickup,students,supplies,workbench}/index.tsx、apps/mini-program-taro/src/pages/staff/{workbench,pickup}/index.css。小程序隔离于 tx-126-staff-mini/student-care。
- MODIFY apps/mini-program-taro/test/{home-header-navigation,visitor-day-flow,staff-sync,staff-workbench-pages,staff-monthly-page,pickup-pages,pickup-client,usage-guide,account-page}.test.mjs。CREATE artifacts/tx-staff-126/ 下本地核验与发布脚本、脱敏回执、隔离测试与构建输出。新增路径在实施前补记，不纳入既有改动及其他任务产物。
- MODIFY apps/mini-program-taro/test/{mini-experience,navigation}.test.mjs，区分老师与其他角色底栏，并验证共用返回入口在单独打开时仍能回工作台。
- CREATE packages/contracts/dist-tx-staff-126/ 下的隔离契约类型、JS 文件和测试输出，另有 tx-staff-126 命名的 15 项矩阵构建目录，仅本地复核。
- CREATE 本地隔离构建与调试副本 artifacts/tx-staff-126r2/run/、apps/mini-program-taro/dist-tx-staff-126{r2,dev}-mini/。

### TX-NAV-1218 · 老师顶部导航精简

基线 83c68011b。移除老师页面顶部的「老师工作台」「我的账号」及空导航，保留学园标识、工作菜单和右下角站内信息。家长、访客及机构管理入口保持原状。按负责人明确要求，校验通过后推送指定分支并部署既有网站，不更改小程序、权限、生产数据或接口。
- MODIFY PLANS.md、apps/user-web/src/app/web/visitor/site-header.tsx、apps/user-web/src/styles/user-web.css、apps/user-web/test/next-user-web-account-browser.mjs、docs/exec-plans/active/project-completion.md、tests/e2e/campus-directory.spec.mjs、tests/e2e/user-web-next-admin-staff-tasks.spec.mjs。
- CREATE artifacts/tx-nav-1218/ 下的本地测试、打包与部署脚本、回执及配套隔离构建输出。验证老师页、账号往返、电脑与窄屏布局及其他身份，复核发布矩阵、构建哈希、线上匿名访问和旧版回退条件。

### TX-INBOX-1218 · 全站右下角站内信息

基线 33e001e35。网站所有页面显示单一「站内信息」入口，固定于右下角。移除任务卡和顶栏重复入口，保留刷新任务。公开页面未登录时提供登录引导，角色信息仍按原授权读取。避开短片控制、页底操作与安全区。仅网站界面及相应验证，无数据库、小程序、网关或线上变更。
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、apps/user-web/src/app/layout.page.tsx、apps/user-web/src/app/web/site-inbox.tsx、apps/user-web/src/app/web/visitor/site-header.tsx、apps/user-web/src/app/web/visitor/welcome-film.module.css、apps/user-web/src/app/web/staff/workbench/staff-workbench-panel.tsx、apps/user-web/src/app/web/staff/workbench/staff-workbench.module.css、apps/user-web/src/styles/user-web.css、apps/admin-web/src/app/layout.page.tsx、apps/admin-web/src/app/admin-shell-frame.tsx、apps/admin-web/src/app/admin-shell.css、apps/admin-web/src/app/admin-site-inbox.tsx、packages/brand-assets/web-interface.css、apps/admin-web/test/next-admin-shell-browser.mjs、tests/e2e/user-web-next-admin-staff-tasks.spec.mjs、tests/e2e/user-web-next-visitor-public.spec.mjs。
- CREATE apps/user-web/src/app/inbox-button.tsx、artifacts/tx-inbox-1218/ 下本地验证脚本、回执及对应隔离构建产物。检查合成角色、未登录访问、弹窗开关、滚动定位、桌面和窄屏遮挡。验证网页类型、Lint、构建和浏览器回归。
- 2026-12-18 本地复核 PASS。网站和管理端类型、Lint 和构建通过。82 个直接响应页面各有一个入口，8 个重定向另计，18 组页面与身份组合在 3 种宽度下通过。已修正窄屏页脚遮挡。通过本地模拟数据复核家长通知、任务、请假审批、管理员留言及权限隔离。记录在 artifacts/tx-inbox-1218/report.md。本次仅保存本地版本，未推送或部署。

### TX-PICKUP-1218 · 2026-12-18 本人动态接送码与临时委托

基线 4dbf57f98。负责人要求网站及小程序同步，合并 TX-GUIDE-1218。本人一键出码，临时委托仅限指定学生、被委托人和同日时段，核对、作废、重发、离校和跨校区边界保留。旧客户端按旧契约兼容。只用隔离模拟数据，发布前复查迁移、网关、同一候选包的 15 项与开发工具验证。发布沿用现有目标和可回退版本。
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、apps/api/src/modules/pickup/prisma-parent-pickup.service.ts、apps/api/src/nest/parent-pickup.controller.ts、apps/api/src/nest/api-tokens.ts、apps/api/test/parent-pickup-controller.test.ts、apps/api/test/prisma-parent-pickup.integration.test.ts、apps/api/prisma/schema.prisma、apps/api/src/generated/prisma/{enums,internal/class,internal/prismaNamespace,internal/prismaNamespaceBrowser,models/PickupAuthorization}.ts、docs/operations/trial-mini-api.nginx.conf。
- MODIFY apps/user-web/src/app/api-local/[...path]/handler.ts、apps/user-web/src/app/web/parent/pickup/{parent-pickup-panel.tsx,parent-pickup.module.css}、apps/user-web/src/app/web/staff/pickup/{staff-pickup-panel.tsx,staff-pickup.module.css}、apps/user-web/src/local-synthetic/parent-pickup{,.test}.ts、apps/user-web/test/parent-pickup-browser.mjs、tests/e2e/user-web-next-{parent,staff}-pickup.spec.mjs。网页隔离于 tx-pickup-1218-web/student-care。
- MODIFY apps/mini-program-taro/src/pages/{parent,staff}/pickup/index.{tsx,css}、apps/mini-program-taro/src/pickup/parent-pickup.ts、apps/mini-program-taro/test/pickup-{client,pages}.test.mjs。小程序隔离于 tx-pickup-1218-mini/student-care。
- MODIFY packages/contracts/src/{website,mini}-usage-guide.ts、docs/user-guides/{website,mini-program}.md。CREATE apps/api/prisma/migrations/202612180004_temporary_pickup/migration.sql、artifacts/tx-pickup-1218/ 下核验脚本、清单及回执、artifacts/txp18*/ 及对应命名构建产物。其他文件实施前追加到本节。
- CREATE packages/contracts/src/credential-qr.ts，MODIFY apps/mini-program-taro/src/pickup/credential-qr.ts、scripts/staff-mini-gateway.test.mjs。复用既有离线编码器，GET 接送列表启用第 3 版响应，限定新增出码接口。
- MODIFY docs/operations/trial-web-backend.nginx.conf、packages/contracts/openapi/v1.json、apps/user-web/test/api-local-proxy.test.mjs，必要时 CREATE docs/operations/temporary-pickup-privileges.sql。
- MODIFY packages/contracts/test/schema.test.ts、apps/mini-program-taro/src/auth/invite-session.ts、apps/mini-program-taro/test/invite-session.test.mjs，补充接口契约和版本路由回归。
- CREATE packages/contracts/dist-txp18/ 下的隔离类型及契约单测产物，验证结束后不纳入提交。

### TX-GUIDE-1218 · 网页使用指导

基线 4dbf57f98。按本轮要求移除网页使用指导标题区的「返回工作台」按钮，保留角色导航与指导章节。接送核验仅核对现有操作，不改业务逻辑。
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、apps/user-web/src/app/web/usage-guide/page.page.tsx、packages/brand-assets/website-usage-guide.tsx、packages/brand-assets/website-usage-guide.css、packages/brand-assets/web-interface.css。
- CREATE artifacts/tx-guide-return-1218/check.cjs、artifacts/tx-guide-return-1218/result.json。用本地模拟身份检查指导区、章节展开和导航，运行现有指导测试及网页类型检查。无远端变更。

### TX-STAFF-1218 · 2026-12-18 网站及小程序教师工作、请假与成长记录

负责人本轮八项及小程序同步，网站合并 TX-WEB-1218 及 TX-TEACHER-1218 推送部署。基线 380841593。先按模块列写集，再用隔离模拟数据检查名单自动刷新与在编内容、导航、照片授权隔离、申请审批和消息、双端构建与发布门禁。仅向既有核准目标发布通过验证的内容，正式迁移需单独批准。禁止真实儿童信息、密钥及无关工作树变更。回退至已核对的上一版本，保留数据和其他变更。小程序在隔离工作树 tx-staff-1218/student-care 实施，再按清单整合。
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md。CREATE artifacts/tx-staff-1218/ 内验证脚本、结果和发布记录，artifacts/tx18s*/run/ 和现有构建工具对应 .next-tx18s*、.dist-tx18s*、dist-tx18s* 隔离产物。
- 网页名单及导航 MODIFY apps/user-web/src/app/web/directory-panel.tsx、apps/user-web/src/app/web/staff/{arrivals,attendance,binding,care,care-review,child-monthly,daily,learning,leave,monthly,pickup,students,supplies,workbench}/page.page.tsx、apps/user-web/src/app/web/staff/{staff-navigation.tsx,library-panel.tsx,workbench/staff-attendance-summary.tsx}、apps/user-web/src/styles/user-web.css、apps/user-web/src/local-synthetic/invite-session.test.ts、packages/contracts/src/{website-role.ts,website-usage-guide.ts}、tests/e2e/{campus-directory.spec.mjs,user-web-next-admin-staff-tasks.spec.mjs}。CREATE apps/user-web/src/app/web/staff/staff-page.tsx。
- 教师请假 MODIFY apps/api/src/modules/teacher-attendance/{service.ts,projection.ts}、apps/api/src/nest/teacher-attendance.module.ts、apps/api/test/teacher-attendance.test.ts、packages/contracts/src/teacher-attendance.ts、packages/brand-assets/website-teacher-attendance-proxy.ts、apps/user-web/src/app/web/{site-inbox.tsx,staff/attendance/attendance-panel.tsx}、apps/admin-web/src/app/{admin-site-inbox.tsx,admin/teacher-attendance/attendance-panel.tsx}、tests/e2e/teacher-attendance.spec.mjs。CREATE apps/api/prisma/migrations/202612180002_teacher_leave_requests/migration.sql、apps/api/src/modules/teacher-attendance/leaves.ts、packages/brand-assets/teacher-leaves.tsx。
- 补充网站 MODIFY apps/user-web/src/app/web/{account/page.page.tsx,usage-guide/page.page.tsx,visitor/site-header.tsx,staff/roles.css,parent/leave/leave-panel.module.css}。
- 小程序 apps/mini-program-taro/ 下 MODIFY src/app.css、src/components/staff-menu.ts、src/components/supply-panel.tsx、src/components/supply-panel.css、src/supplies/supply-workflow.ts、src/directory/panel.tsx、src/attendance/staff-attendance.ts、src/care-record/care-record.ts、src/pages/parent/care-record/index.tsx、src/pages/admin/operations/index.tsx、src/pages/staff/students/index.config.ts、src/pages/staff/attendance/index.config.ts、src/pages/staff/attendance/index.css、src/pages/staff/{workbench,arrivals,attendance,care-record,child-monthly,daily-report,health-report,learning,leave,monthly,notices,pickup,students,supplies}/index.tsx、test/{staff-workbench-pages,staff-attendance,supply-workflow,care-record,care-record-pages}.test.mjs。CREATE src/components/staff-jobs.tsx、src/components/teacher-leaves.tsx、src/attendance/teacher-leaves.ts、test/staff-sync.test.mjs。
- 账号面包屑补充 MODIFY apps/user-web/src/app/web/account/account-panel.tsx。
- 请假错误提示补充 MODIFY apps/api/src/modules/teacher-attendance/rules.ts。
- 小程序请求参数补充 MODIFY apps/mini-program-taro/src/auth/invite-session.ts、apps/mini-program-taro/test/invite-session.test.mjs。
- 小程序测试补充 MODIFY apps/mini-program-taro/test/staff-menu.test.mjs。
- 成长记录及网关 MODIFY packages/contracts/src/care-record.ts、apps/api/src/{modules/care-records/prisma-care-record.service.ts,nest/care-record.controller.ts}、apps/api/test/prisma-care-record.integration.test.ts、apps/user-web/src/local-synthetic/{invite-staff-care-client.ts,parent-care-invite-client.ts}、apps/user-web/src/app/{api-local/[...path]/handler.ts,web/staff/care/staff-care-panel.tsx,web/staff/care-review/staff-care-review-panel.tsx,web/parent/home/parent-home-panel.tsx}、apps/admin-web/src/app/{api/admin/[...path]/handler.ts,admin/care-record-review/care-record-client.ts,admin/care-record-review/care-record-review-panel.tsx}、docs/operations/trial-mini-api.nginx.conf、tests/e2e/user-web-next-staff-care-invite.spec.mjs。CREATE apps/api/prisma/migrations/202612180003_care_photo/migration.sql、apps/api/src/modules/care-records/care-photo.ts、apps/user-web/src/app/web/staff/care/photo-input.tsx、packages/brand-assets/care-photo.tsx、scripts/staff-mini-gateway.test.mjs。
- 补充 MODIFY packages/contracts/src/teacher-attendance-view.ts 限定站内消息字段。
- 新表最小权限 CREATE docs/operations/teacher-leave-privileges.sql、docs/operations/care-photo-privileges.sql。
- 复用校区私有介质加密和独立用途标识，补充 MODIFY apps/api/src/modules/campus-content/private-media.ts、apps/api/src/nest/production-api-options.ts。
- 小程序菜单测试补充 MODIFY apps/mini-program-taro/test/{child-monthly-pages,health-incident-pages,home-header-navigation,leave-pages,mini-experience,pickup-pages,staff-monthly-page,staff-daily-pages,usage-guide}.test.mjs，仅适配共享来源，保留既有导航断言。
- 小程序照片按需查看 CREATE apps/mini-program-taro/src/components/care-photo.tsx。
- 小程序导航补充 MODIFY apps/mini-program-taro/test/helpers/{staff-monthly-page-harness,child-monthly-page-harness}.mjs，补充测试组件依赖。
- 教师菜单对应使用指南 MODIFY docs/user-guides/website.md。
- 补充 MODIFY apps/mini-program-taro/config/index.ts 减少中文转义体积，检查包体及全部资源哈希。API 生成步骤造成的 apps/api/src/generated/prisma/{client.ts,browser.ts,models/{LicensingPlatformOwner,LicensingRequestReceipt,OrganizationAdminInvitation,OrganizationAuthorizationEvent,OrganizationLicense,OrganizationLicenseCode}.ts} 仅还原本轮生成行尾空白后重编，不提交生成差异。
- 补充 MODIFY tests/e2e/user-web-next-parent-staff-leave.spec.mjs，半天假修改后实际输入值、校验、提交与点击位置稳定再点击，保留全部回执断言。
- 复现 320px 编辑日期聚焦时全局平滑滚动导致提交点击落空。MODIFY apps/user-web/src/app/web/parent/leave/leave-panel.tsx 使用无滚动聚焦并立即定位。保留时间和回执校验。
- 随本轮整合前次小程序用户已确认的首页相册及绘本源码，保留原改动 MODIFY apps/mini-program-taro/src/organization/public-boundary.tsx、apps/mini-program-taro/src/pages/visitor/{activities/index.tsx,activity-detail/index.css,activity-detail/index.tsx,home/index.css,home/index.tsx,institution/index.config.ts,institution/index.css,institution/index.tsx}、apps/mini-program-taro/test/{home-header-navigation,organization-pages,visitor-activities,visitor-day-flow,visitor-public-info}.test.mjs。纳入已有 CREATE apps/mini-program-taro/src/assets/school-day/album-frame.jpg（项目所需，按制品核验）。其余既有文件不纳入。
- CREATE docs/operations/supply-options-privileges.sql 限定对物资新列的读写权限。仅在本地模拟库验证，正式执行须有本轮授权。
- 补齐小程序预约与网站同源校区选项，MODIFY apps/mini-program-taro/src/{pages/visitor/contact/index.tsx,public/campus-content-client.ts,public/use-campus-activities.ts}、apps/mini-program-taro/test/visitor-public-info.test.mjs、docs/operations/trial-mini-api.nginx.conf、scripts/staff-mini-gateway.test.mjs。只取网页同源已核准校名，旧接口兼容保留。
- 本地复验 2026-12-18。API 类型与 schema 通过，清除生成行尾差异后重编和回归通过，14 组隔离库共 29 项。双站类型、Lint、构建、用户站 65 项及管理站 21 项通过。另测名单自动更新、物资、考勤审批及站内反馈、带图保存回看、窄屏修改请假。新权限 SQL 按受限角色 28 项通过。小程序类型、451 项测试及 2,002,735 字节构建通过，制品 SHA-256 b0b094bfa4ccef3a1b9018f9f63786e4a6aa1f121c9adf5809ed86bdf8792ba5。实机、正式迁移、网关及上线状态以 artifacts/tx-staff-1218/report.md 最终记录为准。

### TX-TEACHER-1218 · 2026-12-18 网站打卡与自定义选项

依据负责人补充的三项要求。仅网站与配套接口的本地修改。用模拟账号验证待打和异常定位入口、缺卡纠错、校区共用和自定义物资用途的填写、回读、审核与校区隔离、两端选择器增删和布局。受权限约束的选项只管理个人常用项。保留上一轮改动，不动真实数据、小程序或线上环境。仅创建本地数据库迁移脚本并在临时库验证，正式迁移和上线另行授权。权限或隔离不清时停止相关步骤。回退只还原本次写集的增量。
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、apps/user-web/src/app/web/staff/attendance/attendance-panel.tsx、apps/user-web/src/app/web/staff/supplies/supply-panel.tsx、apps/user-web/src/app/web/staff/supplies/supply-panel.module.css、apps/user-web/src/app/select-tools.tsx、packages/brand-assets/workspace-standard.css、packages/brand-assets/website-supply-proxy.ts、packages/contracts/src/supply-workflow.ts、apps/api/src/modules/supplies/prisma-supply-request.service.ts、apps/api/src/nest/supply-request.controller.ts、packages/contracts/test/supply-workflow.test.ts、apps/api/test/prisma-supply-request.integration.test.ts、tests/e2e/teacher-attendance.spec.mjs、tests/e2e/website-supply-workflow.spec.mjs
- CREATE apps/api/prisma/migrations/202612180001_supply_shared_options/migration.sql、apps/user-web/src/app/web/staff/supplies/supply-choices.tsx、artifacts/tx-teacher-1218/ 本轮验证脚本和记录，artifacts/tx18teach*/run/、apps/{user-web,admin-web}/.next-tx18teach*-{user-web,admin-web}/、apps/api/.dist-tx18teach*-api/ 为隔离测试产物，使用已有构建与验证工具。

- 补充 MODIFY apps/api/test/supply-request-http.test.ts、apps/admin-web/test/supply-proxy.test.mjs，验证部署模板会重写 Accept 时仍能传递物资用途，拒绝重复参数和伪造范围。
- 本地复验 PASS。合成数据下，网站回归 65 项、考勤与物资浏览器流程 2 项、接口 10 项、契约与网页代理及既有小程序兼容测试 12 项均通过。API、网站、管理端构建和两端类型检查、网站 Lint 通过。320、390、1366 像素检查了物资表单。待打行隐藏补卡，定位异常时保留单独入口。自定义物资及用途限当前标签页，受权限约束的选择器只增删当前页面常用项。临时库已停止，未正式迁移或发布。详见 artifacts/tx-teacher-1218/report.md。

### TX-WEB-1218 · 2026-12-18 网站导航、咨询与名单

负责人本轮六项要求及四张布局示例。基线 380841593c8904f662bdb725668375e58bef316d。仅网站与相应接口本地整改。用隔离生产构建测切页、桌面和手机布局，模拟账号验证名称展示与提交一致、角色权限及交互。保留介绍发布审核和租户边界，无线上读写、真实业务资料、小程序或发布动作。若涉及新权限、未核准资料或既有环境冲突则停止相关步骤。
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、apps/api/src/modules/campus-content/prisma-campus-introductions.service.ts、apps/api/src/nest/campus-content.module.ts、apps/api/src/nest/web-contact.module.ts、apps/api/src/nest/production-api-options.ts、packages/brand-assets/website-campus-content-proxy.ts、packages/brand-assets/web-interface.css、packages/brand-assets/website-navigation.tsx、apps/user-web/src/styles/user-web.css、apps/user-web/src/app/web/visitor/site-header.tsx、apps/user-web/src/app/web/visitor/campus-choice.tsx、apps/user-web/src/app/web/visitor/welcome-film.tsx、apps/user-web/src/app/web/visitor/route-view.tsx、apps/user-web/src/app/web/visitor/public-campus-content.ts、apps/user-web/src/app/web/visitor/information-pages.tsx、apps/user-web/src/app/web/visitor/contact-intent.tsx、apps/user-web/src/app/web/directory-panel.tsx、apps/user-web/src/app/web/login/login-panel.module.css、apps/user-web/src/app/web/staff/staff-navigation.tsx、apps/user-web/src/app/web/staff/workbench/staff-workbench.module.css、apps/user-web/src/app/web/staff/workbench/staff-workbench-panel.tsx、apps/user-web/src/app/web/staff/workbench/work-progress.tsx、tests/e2e/user-web-next-visitor-public.spec.mjs、tests/e2e/user-web-next-admin-staff-tasks.spec.mjs、tests/e2e/campus-directory.spec.mjs、tests/e2e/website-contact-inbox.spec.mjs。
- 补充 MODIFY apps/user-web/test/next-user-web-account-browser.mjs。完整回归发现旧断言依赖老师折叠菜单和页头审核入口，改测移动端两项常显、工作台内部审核入口及其当前位置，保留访客菜单和家长端检查。
- CREATE artifacts/tx-web-1218/ 下本次验证脚本与报告，artifacts/tx18{before,web,web2}/run/ 及 apps/{user-web,admin-web}/.next-tx18{before,web,web2}-{user-web,admin-web}/、apps/api/.dist-tx18{before,web,web2}-api/ 为隔离验证产物。临时回环测试库仅供合成数据，退出后清理本次创建的临时容器。验证失败按根因修正后重测。回退只撤销本轮精确写集中的相应改动，保留既有修改。
- 2026-12-18 复查通过。用户网站回归 65/65，角色及校区代理 7/7，慢响应与旧接口 1/1，模拟数据库专项 2/2。用户网站代码检查、两端类型检查、两端网站与 API 构建通过。15 次访客切换中位数从 364 ms 降至 140 ms，整页重载从 15 次降至 0 次。已停止临时测试库，未推送或部署。详见 artifacts/tx-web-1218/report.md。

### TX-READER-1024 · 2026-12-17 同芯学园 1.0.24 小程序复核与提审

负责人已确认绘本稿，明确要求连接微信开发者工具、自动完成模拟器与 iPhone 真机复核、通过后查 1.0.23 状态，上传 1.0.24 并提审、回读审核中。此项更新上一轮小程序仅本地验证的范围。不得撤销审核、覆盖其他版本、发布线上版或改动网站与业务数据。
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md。CREATE artifacts/tx-reader-1024-20261217/ 下的构建复核脚本、隔离工程、验证及发布记录，artifacts/txrd17r1/run/、apps/mini-program-taro/dist-txrd17r1-mini/ 为隔离构建输出，必要时使用同模式 r2。沿用已确认的绘本页与 1.0.23 本地修改，若发现产品问题先限定具体修改文件。
- 基线 380841593c8904f662bdb725668375e58bef316d，核验该网站发布的 12 项非小程序门禁并重跑小程序三项，校验两次构建清单一致、原有应用与域名、60 张照片及 6 张绘本图。自动化仅限公开入口与素材，不登录业务账号、不采集真实儿童数据。回执、权限或审核状态不满足时停止对应发布步骤。
- 复核补充：发现预留高度无法证明绘本原图加载，第二轮 MODIFY apps/mini-program-taro/src/pages/visitor/institution/index.tsx 与 apps/mini-program-taro/test/visitor-public-info.test.mjs。图片原生回调只有在返回有效宽高时才标记成功，无效尺寸走已有降级。使用独立 quality2 目录和 txrd17r2，复核其他内容不变。
- 实机复测发现绘本底部读到的滚动位置在同机构 45 秒核验后从 1059 回到 0。限定 MODIFY apps/mini-program-taro/src/organization/public-boundary.tsx 与 apps/mini-program-taro/test/organization-pages.test.mjs，复用首页相同机构核验保护，切换、隐藏、入口无效时清空。CREATE 本轮 quality3 与 artifacts/txrd17r3/run/、apps/mini-program-taro/dist-txrd17r3-mini/，同包重跑门禁、设备与核验。

### TX-VISITOR-TITLE-17 · 2026-12-17 访客网站封面与小程序绘本样稿

负责人要求按“学园的一天”字样优化两幅网站封面，恢复“同芯校区介绍”，学园介绍封面与站点纸色一致，推送部署网站。负责人已人工确认 AI 辅助处理的透明共读封面和小程序整页样稿，继续落地学园介绍；小程序源码在本地独立验证，保留 1.0.23 审核，不上传、不提审。以 dddc7c272f29ec6b4b857b445aa83386a91518e8 为基线。仅向既有 origin 的 feature/phase-1b-task-19-final-delivery-acceptance 推送本轮网站范围，既有腾讯云站点仅切换访客端，失败回退 tx-visitor-art-20261217。保留既有授权素材、服务、接口、数据和权限，既存小程序未提交修改不推送。
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、apps/user-web/src/app/web/visitor/{school-day,route-view}.tsx、apps/user-web/src/styles/user-web.css、tests/e2e/user-web-next-public-institution.spec.mjs。
- CREATE apps/user-web/src/app/web/visitor/cover-lettering.tsx、apps/user-web/public/assets/tongxin/{garden-motto.png,garden-introduction.svg}；本轮样稿、发布脚本、核验回执在 artifacts/tx-visitor-title-20261217/ 下，隔离输出 artifacts/txvt17r1/run/、.dist-txvt17r1-api、.next-txvt17r1-{user,admin}-web，慢载复核及追加需求使用相同格式的 txvt17r2、txvt17r3、txvt17r4 独立构建。只在临时本机库使用模拟资料。
- 追加要求为介绍封面更换副标题、IP 去背景。CREATE apps/user-web/public/assets/tongxin/{garden-together.svg,garden-reading.png}。使用“一起读书，一起长大”，首页标语不变，透明封面独立核验。CREATE apps/user-web/public/assets/reader/{title.png,subtitle.png,cover.jpg,welcome.jpg,read.jpg,walk.jpg}，由已确认页面导出的手机展示资源，随访客网站部署。独立本地小程序 MODIFY apps/mini-program-taro/src/pages/visitor/institution/{index.tsx,index.css,index.config.ts} 和 apps/mini-program-taro/test/visitor-public-info.test.mjs。小程序检查记录和构建在本轮目录及 artifacts/txvt17mini/run/。保留语义标题、其余原配图和已核准文案；空目录仍有标题，不恢复首页咨询控件。复核 15 项矩阵，重跑网站和关联端，未变范围逐项核对原回执与同包小程序记录，另查多尺寸页面、标题回退、实际 Linux 包、图片视频清单与回退点。通过后推送、核对分支、部署、复验公网。

### 2026-12-17 · TX-HOME-20261217 首页实景短片与专业服务

负责人指定两端首页固定播放器，放学接送、护送上学共用《送学》，另两项使用《课堂辅导》《用餐》。不新增第五项。未点选时按《培优训练》《趣味小课堂-2》《书写作业-1》静音循环，手动选择后保留点播，离页停止。首页两端按比例居中铺满，裁去《书写作业》片内黑边，原件不改。移除小程序首页校区选择、预约咨询与旧动画入口，专业陪护页保留作息和咨询。网站采用 A 自然绘本，首页动态调至校区前，与小程序顺序一致。基线 9cb317dee。先运行变更前红测，完成双端与媒体适配，再执行 15 项发布矩阵、同包微信工具复核与浏览器实播。只使用授权素材及模拟业务数据。网站独立推送和部署沿用既有受控目标，未获核准不公开学生影像。小程序须另行真机通过并核实版本后方能上传提审。旧联合候选及其验证记录保留，禁止把模拟器结果记为真机。无迁移、网关、权限、V42 或其他服务变更。失败恢复原站点版本。验证记录见 `artifacts/tx-home-service-20261217/verification.md`。

- MODIFY `PLANS.md`、`docs/exec-plans/active/project-completion.md`、`.gitignore`、`scripts/stage-website-media.mjs`、`packages/brand-assets/school-day.ts`
- MODIFY `apps/user-web/src/app/web/visitor/{route-view.tsx,site-header.tsx,school-day.tsx,day-flow/page.page.tsx,day-journal.tsx,day-journal.css}`、`apps/user-web/src/styles/user-web.css`、`apps/user-web/test/tx-upgrade.test.mjs`、`tests/e2e/{user-web-next-visitor-public,website-contact-inbox}.spec.mjs`
- MODIFY `apps/mini-program-taro/src/pages/visitor/{home,day-flow}/index.{tsx,css}`、`apps/mini-program-taro/test/{home-header-navigation,visitor-day-flow,organization-pages}.test.mjs`、`apps/mini-program-taro/src/organization/public-boundary.tsx`（同机构后台重验保留首页播放器，切换和失效仍隔离）
- CREATE `apps/user-web/public/assets/tongxin/{garden-title.svg,garden-leaf.svg,garden-read.webp,garden-walk.webp,garden-welcome.webp}`。仅本地打包不入库 `apps/user-web/public/assets/campus-{escort,class,meal,enrich,fun,writing}.mp4`。本轮验证脚本、材料和证据只在 `artifacts/tx-home-service-20261217/`、门禁目录 `artifacts/txh17r1/run`、`artifacts/txh17r2/run`、`artifacts/txh17r3/run` 与对应隔离构建目录。网站还要覆盖首片在交互脚本加载前已播完的场景。主线程整合，分工只读。

### 2026-12-16 · TX-DAY-20261216 学园的一天（双端复核与条件发布）

负责人已确认手账 B、图标 A、无叶女孩和 R2 全片。以 34550d044 为基线，整合到现有访客服务页，保留四项服务、校区费用和预约。先测三时段和按需播放，再接入手账与媒体，最后验证浏览器、Taro 构建与媒体清单。复核使用本地素材、模拟数据及已批准的公开机构入口，不操作业务数据、账号、生产数据库或 V42。负责人追加授权，15 项本地门禁、同一候选微信模拟器及真实 iPhone 全部通过、版本和目标核实后，按既有目标推送部署，复查网站及视频后上传最新开发版并提交审核，不重复提审或代为发布小程序。回退仅撤回本节写集的本轮差异。检查记录见 `artifacts/tx-day-implementation-20261216/verification.md`。

- 本地验证输出限本轮证据目录和发布脚本使用的 txd16r1 独立构建目录（artifacts/txd16r1/run、各应用对应构建目录），不入库。
- MODIFY `apps/mini-program-taro/src/public/use-campus-activities.ts`、`apps/mini-program-taro/test/campus-content-client.test.mjs`（补充 45 秒入口核验与 10 秒校区读取重叠的保护及复验）
- MODIFY `PLANS.md`、`docs/exec-plans/active/project-completion.md`、`.gitignore`、`scripts/stage-website-media.mjs`、`scripts/package-next-standalone.mjs`、`tests/e2e/user-web-next-visitor-public.spec.mjs`
- MODIFY `apps/user-web/src/app/web/visitor/{route-view.tsx,school-day.tsx,day-flow/page.page.tsx}`、`apps/user-web/src/styles/user-web.css`
- MODIFY `apps/mini-program-taro/config/index.ts`、`apps/mini-program-taro/src/organization/public-boundary.tsx`、`apps/mini-program-taro/src/pages/visitor/{home/index.tsx,home/index.css,day-flow/index.tsx,day-flow/index.css,day-flow/index.config.ts}`、`apps/mini-program-taro/test/{home-header-navigation.test.mjs,organization-pages.test.mjs,visitor-day-flow.test.mjs}`
- CREATE `packages/brand-assets/school-day.ts`、`apps/user-web/src/app/web/visitor/day-journal.tsx`、`apps/user-web/src/app/web/visitor/day-journal.css`、`apps/user-web/public/assets/school-day/{noon,supper,sunset}.webp`、`apps/user-web/public/assets/school-day/{school,clock,meal,book,sun,pencil,plane,title}.png`
- CREATE 本地不入库的 `apps/user-web/public/assets/{day,day-mobile}.mp4`（独立打包校验），检查脚本与证据限于 `artifacts/tx-day-implementation-20261216/`。本轮由主线程整合，分工只读。

### 2026-12-15 · TX-20261214 双端整改本地自动复测回执

2026-12-15，使用合成数据。`artifacts/tx-upgrade-20261214-r2/` 内的 `report.md`、`results.csv`、`verification.json` 和 `files.csv` 分别记录本轮范围、22 项进度、检查证据及文件。跟进的 15 项中 9 项达到本地专项条件，合计 16 项本地专项通过。TX-09、10、12 待核准资料，TX-16 缺 5 位成年人实测，TX-19、20 缺线上匿名数据。新构建未连接到可控手机，未请求扫码，不替代实体机验收。TXM7 本地预检 15/15，隔离库 14 组 29/29，许可、启动和月报分组另测。用户网站 65/65，管理网站 21/21，小程序 428/428。微信开发者工具标准包 10 项，访客与请假模拟场景各 29、22 项。标准包 TXM7 与已测 TXM6 的 49 页、211 份文件摘要逐项相同，SHA-256 `35b899ddfac9570ceb3df3c0729fc85ba4619462a6ecb439cb3f80056264d445`。未改生产数据库、权限或外部环境，未推送、部署或提审，正式发布条件未齐。


### 2026-12-15 · TX-20261214 访客网站返回校区一致性

Edge 返回后下拉框有值但预约链接未带校区。对同一段浏览历史恢复已选公开校区名，校区撤下或主动清空时不带入咨询，无持久化账号或联系方式。网页仅修改独立工作树中已比对的组件，主树整合浏览器验收断言。记录并重测筛选内容和再次预约。不变的预检步骤和新构建区分记录。

- MODIFY `apps/user-web/src/app/web/visitor/campus-choice.tsx`、`tests/e2e/user-web-next-visitor-public.spec.mjs`
- CREATE `artifacts/txm7/**`、`apps/api/.dist-txm7-api/**`、`apps/user-web/.next-txm7-user-web/**`、`apps/admin-web/.next-txm7-admin-web/**`、`apps/mini-program-taro/dist-txm7-mini/**`

### 2026-12-15 · TX-20261214 首页机构重验后恢复已选校区

首次修正返回路由后，开发者工具发现隐藏和 45 秒重验会卸载首页。保留原机构核验、隐藏时卸载和失败关闭，在当前首页实例中只记忆已选公开校区名。重验通过且机构相同、仍在公开名单中才恢复。切换机构或核验失败即丢弃。不持久化，不缓存照片或咨询表单。第二轮复验页面隐藏、定时刷新、切换与直接访问。

- MODIFY `apps/mini-program-taro/src/organization/public-boundary.tsx`、`apps/mini-program-taro/src/pages/visitor/home/index.tsx`、`apps/mini-program-taro/test/organization-pages.test.mjs`、`apps/mini-program-taro/test/home-header-navigation.test.mjs`
- CREATE `apps/mini-program-taro/dist-tx-r2-qg/**`、`artifacts/tx-upgrade-20261214-r2/Mini-QA4/**`、`artifacts/tx-upgrade-20261214-r2/qa-build-return.cjs`

### 2026-12-15 · TX-20261214 访客预约返回保持选校区

自动复核发现从首页选校区到预约正常，按返回首页会重启并清空原选择。仅当上层连续为访客页面且存在原首页时回到原首页，直接打开、跨角色或无法返回时保留重新打开首页的兜底。沿用已登记的独立小程序树、可还原的离线夹具与合成资料，复验两条校区、深层路径和直接打开。仅改变小程序，在 txm6 首次进入小程序构建前整合。

- MODIFY `apps/mini-program-taro/src/pages/visitor/contact/index.tsx`、`apps/mini-program-taro/test/visitor-contact.test.mjs`
- CREATE `apps/mini-program-taro/dist-tx-r2-qf/**`、`artifacts/tx-upgrade-20261214-r2/Mini-QA3/**`、`artifacts/tx-upgrade-20261214-r2/qa-build-final.cjs`

### 2026-12-15 · TX-20261214 双端全量连续复验

管理站模拟测试同步次日转班复核条件和目录草稿的账号范围响应头。未更改正式鉴权。原 15 项本地预检改用空目录顺序复验，仅用隔离合成资料。微信开发者工具按包摘要自动验证，既有 iPhone 记录与模拟器分列。暂不执行任何远端写入、真实库迁移或上传。

- CREATE `artifacts/txm6/**`、`apps/api/.dist-txm6-api/**`、`apps/user-web/.next-txm6-user-web/**`、`apps/admin-web/.next-txm6-admin-web/**`、`apps/mini-program-taro/dist-txm6-mini/**`

### 2026-12-15 · TX-20261214 触屏表单错误定位与最终候选

模拟触屏实测 WebKit 在平滑滚动后截去首错字段，调整聚焦和可视区变化时的定位。复验窄竖屏、横屏、键盘缩小可见范围、角色鉴权、数据与两端构建。仅本地验证。

- MODIFY `apps/user-web/src/app/web/visitor/contact-intent.tsx`、`tests/e2e/user-web-next-visitor-public.spec.mjs`
- CREATE `artifacts/txm5/**`、`apps/api/.dist-txm5-api/**`、`apps/user-web/.next-txm5-user-web/**`、`apps/admin-web/.next-txm5-admin-web/**`、`apps/mini-program-taro/dist-txm5-mini/**`

### 2026-12-15 · TX-20261214 双端全量复测与角色场景核对

沿用第二轮写集和隔离合成数据。上轮网页构建进程异常退出，单独按新路径串行重建。补齐员工任务、接送核验测试中真实采用的请求和模拟响应，仍逐一检查异常与失败数。月报测试继续沿用已登记写集。

- MODIFY `tests/e2e/user-web-next-admin-staff-tasks.spec.mjs`、`tests/e2e/user-web-next-invited-tasks-current.spec.mjs`、`tests/e2e/user-web-next-staff-pickup.spec.mjs`
- CREATE `artifacts/txm4/**`、`apps/api/.dist-txm4-api/**`、`apps/user-web/.next-txm4-user-web/**`、`apps/admin-web/.next-txm4-admin-web/**`、`apps/mini-program-taro/dist-txm4-mini/**`

### 2026-12-14 · TX-20261214 真机模拟数据隔离

仅限独立小程序工作树临时编译，结束后按原始哈希复原。

- MODIFY `apps/mini-program-taro/src/app.tsx`、`apps/mini-program-taro/src/app.config.ts`、`apps/mini-program-taro/src/pages/visitor/home/index.tsx`
- CREATE `apps/mini-program-taro/src/leave/qa-fixture.ts`、`artifacts/tx-upgrade-20261214-r2/qa-leave-build.cjs`

### 2026-12-14 · TX-20261214 真机大名单专测

仅小程序独立工作树的临时测试构建，使用 101 条模拟申请，真实展示组件接入内存测试夹具，与正式包分开，不写入真实账号或发送业务数据。

- CREATE `apps/mini-program-taro/dist-tx-r2-ql/**`、`artifacts/tx-upgrade-20261214-r2/Leave-QA/**`

### 2026-12-14 · TX-20261214 月报 HTTP 隔离夹具

补齐模拟机构许可使测试进入月报业务校验，保留未许可访问拒绝及全部原断言。

- MODIFY `apps/api/test/monthly-feedback-http.test.ts`、`apps/api/test/child-monthly-http.test.ts`
- CREATE `apps/api/.dist-tx-monthly-r2/**`

### 2026-12-14 · TX-20261214 独立候选路径复测

浏览器验证要求 artifacts/<任务名>/run 直系目录，沿用原路径边界。重新生成全量候选。

- CREATE `artifacts/mat2/run/**`、`artifacts/txm3/**`、`apps/api/.dist-txm3-api/**`、`apps/user-web/.next-txm3-user-web/**`、`apps/admin-web/.next-txm3-admin-web/**`、`apps/mini-program-taro/dist-txm3-mini/**`

### 2026-12-14 · TX-20261214 全量测试清单对齐

Taro 目录 62 个测试模块，保留精确数量校验并明确包含此次新增的通知和咨询用例。

- MODIFY `scripts/local-release-preflight.test.mjs`

### 2026-12-14 · TX-20261214 收尾异常测试补全

测试调用与当前组织上下文一致，继续覆盖原异常路径。

- MODIFY `tests/e2e/helpers/owned-local-lifecycle.test.mjs`

### 2026-12-14 · TX-20261214 既有工作台验收夹具与回归

修复测试夹具缺失。所有修改结束后使用全新目录重新验证。

- MODIFY `tests/e2e/user-web-next-staff-workbench.spec.mjs`
- CREATE `apps/api/.dist-mat2-api/**`、`apps/user-web/.next-mat2-user-web/**`、`apps/admin-web/.next-mat2-admin-web/**`、`apps/mini-program-taro/dist-mat2-mini/**`

### 2026-12-14 · TX-20261214 家长联系顺序及匿名搜索统计

统一教师名单与联系队列显示顺序，不向家长暴露他人的账号信息。离线统计只接受已汇总数字，不读取搜索语句、访问标识、联系方式，不生成虚假转化。

- MODIFY `apps/api/src/modules/directory/prisma-campus-directory.ts`、`apps/api/test/campus-directory.integration.test.ts`、`packages/contracts/src/campus-directory.ts`、`apps/user-web/src/app/web/directory-panel.tsx`、`apps/mini-program-taro/src/directory/panel.tsx`、`apps/user-web/src/app/web/parent/learning/learning-panel.tsx`、`apps/mini-program-taro/src/pages/parent/home/index.tsx`
- CREATE `scripts/tx-search-report.mjs`、`scripts/tx-search-report.test.mjs`

### 2026-12-14 · TX-20261214 本地 Edge 验收收尾

关闭后确认进程退出并处理临时目录占用，保留清理失败门禁。

- MODIFY `tests/e2e/helpers/user-web-next-browser.mjs`

### 2026-12-14 · TX-20261214 待办查询范围断言

保留原条件并断言不包含本人提交的申请。

- MODIFY `apps/api/test/prisma-care-actions-binding-labels.test.ts`

### 2026-12-14 · TX-20261214 工作台计数与独立复核补测

同一操作者切换身份仍禁止自审，绑定审核精确待办计数，旧客户端维持列表格式。修正隔离预览数据结构。

- MODIFY `apps/api/src/modules/guardian-bindings/guardian-binding.service.ts`、`apps/api/src/modules/guardian-bindings/prisma-guardian-binding.service.ts`、`apps/api/src/local-synthetic/nest-guardian-binding-adapter.ts`、`apps/api/src/nest/guardian-binding.controller.ts`、`apps/api/test/prisma-guardian-binding.integration.test.ts`、`apps/api/test/local-synthetic-nest-guardian-binding.test.ts`、`apps/admin-web/src/app/api/admin/[...path]/handler.ts`、`apps/admin-web/src/app/admin/workbench/queue-summary.ts`、`apps/admin-web/test/workbench-summary.test.mjs`
- CREATE `apps/mini-program-taro/dist-tx-r2-qc/**`

### 2026-12-14 · TX-20261214 全量验证矩阵

按现有预检脚本顺序运行 15 关。Next 临时类型引用仅在本轮构建改写时还原。禁止外部写入。

- MODIFY `apps/admin-web/next-env.d.ts`、`apps/user-web/next-env.d.ts`
- CREATE `apps/api/.dist-mat1-api/**`、`apps/user-web/.next-mat1-user-web/**`、`apps/admin-web/.next-mat1-admin-web/**`、`apps/mini-program-taro/dist-mat1-mini/**`

### 2026-12-14 · TX-20261214 合成相册跨端回归

独立网页工作树临时构建。模拟媒体及教师图，仅本地测试。

- CREATE `tests/e2e/helpers/synthetic-gallery.mjs`、`apps/api/.dist-tx-upgrade-20261214-r2-api/**`、`apps/user-web/.next-tx-upgrade-20261214-r2-user-web/**`、`apps/admin-web/.next-tx-upgrade-20261214-r2-admin-web/**`

### 2026-12-14 · TX-20261214 原发布矩阵访客 E2E 维护

原先固定要求加载未核准照片的样例改用五张经接口发布的合成图，逐张验证原排序、可用性与撤回，保持校区隔离和隐私检查。

- MODIFY `tests/e2e/user-web-next-visitor-public.spec.mjs`、`tests/e2e/website-community.spec.mjs`

### 2026-12-14 · TX-20261214 真机样包复用已确认标题

仅向隔离小程序树补齐负责人已确认、主树有记录的 A 版标题素材，主树原文件保持不变。

- CREATE `apps/mini-program-taro/dist-tx-r2-qb/**`、`apps/mini-program-taro/src/assets/tongxin-motto.png`

### 2026-12-14 · TX-20261214 隔离真机样包

仅在隔离小程序工作树临时装配合成响应，禁止读取旧会话和发出业务请求，编译后校验恢复，主树与线上代码不注入测试入口。用户真机临时预览且不上传审核。

- MODIFY `apps/mini-program-taro/src/app.tsx`、`apps/mini-program-taro/src/auth/runtime-session.ts`
- CREATE `apps/mini-program-taro/dist-tx-r2-qa/**`

### 2026-12-14 · TX-20261214 转班复核提示

按负责人确认的规则同步双端与服务，仅在合成环境验证。

- MODIFY `apps/mini-program-taro/src/directory/panel.tsx`

### 2026-12-14 · TX-20261214 小程序路由与咨询校区核对

按负责人确认的规则同步双端与服务，仅在合成环境验证。

- MODIFY `apps/mini-program-taro/test/staff-monthly-page.test.mjs`、`apps/api/src/nest/web-contact.module.ts`、`apps/api/test/tx-contact.integration.test.ts`

### 2026-12-14 · TX-20261214 班级名单时段联动



- MODIFY `apps/api/src/modules/directory/prisma-campus-directory.ts`、`apps/api/test/class-directory.integration.test.ts`

### 2026-12-14 · TX-20261214 公开照片撤下与必跑数据库门禁

保留原有 15 个预检阶段，在 API 测试步骤内加入独立数据库必测项，禁用未核准静态照片。

- MODIFY `apps/api/src/nest/production-api-options.ts`、`apps/user-web/src/proxy.js`、`scripts/local-release-api-tests.mjs`、`scripts/tx-upgrade-verification.mjs`

### 2026-12-14 · TX-20261214 登记纠错入口

按负责人确认的规则同步双端与服务，仅在合成环境验证。

- MODIFY `apps/mini-program-taro/src/pages/staff/arrivals/index.css`、`apps/mini-program-taro/src/directory/arrivals.ts`、`apps/mini-program-taro/test/arrivals.test.mjs`

### 2026-12-14 · TX-20261214 指定教师和生成文件验证

仅识别可信配置中同一机构、同一校区、完整起草与提交能力的指定教师。清除生成器引入的无关行末空格。

- MODIFY `apps/api/src/nest/prisma-invite-account.store.ts`、`apps/api/src/generated/prisma/internal/prismaNamespace.ts`、`apps/api/src/generated/prisma/internal/prismaNamespaceBrowser.ts`、`apps/api/src/generated/prisma/browser.ts`、`apps/api/src/generated/prisma/client.ts`、`apps/api/src/generated/prisma/models/LicensingPlatformOwner.ts`、`apps/api/src/generated/prisma/models/LicensingRequestReceipt.ts`、`apps/api/src/generated/prisma/models/OrganizationAdminInvitation.ts`、`apps/api/src/generated/prisma/models/OrganizationAuthorizationEvent.ts`、`apps/api/src/generated/prisma/models/OrganizationLicense.ts`、`apps/api/src/generated/prisma/models/OrganizationLicenseCode.ts`

### 2026-12-14 · TX-20261214 重叠离校保留事实与复核标记



- MODIFY `apps/api/src/local-synthetic/attendance.service.ts`、`packages/contracts/src/attendance.ts`、`apps/api/src/generated/prisma/models/AttendanceRecord.ts`、`apps/api/src/generated/prisma/models/AttendanceRecordRevision.ts`

### 2026-12-14 · TX-20261214 模拟时段、通知班级选择



- MODIFY `apps/api/src/local-synthetic/repository.ts`、`apps/api/src/local-synthetic/binding-leave.service.ts`、`apps/api/src/local-synthetic/nest-leave.adapter.ts`、`apps/api/test/local-synthetic-attendance.test.ts`、`apps/api/src/nest/staff-notices.controller.ts`

### 2026-12-14 · TX-20261214 半天假、次日复核、指定教师通知

按负责人确认的规则同步双端与服务，仅在合成环境验证。

- MODIFY `apps/user-web/src/app/web/parent/leave/leave-panel.tsx`、`apps/user-web/src/local-synthetic/leave-client.ts`、`apps/user-web/src/local-synthetic/leave-client.test.ts`、`apps/admin-web/src/app/admin/leave-review/leave-review-panel.tsx`、`apps/admin-web/test/admin-leave-review-invite-proxy.test.mjs`、`tests/e2e/user-web-next-parent-staff-leave.spec.mjs`、`apps/mini-program-taro/src/leave/leave-requests.ts`、`apps/mini-program-taro/src/pages/parent/leave/index.tsx`、`apps/mini-program-taro/src/pages/parent/leave/index.css`、`apps/mini-program-taro/src/pages/staff/leave/index.tsx`、`apps/mini-program-taro/src/pages/staff/leave/index.css`、`apps/mini-program-taro/test/leave-requests.test.mjs`、`apps/mini-program-taro/test/leave-pages.test.mjs`、`apps/mini-program-taro/src/app.config.ts`、`packages/contracts/src/leave.ts`、`apps/api/prisma/schema.prisma`、`apps/api/src/nest/leave.controller.ts`、`apps/api/test/prisma-leave.integration.test.ts`、`apps/api/src/generated/prisma/internal/class.ts`、`apps/api/src/generated/prisma/models/LeaveRequest.ts`、`apps/api/src/generated/prisma/models/LeaveRequestRevision.ts`
- CREATE `apps/user-web/src/app/web/staff/workbench/notice-author-panel.tsx`、`apps/mini-program-taro/src/notices/staff-notices.ts`、`apps/mini-program-taro/src/pages/staff/notices/index.config.ts`、`apps/mini-program-taro/src/pages/staff/notices/index.tsx`、`apps/mini-program-taro/src/pages/staff/notices/index.css`、`apps/mini-program-taro/test/staff-notices.test.mjs`、`apps/api/prisma/migrations/202612140003_leave_intervals/migration.sql`

### 2026-12-14 · TX-20261214 教师待办同步

教师待办与空态一致。

- MODIFY `apps/user-web/src/app/web/staff/workbench/work-progress.tsx`

### 2026-12-14 · TX-20261214 转班提示、通知范围与权限展示

仅给有权起草的本人显示目标班，不改变审核和家长数据。

- MODIFY `apps/admin-web/src/app/admin/student-transfers/student-transfers-panel.tsx`、`apps/admin-web/src/app/admin/notice-review/page.page.tsx`、`apps/api/src/modules/notices/prisma-notice.service.ts`、`apps/api/test/prisma-notice.integration.test.ts`

### 2026-12-14 · TX-20261214 校区服务与公开数据

校区服务按已核实信息随介绍版本发布，过期隐藏，保留旧端响应。只在一次性模拟库验证。

- MODIFY `packages/contracts/src/campus-content.ts`、`packages/contracts/test/campus-content.test.ts`、`apps/api/src/modules/campus-content/prisma-campus-introductions.service.ts`、`apps/api/src/nest/campus-content.module.ts`、`apps/api/test/campus-introductions.integration.test.ts`、`packages/brand-assets/website-campus-content-proxy.ts`、`apps/admin-web/src/app/admin/home-content/campus-introduction-panel.tsx`、`apps/mini-program-taro/src/public/campus-content-client.ts`、`apps/user-web/src/app/web/visitor/route-view.tsx`、`apps/user-web/src/app/web/visitor/campus-choice.tsx`、`apps/user-web/src/app/web/visitor/information-pages.tsx`、`apps/user-web/src/app/web/visitor/contact-intent.tsx`、`apps/user-web/src/app/web/visitor/welcome-film.tsx`、`apps/user-web/src/app/web/visitor/public-campus-content.ts`、`apps/user-web/src/styles/user-web.css`、`apps/user-web/test/tx-upgrade.test.mjs`、`apps/user-web/test/seo-metadata.test.mjs`、`apps/user-web/src/app/home/page.page.tsx`、`apps/user-web/src/app/web/visitor/day-flow/page.page.tsx`
- CREATE `apps/api/prisma/migrations/202612140002_tx_campus_service/migration.sql`

### 2026-12-14 · TX-20261214 通知入口和双端回执

作者入口放入共享目录，取代原定管理站组件。仅展示现有授权，不改默认角色。在合成库验证限定于当前有效监护关系的办结回执。两独立树允许 artifacts/tx-upgrade-20261214-r2/** 和本地编译产物。

- MODIFY `apps/admin-web/test/next-admin-shell-browser.mjs`、`packages/contracts/src/website-role.ts`、`apps/api/src/nest/parent-learning.controller.ts`、`apps/api/src/nest/api-tokens.ts`、`apps/api/src/modules/learning/prisma-parent-learning-summary.service.ts`、`apps/api/test/prisma-staff-learning-review.integration.test.ts`、`apps/api/test/parent-learning.controller.test.ts`
- CREATE `packages/brand-assets/website-notice-author-panel.tsx`、`packages/brand-assets/website-notice-author-proxy.ts`、`packages/brand-assets/website-notice-author.ts`

### 2026-12-14 · TX-20261214 小程序服务和工作台

保留当前组织边界、读取有效公开资料和家长办结回执，适配正常打点和回访。

- MODIFY `apps/mini-program-taro/src/auth/invite-session.ts`、`apps/mini-program-taro/src/learning/parent-learning-summary.ts`、`apps/mini-program-taro/src/pages/parent/home/index.tsx`、`apps/mini-program-taro/src/components/staff-progress.ts`、`apps/mini-program-taro/src/pages/staff/workbench/index.tsx`、`apps/mini-program-taro/src/pages/staff/arrivals/index.tsx`、`apps/mini-program-taro/src/pages/visitor/home/index.tsx`、`apps/mini-program-taro/src/pages/visitor/home/index.css`、`apps/mini-program-taro/src/pages/visitor/contact/index.tsx`、`apps/mini-program-taro/src/pages/visitor/contact/index.css`、`apps/mini-program-taro/src/pages/visitor/day-flow/index.tsx`、`apps/mini-program-taro/src/pages/visitor/institution/index.tsx`、`apps/mini-program-taro/src/public/use-campus-activities.ts`、`apps/mini-program-taro/test/parent-learning-controls.test.mjs`、`apps/mini-program-taro/test/parent-learning-summary.test.mjs`、`apps/mini-program-taro/test/invite-session.test.mjs`、`apps/mini-program-taro/test/staff-menu.test.mjs`、`apps/mini-program-taro/test/staff-workbench-pages.test.mjs`、`apps/mini-program-taro/test/visitor-contact.test.mjs`、`apps/mini-program-taro/test/home-header-navigation.test.mjs`、`apps/mini-program-taro/test/visitor-day-flow.test.mjs`、`apps/mini-program-taro/test/campus-content-client.test.mjs`

### 2026-12-14 · TX-20261214 网站角色队列与职责

用户站与管理站显式归并待办、授权起草、回访记录、代理边界和打点指引。

- MODIFY `apps/admin-web/src/app/api/admin/[...path]/handler.ts`、`apps/admin-web/src/app/admin/workbench/admin-workbench-panel.tsx`、`apps/admin-web/src/app/admin/workbench/queue-summary.ts`、`apps/admin-web/src/app/admin/notice-review/notice-invite-client.ts`、`apps/admin-web/src/app/admin/notice-review/notice-review-panel.tsx`、`apps/admin-web/test/workbench-summary.test.mjs`、`apps/admin-web/test/notice-invite-client.test.mjs`、`apps/admin-web/test/next-admin-notice-browser.mjs`、`apps/user-web/src/app/api-local/[...path]/handler.ts`、`apps/user-web/src/app/web/staff/workbench/staff-workbench-panel.tsx`、`apps/user-web/src/app/web/parent/learning/learning-panel.tsx`、`apps/user-web/src/local-synthetic/learning.ts`、`apps/user-web/src/local-synthetic/parent-learning-invite-client.ts`、`apps/user-web/src/local-synthetic/parent-learning-invite-client.test.ts`、`apps/user-web/test/api-local-proxy.test.mjs`、`apps/user-web/test/learning-review-proxy.test.mjs`、`packages/brand-assets/website-learning-review-proxy.ts`、`apps/user-web/src/app/organization/licensing-api.ts`、`apps/user-web/src/app/web/staff/arrivals/arrivals-panel.tsx`
- CREATE `packages/brand-assets/website-licensing-proxy.ts`、`apps/admin-web/src/app/api/admin/[...path]/workbench-proxy.ts`、`apps/admin-web/src/app/admin/notice-review/notice-author-panel.tsx`、`apps/admin-web/test/notice-author-proxy.test.mjs`

### 2026-12-14 · TX-20261214 考勤与服务日

正常打点以服务端时钟为准，保持原有请求格式，检查并发、转班和补录。

- MODIFY `apps/api/src/modules/attendance/prisma-attendance.service.ts`、`apps/api/src/modules/leave/prisma-leave.service.ts`、`apps/api/src/modules/pickup/prisma-parent-pickup.service.ts`、`apps/api/src/modules/student-transfers/prisma-student-transfer.service.ts`、`apps/api/test/prisma-attendance.integration.test.ts`、`apps/api/test/prisma-student-transfer.integration.test.ts`、`apps/api/test/prisma-parent-pickup.integration.test.ts`、`apps/api/test/prisma-student-day-consistency.test.ts`
- CREATE `apps/api/src/modules/attendance/service-day.ts`

### 2026-12-14 · TX-20261214 第二轮双端整改启动

承接 artifacts/tx-upgrade-20261214/results.csv 的 15 项部分完成。HEAD c4563f48。沿用 tx-upgrade-web-1214、tx-upgrade-mini-1214 独立工作树，在 Mini 工作树同步首轮已经核验的基线文件 apps/mini-program-taro/src/auth/invite-session.ts、apps/mini-program-taro/src/directory/panel.tsx、apps/mini-program-taro/src/organization/public-boundary.tsx、apps/mini-program-taro/src/pages/staff/learning/index.tsx、apps/mini-program-taro/test/campus-content-client.test.mjs、apps/mini-program-taro/test/leave-pages.test.mjs、apps/mini-program-taro/test/organization-pages.test.mjs、apps/mini-program-taro/test/staff-learning-review.test.mjs、apps/mini-program-taro/test/staff-workbench-pages.test.mjs、apps/mini-program-taro/test/visitor-day-flow.test.mjs、apps/mini-program-taro/test/visitor-home-images.test.mjs、apps/mini-program-taro/test/visitor-meals.test.mjs、apps/mini-program-taro/test/visitor-public-info.test.mjs、apps/mini-program-taro/test/visitor-contact.test.mjs、packages/contracts/src/learning-review.ts、packages/contracts/src/web-contact.ts。按原清单验收，保留首轮成果及原有改动，合成环境执行数据库集成与发布矩阵，复核开发者工具及真机。禁止真实数据、正式迁移、改权限和远端发布。

- MODIFY `PLANS.md`、`docs/exec-plans/active/project-completion.md`
- CREATE `artifacts/tx-upgrade-20261214-r2/**`

### 2026-12-14 · TX-20261214 三阶段双端首轮回执

按 2026-12-14 原审计 22 项分组，本轮为 PARTIAL。本地范围 7 项专项通过，15 项部分完成。用户站和管理站 Next 构建、Taro 普通本地构建、受影响代码 ESLint、网站 87、小程序 402、API 32、独立 PostgreSQL 9 组 18 项通过。浏览器复核了三角色、两个校区、双角色新增重试、请假、咨询、管理员队列、窄屏服务落点及延迟活动。只使用模拟记录。详见 artifacts/tx-upgrade-20261214/report.md、results.csv、files.csv 和 database.json。未执行生产迁移、权限变更、远端发布或微信上传，未替代完整发布门禁、真机与负责人验收。


### 2026-12-14 · TX-20261214 新增学生草稿保护

复查回执丢失后重进页面时的草稿。网站将待确认操作限定到当前账号和校区，旧客户端沿用既有接口。小程序核对到上次已保存时，不自动清空新表单。

- MODIFY `packages/brand-assets/website-campus-proxy.ts`、`apps/user-web/test/campus-directory-proxy.test.mjs`

### 2026-12-14 · TX-20261214 多监护人回访与触屏复查

旧版契约保持不变。双端按最早请求优先处理，展示当前绑定顺序和剩余数量，不读取家长联系方式。新增并发办结冲突验证，复用已有的数据库冲突分类。复核手机服务落点和页尾。

- MODIFY `apps/api/src/nest/staff-learning-review.module.ts`
- CREATE `apps/api/src/modules/transaction-conflict.ts`

### 2026-12-14 · TX-20261214 双端同时打卡

在现有并发复现用例下准确识别数据库事务冲突。

- MODIFY `apps/api/src/modules/teacher-attendance/service.ts`

### 2026-12-14 · TX-20261214 撤回学习授权

按有效监护与学习授权双重核对摘要，保留不含练习内容的控制入口。

- MODIFY `apps/api/src/modules/learning/prisma-parent-learning-summary.service.ts`、`apps/api/test/prisma-parent-learning-summary.test.ts`

### 2026-12-14 · TX-20261214 无称呼与空相册的保护

缺少称呼不提交，未发布的相册不补静态照片。

- MODIFY `apps/mini-program-taro/test/visitor-home-images.test.mjs`、`tests/e2e/user-web-next-parent-staff-leave.spec.mjs`

### 2026-12-14 · TX-20261214 咨询与页面集成复核

限定公开展示名和可见状态，校区选择不决定系统权限。

- MODIFY `tests/e2e/website-contact-inbox.spec.mjs`
- CREATE `apps/user-web/src/app/web/visitor/campus-choice.tsx`

### 2026-12-14 · TX-20261214 执行合成库检查

明确隔离模式下运行，临时库，未执行不能记通过。

- CREATE `scripts/tx-upgrade-verification.mjs`

### 2026-12-14 · TX-20261214 面向家长的服务、隐私和无障碍

公开流程不显示未经证实时间，服务入口一致，咨询与校区优先显示。

- MODIFY `apps/user-web/src/app/web/visitor/route-view.tsx`、`apps/user-web/src/app/web/visitor/visitor-editorial.tsx`、`apps/user-web/src/app/web/visitor/campus-carousel.tsx`、`apps/user-web/src/app/web/visitor/school-day.tsx`、`apps/user-web/src/app/web/visitor/contact-intent.tsx`、`apps/user-web/src/app/web/visitor/information-pages.tsx`、`apps/user-web/src/app/web/visitor/day-flow/page.page.tsx`、`apps/user-web/src/app/web/visitor/public-campus-content.ts`、`apps/user-web/src/styles/user-web.css`、`apps/user-web/src/app/home/page.page.tsx`、`packages/brand-assets/website-navigation.tsx`、`apps/user-web/public/sitemap.xml`、`apps/user-web/test/seo-metadata.test.mjs`、`apps/user-web/test/visitor-privacy-notice.test.mjs`、`apps/user-web/test/tongxin-upgrade.test.mjs`、`tests/e2e/user-web-next-visitor-public.spec.mjs`
- CREATE `apps/user-web/test/tx-upgrade.test.mjs`

### 2026-12-14 · TX-20261214 通知作者边界验证

检查现有授权限定、自审拒绝与指定范围，不扩大默认角色权限。

- MODIFY `apps/api/test/prisma-notice.integration.test.ts`

### 2026-12-14 · TX-20261214 媒体读取

单段读取限制与回退。

- MODIFY `packages/brand-assets/website-campus-content-proxy.ts`、`apps/admin-web/test/campus-content-proxy.test.mjs`

### 2026-12-14 · TX-20261214 复核代理与咨询队列

加上范围内认领、进度和审计事件，沿用原有后台授权。

- MODIFY `packages/brand-assets/website-learning-review-proxy.ts`、`apps/api/src/nest/web-contact.module.ts`、`apps/admin-web/src/app/admin-site-inbox.tsx`、`apps/admin-web/src/app/api/admin/[...path]/handler.ts`、`apps/api/test/web-contact-inbox.test.ts`
- CREATE `apps/api/test/tx-contact.integration.test.ts`

### 2026-12-14 · TX-20261214 授权称呼、咨询与教师复核契约

仅新增可选输入，不改变旧小程序响应。回访与快照保留记录。SQL 仅为本地草案并在一次性模拟库验证。

- MODIFY `packages/contracts/src/learning-review.ts`、`packages/contracts/src/web-contact.ts`、`packages/contracts/src/requests.ts`、`apps/user-web/src/app/api-local/[...path]/handler.ts`、`apps/api/src/modules/guardian-bindings/prisma-guardian-binding.service.ts`、`apps/api/src/modules/guardian-bindings/guardian-binding.service.ts`、`apps/api/src/nest/guardian-binding.controller.ts`、`apps/mini-program-taro/src/auth/invite-session.ts`、`apps/mini-program-taro/test/invite-session.test.mjs`、`apps/api/src/modules/learning/prisma-staff-learning-review.service.ts`、`apps/api/test/prisma-staff-learning-review.integration.test.ts`、`apps/user-web/src/app/web/staff/learning/learning-review-panel.tsx`
- CREATE `apps/api/prisma/migrations/202612140001_tx_service_followup/migration.sql`、`apps/api/test/tx-service-contracts.test.ts`

### 2026-12-14 · TX-20261214 校区共用读取

沿用十秒刷新及同一公开目录。

- MODIFY `apps/mini-program-taro/src/public/use-campus-activities.ts`、`apps/mini-program-taro/test/campus-content-client.test.mjs`

### 2026-12-14 · TX-20261214 双端兼容及待办验证

仅在可见时刷新，保证学习跟进及旧客户端兼容。

- MODIFY `apps/admin-web/test/next-admin-shell-browser.mjs`、`apps/mini-program-taro/src/binding/parent-binding.ts`、`apps/mini-program-taro/test/parent-binding.test.mjs`、`apps/mini-program-taro/src/organization/public-boundary.tsx`、`apps/mini-program-taro/test/organization-pages.test.mjs`、`apps/mini-program-taro/src/pages/staff/learning/index.tsx`、`apps/mini-program-taro/src/learning/staff-learning-review.ts`、`apps/mini-program-taro/test/staff-learning-review.test.mjs`

### 2026-12-14 · TX-20261214 小程序工作流和访客体验

保留已审定的视觉与轮播操作，同步网站请假确认、名单保存与校区咨询，使用 Taro 合成测试验证。

- MODIFY `apps/mini-program-taro/src/leave/leave-requests.ts`、`apps/mini-program-taro/src/pages/parent/leave/index.tsx`、`apps/mini-program-taro/src/pages/staff/leave/index.tsx`、`apps/mini-program-taro/src/directory/panel.tsx`、`apps/mini-program-taro/src/pages/visitor/home/index.tsx`、`apps/mini-program-taro/src/pages/visitor/home/index.css`、`apps/mini-program-taro/src/pages/visitor/day-flow/index.tsx`、`apps/mini-program-taro/src/pages/visitor/day-flow/index.css`、`apps/mini-program-taro/src/pages/visitor/institution/index.tsx`、`apps/mini-program-taro/src/pages/visitor/contact/index.tsx`、`apps/mini-program-taro/test/leave-pages.test.mjs`、`apps/mini-program-taro/test/leave-requests.test.mjs`、`apps/mini-program-taro/test/staff-workbench-pages.test.mjs`、`apps/mini-program-taro/test/visitor-day-flow.test.mjs`、`apps/mini-program-taro/test/visitor-public-info.test.mjs`、`apps/mini-program-taro/test/visitor-meals.test.mjs`、`apps/mini-program-taro/test/home-header-navigation.test.mjs`
- CREATE `apps/mini-program-taro/src/pages/visitor/contact/index.css`、`apps/mini-program-taro/test/visitor-contact.test.mjs`

### 2026-12-14 · TX-20261214 网站工作流 01、03、04、06、07、21

浏览器与合成测试验证绑定稳定选择、冲突留在本页、建档同编号和月报摘要。

- MODIFY `apps/user-web/src/local-synthetic/leave-client.ts`、`apps/user-web/src/local-synthetic/leave-client.test.ts`、`apps/user-web/src/app/web/parent/leave/leave-panel.tsx`、`apps/user-web/src/app/web/directory-panel.tsx`、`apps/admin-web/src/app/admin/workbench/admin-workbench-panel.tsx`、`apps/admin-web/src/app/admin/workbench/queue-summary.ts`、`apps/admin-web/test/workbench-summary.test.mjs`、`apps/admin-web/src/app/admin/student-transfers/student-transfers-panel.tsx`
- CREATE `apps/user-web/src/app/web/directory-save.ts`、`apps/user-web/src/app/web/directory-save.test.ts`

### 2026-12-14 · TX-20261214 三阶段双端升级 · 一 / 安全一致性

负责人已要求按 artifacts/tx-website-audit-20261214/actions.csv 启动网站、小程序三个阶段。基线 c4563f48e，保留小程序 1.0.20 审核现场。沿用 V42。按学生记录与公开信息、服务流程、工程质量依次实施，各批写集按实登记。网站及小程序子任务在 tx-upgrade-web-1214、tx-upgrade-mini-1214 独立工作树，主工作树统一集成。先复现再改，隔离合成数据，双向考勤请假、交接、建档重试、两校区及角色验证，类型、构建、专项和差异复查。仅本地改动，不动真实账号、生产权限、数据库或发布。数据库脚本仅做隔离验证，未获授权不上线。风险按项记录，回退仅限本轮明确差异。

- MODIFY `apps/api/src/modules/attendance/prisma-attendance.service.ts`、`apps/api/src/modules/leave/prisma-leave.service.ts`、`apps/api/src/modules/student-transfers/prisma-student-transfer.service.ts`、`apps/api/src/modules/pickup/prisma-parent-pickup.service.ts`、`apps/api/src/modules/directory/prisma-campus-directory.ts`、`apps/api/test/prisma-attendance.integration.test.ts`、`apps/api/test/prisma-student-transfer.integration.test.ts`、`apps/api/test/prisma-parent-pickup.integration.test.ts`、`apps/api/test/campus-directory.integration.test.ts`、`PLANS.md`、`docs/exec-plans/active/project-completion.md`
- CREATE `apps/api/test/prisma-student-day-consistency.test.ts`、`artifacts/tx-upgrade-20261214/**`

### 2026-12-14 · 首页操作精简与 Logo 位置样稿（MINI-20261214-HOME）

- 负责人要求去掉暂停轮播按钮和首页底部三角，纸飞机仅用于登录，Logo 不再居中，先提供样稿确认，再按新要求更新并重新上传。已上传的 1.0.19 不继续送审。未选定前保留正式版 Logo 排版，所有样稿仅在本地，使用原机构图、原 A 版字图及插画，动态区不使用学生照片。
- MODIFY `apps/mini-program-taro/src/pages/visitor/home/index.tsx`、`apps/mini-program-taro/src/pages/visitor/home/index.css`、`apps/mini-program-taro/test/home-header-navigation.test.mjs`、`apps/mini-program-taro/test/action-styles.test.mjs`、`PLANS.md`、`docs/exec-plans/active/project-completion.md`。CREATE 仅限 `artifacts/tx-home-options-20261214/` 下设计预览、检查输出和隔离编译副本。验证包括先复现、自动轮播、手动划动后可继续、页面后台停播、四入口、样式与窄屏检查。后续正式替换及上传前复核同包和版本。

- 负责人已确认 A 草地校牌，标题上方取消居中占位。修改前述相同路径，保留远端机构标志、本地图回退和点击回首页。用户要求更新后重新上传，包版本为 1.0.20。构建及隔离模拟器副本仅用 `apps/mini-program-taro/dist-tx-home-20261214-mini/`、`artifacts/tongxin-home-20261214/Tongxin-Home-QA/`，其余记录在 `artifacts/tx-home-options-20261214/`。复核变更后再上传提审，不发布。

- 2026-12-14 12:56（北京时间），微信开发者工具上传 1.0.20 成功。负责人在微信公众平台核实 1.0.20 已在审核中。助手未执行最终提审，未重复提交、未发布。 A 草地校牌及精简按钮已按选稿完成，381 项测试通过，发布检查 15 项通过（12 项核验复用、3 项重跑），开发者工具及负责人 iPhone 同包复核通过。见 `artifacts/tx-home-options-20261214/report.md`。

### 2026-12-14 · 同芯首页机构 Logo 修复及小程序提审（MINI-20261214-LOGO）

- 负责人已确认 A 版和按钮，要求查明 Logo 加载失败并修复、复测。先完成同包微信开发者工具和 iPhone 复核及全部本地验证，通过后向既有同芯学园小程序上传新版并提交审核。保护既有在审版本，不发布、不推送网站、不改网关、数据库、权限和生产数据。
- MODIFY `apps/mini-program-taro/config/index.ts`、`apps/mini-program-taro/test/build-trial.test.mjs`、`apps/mini-program-taro/src/pages/visitor/home/index.tsx`、`apps/mini-program-taro/test/home-header-navigation.test.mjs`、`PLANS.md`、`docs/exec-plans/active/project-completion.md`。不新增产品文件。CREATE 验证记录及测试副本限 `artifacts/tx-logo-20261214/`、构建 `apps/mini-program-taro/dist-tx-logo-20261214-mini/`。回退按本轮前的 SHA 逐项还原本次差异，保留既有未提交修改。
- 公开品牌图在 API 域名返回 404，网站返回 200。校正默认图片来源，保留显式配置、其它环境和机构隔离，远端失败时仅同芯原机构回退本地 Logo。验证包括先失败用例、全部小程序测试、类型检查、构建、原生编译、同包模拟器、真机及发布矩阵。复查上一版 12 项未变输入及回执，重跑 3 项小程序门禁。外部写入前核对清单、版本与身份。

- 结果记录（MINI-20261214-LOGO） 2026-12-14 12:35（北京时间），1.0.19 已上传。微信公众平台已显示开发版 1.0.19，线上版 1.0.18。已打开提审须知。负责人新增首页调整后，保留开发版本，未提审、未发布。 小程序 380 项测试及同包开发者工具复核通过，负责人确认 iPhone 四项均正常。15 项发布检查中小程序 3 项重跑，另 12 项核验输入不变并复用。详见 `artifacts/tx-logo-20261214/report.md`。

### 2026-12-14 · 小程序首页 A 版标题与全端按钮样式（MINI-20261214-GREEN）

- 负责人已确认 A 稿与附件 3。沿用访客首页原文和插画，标题使用本地字图并保留读屏和加载失败文字。小程序所有角色按钮用 #A3D43E，标准圆角 11px、紧凑圆角 88%，保持选中、不可用、加载与危险操作可辨。
- 仅本地实施及验收。基线 c4563f48edd25444f06f08a7b16e128f3d71d08a 加已有首页和网关工作区修改，不变更网站、网关、接口或线上版本，不推送、上传和提审。使用模拟数据。
- MODIFY `PLANS.md`、`docs/exec-plans/active/project-completion.md`、`apps/mini-program-taro/src/app.css`、`apps/mini-program-taro/src/pages/auth/login/index.css`、`apps/mini-program-taro/src/pages/staff/workbench/index.css`、`apps/mini-program-taro/src/pages/visitor/home/index.css`、`apps/mini-program-taro/src/pages/visitor/home/index.tsx`、`apps/mini-program-taro/test/action-styles.test.mjs`、`apps/mini-program-taro/test/card-corners.test.mjs`、`apps/mini-program-taro/test/home-header-navigation.test.mjs`。
- CREATE `apps/mini-program-taro/src/assets/tongxin-motto.png`。本地验证产物限 `artifacts/tongxin-mini-green-20261214/` 和 `apps/mini-program-taro/dist-tx-green-20261214-mini/`，保留上轮构建。
- 复核补充 MODIFY `apps/mini-program-taro/src/pages/parent/home/index.css`、`apps/mini-program-taro/src/community/dashboard.css` 的三角图标对比度。首页标志加载失败时收起空白占位，紧凑操作保证窄屏下的可点高度。复测产物 `apps/mini-program-taro/dist-tx-green-20261214-r2-mini/`。
- 验证顺序为样式和导航回归、小程序全量测试、类型、构建、原生编译、页面样式和微信开发者工具检查。回退仅逆转本轮差异。
- 本地结果 PASS。378 项测试、改动脚本 ESLint、TypeScript 和 Taro 构建通过。微信原生编译 48 页、51 份模板与脚本、35 份样式，组件选择器提示与前次编译的来源和数量一致。检查 371 处按钮和 432 组样式，5 页 × 4 个屏宽的模拟布局无水平溢出或按钮内容裁切。微信开发者工具核对了标题、暂停和继续、首页四个入口与返回、11 处按钮计算样式。未执行物理真机、真实账号测试、推送或提审。
- 验证记录 `artifacts/tongxin-mini-green-20261214/report.md`，最终构建摘要 `eed4d660795aea18186782ee79f7ad17edee20617105a5afa56ed40619271a6f`。

### 2026-12-13 · 小程序访客首页底部登录和校区介绍自动读取

- 在 c4563f48e 上将同芯首页四项操作等宽置底，登录最后。校区介绍首次进入立即读取，在首页可见时每 10 秒刷新，切走或卸载时停止，拒绝过期结果。照片轮播和其他请求保持原样。
- 初次核对校区介绍返回 HTTP 404。负责人随后批准网关变更。12 月 13 日 18:05 已仅上线两条带 public_ref 的校区介绍及照片公开 GET 路由，保留上版配置供回退。网站、API 进程、账号、数据和在审小程序未改动。
- 小程序与网站的公开校区列表均返回 200 和 0 条记录，实际校区图文显示待核。微信开发者工具复核底部登录、5 张动态照片和模拟校区图文。独立计时副本实测正常间隔 9.997–10.011 秒，隐藏暂停，返回或机构复核后立即重读。自动读取仅在本地新版验证。证据见 artifacts/tongxin-mini-campus-20261213/gateway-release/。
- 写集和复核依据见 docs/exec-plans/active/project-completion.md 同名小节。

### 2026-12-13 · 恢复短片入口和教育标语，精简导航与页尾

- 负责人随后确认推送部署。在既有 63 个文件范围内推送，发布用户网站与管理网站，保留在审小程序，禁止本次上传。完成 15 项本地验证和微信开发者工具同包核对，验证 Linux 产物及线上基线后，只切换两个网站，回退目标为 tongxin-release-20261213。不改 API、数据库、权限、网关和付费资源。发布证据记入 artifacts/tx-film-release-20261213/。
- 追加调整网站按钮为 8px 圆角、卡片为 12px 圆角，保留分隔线、背景遮罩和图标形状。短片按钮“进入学园”直达 /home，兼容 /#school-day。验证覆盖桌面、手机、各角色及按钮状态。
- 以 638dbbbe0 为基线。根网址直接展示学园短片，保留旧链接、机构检查及播放控制。/home 保留插画和动态内容，导航移除学园动态。双端首页恢复原题，压缩网站共用页尾。前期本地检查未改动在审 1.0.17、生产数据或网关。
- 用原构建复现，按桌面和手机尺寸核对播放、返回、标题、导航、链接和页尾高度，执行双端相关测试与构建。证据在 artifacts/tongxin-film-20261213/。回退仅还原本节所列改动。
- 写集见 docs/exec-plans/active/project-completion.md 同名小节。
- 本地复核通过。网站两端构建、类型检查和 lint 通过，管理端 21 项、用户端 65 项、圆角浏览器专项及小程序 373 项通过。用户端首次并行复核时，老师切页取消了物资查询，月度流程及其上层用例报错。保持断言不变，单独复测通过。浏览器实点短片进入 /home，12 种屏宽下页尾均为 61px，链接至少 44px。预览阶段未推送、部署、上传或做微信真机复核。详见 artifacts/tongxin-film-20261213/verification.json。

### 2026-12-13 · 同芯三阶段升级（本地）

- 负责人验收设计并批准本轮迁移（202612130003_guardian_self_pickup，SHA-256 0D73F1FD3AD8EA69E891D48723A132EF1D4A011C5B843619ECC54672A333CCDA）。补测微信模拟器和真机、两套跨校区流程、新旧端接送，修正并复验。专项及 15 项检查均通过且包与目标一致后，执行迁移、网站推送部署、小程序上传并提审。仍禁止非本轮迁移、业务数据和网关改动。
- 从 960cf3d96 与已确认的按钮改动继续。先修接送、日期、状态和标志图，再对齐访客、老师、家长、管理员及平台的真实操作，最后统一工作台和低频页面。用合成数据复查隔离、键盘、触控、窄屏和双端构建。保留历史授权，不映射示例接送人，新增“已核准监护人本人”仅在隔离库验证。禁止生产数据、远端写入和发布。回退本节修改时保留原按钮方案和历史记录。
- 主树与隔离分工的写集和结果按 docs/exec-plans/active/project-completion.md 同名章节整合。
- 三阶段本地代码已整合，网站与小程序构建通过。微信开发者工具连接超时，模拟器、真机及两套专用跨校区检查待复核。无生产变更，结果和预览见 artifacts/tongxin-upgrade-20261213/。

### 2026-12-13 · 全站与微信小程序按钮（本地）

- 基线 960cf3d96。按本轮确认的 01 方案、A+D 图标与微软雅黑，入口用黄纸飞机，主次、危险及选中状态分开。保留表单、权限、各机构配置、日历和菜单行为。先核对现有按钮和样式，再按用途优化，最后验证窄屏、指针、键盘、触屏和构建。仅用模拟数据，不发布。回退仅还原本节列出的本次改动。
- 精确写集与复核记录沿用 docs/exec-plans/active/project-completion.md 同名章节。

### 双端工作台、到校、报告及所属机构（2026-12-13）

- 以 `3384490f6` 为基线，先验证工作台布局、进度和机构名称，再验证学生归档、批量到校、撤回及报告，最后执行完整发布矩阵、同包工具检查和目标核对。授权范围为检查通过后网站推送部署和小程序上传提审。新增正式迁移及权限须单独确认。仅使用隔离模拟资料，不删除生产记录。
- 自由描述和规范业务选项分开，受限下拉支持在有效选项内自定义查找和排序，不新增无权限的对象或流程状态。菜单顺序仅在当前设备保存。
- 分支隔离实施，详细写集见`docs/exec-plans/active/project-completion.md`。仅取列出的实际变更，生成文件去除无关差异。回退到上次应用与网站构建，已增加的可空字段和枚举先保留，不破坏历史。

### 多机构账号直达使用指导（2026-12-13）

- 基线 `56bbdcc76`。网页登录身份读取仅在服务端明确要求选择机构或机构选择已变更时引导到机构选择页。保留登录、角色、授权与其他异常处理，不自动选择机构。
- MODIFY `apps/user-web/src/app/website-session.ts`、`tests/e2e/organization-licensing-browser.spec.mjs`、`PLANS.md`、`docs/exec-plans/active/project-completion.md`。不新增产品文件。验证与发布记录仅放在本轮 artifacts/oil-web-20261212-v7。
- 在隔离数据库与本地浏览器复现未选与旧选择，验证重新选择后仅展示对应角色指南及未登录跳转。完整发布矩阵、同包微信开发者工具本地复核、目标与回退核验通过后推送部署网站，核对公网与受保护路径。只更新网站，异常回退至上一网站版本，不改 API、数据库、网关或小程序。

### 老师和家长网站导航与页尾（2026-12-12）

- 同上一节账号确认和机构栏合并发布，基线 `7f7f08412`。上方主导航去白底和外框，页尾复用首页模板，机构品牌与联系入口按当前授权隔离。空任务不显示重复提示，保留有任务、载入、错误和刷新。仅发布已有两套网站，不改 API、网关、数据库或小程序。
- MODIFY `apps/user-web/src/app/web/visitor/site-header.tsx`、`apps/user-web/src/app/organization/context-panel.tsx`、`apps/user-web/src/app/web/account/page.page.tsx`、`apps/user-web/src/app/web/parent/layout.page.tsx`、`apps/user-web/src/app/web/staff/layout.page.tsx`、`apps/user-web/src/app/web/usage-guide/page.page.tsx`、`apps/user-web/src/app/web/staff/workbench/staff-workbench-panel.tsx`、`apps/user-web/src/local-synthetic/invite-staff-task-client.ts`、`packages/brand-assets/website-navigation.tsx`、`packages/brand-assets/workspace-standard.css`、`apps/user-web/test/next-user-web-account-browser.mjs`、`tests/e2e/user-web-next-admin-staff-tasks.spec.mjs`、`PLANS.md`、`docs/exec-plans/active/project-completion.md`。无新增产品文件。
- 先运行账号、角色、任务浏览器检查及 15 项发布矩阵，核验同包小程序和目标分支。正式操作仅更新两个网页服务，保留旧版回滚，检查访问和受保护页面跳转。

### 账号确认行与老师、家长工作台（2026-12-12）

- MODIFY `apps/user-web/src/app/web/staff/layout.page.tsx`、`apps/user-web/src/app/web/parent/layout.page.tsx`、`apps/user-web/src/app/web/account/page.page.tsx`、`apps/user-web/src/app/organization/context-panel.tsx`、`apps/user-web/test/next-user-web-account-browser.mjs`。移除老师和家长工作区及我的账号顶部机构栏，保留品牌、登录选择、停服切换和授权校验。用模拟身份检查两类工作台与我的账号，回退仅撤销对应展示调整和断言。

- MODIFY `apps/admin-web/src/app/admin/accounts/managed-accounts.module.css`、`apps/admin-web/test/next-admin-shell-browser.mjs`、`PLANS.md`、`docs/exec-plans/active/project-completion.md`。无新增产品文件。
- 仅调整创建家长账号的确认行，保留必选校验和点击文字勾选。用模拟账号在桌面及窄屏检查首行居中、文本间距与续行缩进。回退仅撤销该行样式及对应断言。

### 全站延续工作台设计与发布（2026-12-12）

- 继承下节的本地写集，继续管理员、平台所有者、老师、家长、机构展示与访客各路由。按确认的 Oil UI 方向改善页面层级、操作区、列表、表单与移动端导航。保留品牌、权限、内容与业务接口。
- MODIFY `packages/brand-assets/workspace-standard.css`、`packages/brand-assets/web-interface.css`、`apps/admin-web/src/app/admin-shell.css`、`apps/user-web/src/styles/user-web.css`、`apps/admin-web/src/app/admin/owner/owner.module.css`、`apps/user-web/src/app/web/parent/home/parent-home.module.css`、`apps/admin-web/src/app/admin/login/login-panel.module.css`、`apps/user-web/src/app/web/login/login-panel.module.css`、`apps/user-web/src/app/organization/organization.module.css`、`apps/user-web/src/app/web/visitor/welcome-film.module.css`、`packages/brand-assets/website-usage-guide.css`、`packages/brand-assets/website-people-search.css`、`apps/user-web/src/app/web/visitor/site-header.tsx`、`apps/user-web/src/app/web/parent/leave/leave-panel.module.css`、`apps/admin-web/test/next-admin-shell-browser.mjs`、`PLANS.md`、`docs/exec-plans/active/project-completion.md`
- MODIFY `apps/admin-web/src/app/admin-shell-frame.tsx` 管理端桌面站内信息移入页头，避免遮挡账号表单，手机保留导航栏入口。
- 增补家长登录反馈。核对线上 1.0.12、拒审 1.0.14 与当前实现，按微信提交时的原生表单取值，区分登录、核验身份和过期，保持密码原值及现有授权校验。合成用例覆盖快速输入、家长跳转、不同阶段 401 和过期。
- MODIFY `apps/mini-program-taro/src/pages/auth/login/index.tsx`、`apps/mini-program-taro/src/auth/invite-session.ts`、`apps/mini-program-taro/test/home-header-navigation.test.mjs`、`apps/mini-program-taro/test/invite-session.test.mjs`
- 实包复核发现线上小程序机构入口被网关拒绝。补齐已实现的机构请求转发、已有公开咨询模板及校区头兼容测试。线上增量仅限已核实的机构接口，另核对生产影响与授权，禁止整体替换网关、放行平台端或放宽身份核验。
- MODIFY `docs/operations/trial-mini-api.nginx.conf`、`scripts/licensing/mini-gateway.mjs`、`scripts/licensing/mini-gateway.test.mjs`
- 先完成双宽度合成浏览器复核、15 项本地矩阵和相同小程序构建的开发者工具检查。核对基线、分支和构建摘要后仅向原目标推送和更新双网站，保留原站回滚，微信仅上传提审。本轮不变更数据库、API 或真实账号权限。

### 网站直角、小程序小圆角与卡片层级（2026-12-12）

- 范围为网站与 Taro 小程序的卡片、按钮及卡片内重复面板，并将已确认的管理员审核待办和常用工作预览应用到工作台。按角色使用模拟数据核对外观、跳转、刷新、异常和权限状态。本轮为本地修改。
- 最新要求为网站保留直角，微信小程序内容卡片统一为 12rpx 小圆角。两端操作按钮直角，嵌套记录简化为分隔行。
- CREATE `apps/admin-web/src/app/admin/workbench/workbench.module.css`、`apps/mini-program-taro/test/card-corners.test.mjs`
- MODIFY `apps/admin-web/src/app/admin-shell.css`、`apps/admin-web/src/app/admin/account/account-panel.module.css`、`apps/admin-web/src/app/admin/accounts/managed-accounts.module.css`、`apps/admin-web/src/app/admin/audit-logs/audit-logs-panel.module.css`、`apps/admin-web/src/app/admin/content/campus-files.module.css`、`apps/admin-web/src/app/admin/content/content-panel.module.css`、`apps/admin-web/src/app/admin/fees/fees-panel.module.css`、`apps/admin-web/src/app/admin/files/files.module.css`、`apps/admin-web/src/app/admin/guides/guides-panel.module.css`、`apps/admin-web/src/app/admin/institution/learning-institution-setting.module.css`、`apps/admin-web/src/app/admin/learning-safety/learning-safety.module.css`、`apps/admin-web/src/app/admin/login/login-panel.module.css`、`apps/admin-web/src/app/admin/meals/meals-panel.module.css`、`apps/admin-web/src/app/admin/model-providers/providers.module.css`、`apps/admin-web/src/app/admin/monthly-feedback-review/monthly-feedback-review.module.css`、`apps/admin-web/src/app/admin/owner/owner.module.css`、`apps/admin-web/src/app/admin/platform-operations/platform-operations.module.css`、`apps/admin-web/src/app/admin/resources/resources-panel.module.css`、`apps/admin-web/src/app/admin/staff-credentials/staff-credentials.module.css`、`apps/admin-web/src/app/admin/staff-daily-review/staff-daily-review.module.css`、`apps/admin-web/src/app/admin/staff-operations/staff-operations.module.css`、`apps/admin-web/src/app/admin/staff-tasks/staff-tasks.module.css`、`apps/admin-web/src/app/admin/staff/staff-members.module.css`、`apps/admin-web/src/app/admin/statistics/statistics-panel.module.css`、`apps/admin-web/src/app/admin/student-transfers/student-transfers-panel.module.css`、`apps/admin-web/src/app/admin/teacher-attendance/attendance.module.css`、`apps/admin-web/src/app/admin/workbench/admin-workbench-panel.tsx`、`apps/admin-web/test/next-admin-shell-browser.mjs`
- MODIFY `apps/user-web/src/app/organization/organization.module.css`、`apps/user-web/src/app/web/account/account-panel.module.css`、`apps/user-web/src/app/web/login/login-panel.module.css`、`apps/user-web/src/app/web/parent/binding/parent-binding-panel.module.css`、`apps/user-web/src/app/web/parent/home/parent-home.module.css`、`apps/user-web/src/app/web/parent/learning/learning-panel.module.css`、`apps/user-web/src/app/web/parent/leave/leave-panel.module.css`、`apps/user-web/src/app/web/parent/pickup/parent-pickup.module.css`、`apps/user-web/src/app/web/staff/attendance/attendance.module.css`、`apps/user-web/src/app/web/staff/daily/staff-daily.module.css`、`apps/user-web/src/app/web/staff/pickup/staff-pickup.module.css`、`apps/user-web/src/app/web/staff/supplies/supply-panel.module.css`、`apps/user-web/src/app/web/staff/workbench/staff-workbench.module.css`、`apps/user-web/src/app/web/visitor/welcome-film.module.css`、`apps/user-web/src/styles/user-web.css`、`apps/user-web/src/pages/staff-leave-review.tsx`
- MODIFY `apps/mini-program-taro/src/app.css`、`apps/mini-program-taro/src/components/role-home.css`、`apps/mini-program-taro/src/components/supply-panel.css`、`apps/mini-program-taro/src/directory/people-search.css`、`apps/mini-program-taro/src/organization/organization.css`、`apps/mini-program-taro/src/pages/account/index.css`、`apps/mini-program-taro/src/pages/admin/audit/index.css`、`apps/mini-program-taro/src/pages/admin/campus-files/index.css`、`apps/mini-program-taro/src/pages/admin/operations/index.css`、`apps/mini-program-taro/src/pages/admin/staff-credentials/index.css`、`apps/mini-program-taro/src/pages/admin/statistics/index.css`、`apps/mini-program-taro/src/pages/auth/login/index.css`、`apps/mini-program-taro/src/pages/parent/binding/index.css`、`apps/mini-program-taro/src/pages/parent/care-record/index.css`、`apps/mini-program-taro/src/pages/parent/child-monthly/index.css`、`apps/mini-program-taro/src/pages/parent/fees/index.css`、`apps/mini-program-taro/src/pages/parent/health-notices/index.css`、`apps/mini-program-taro/src/pages/parent/home/index.css`、`apps/mini-program-taro/src/pages/parent/learning/index.css`、`apps/mini-program-taro/src/pages/parent/leave/index.css`、`apps/mini-program-taro/src/pages/parent/notices/index.css`、`apps/mini-program-taro/src/pages/parent/pickup/index.css`、`apps/mini-program-taro/src/pages/staff/attendance/index.css`、`apps/mini-program-taro/src/pages/staff/care-record/index.css`、`apps/mini-program-taro/src/pages/staff/child-monthly/index.css`、`apps/mini-program-taro/src/pages/staff/daily-report/index.css`、`apps/mini-program-taro/src/pages/staff/health-report/index.css`、`apps/mini-program-taro/src/pages/staff/leave/index.css`、`apps/mini-program-taro/src/pages/staff/monthly/index.css`、`apps/mini-program-taro/src/pages/staff/pickup/index.css`、`apps/mini-program-taro/src/pages/staff/workbench/index.css`、`apps/mini-program-taro/src/pages/usage-guide/index.css`、`apps/mini-program-taro/src/pages/visitor/activities/index.css`、`apps/mini-program-taro/src/pages/visitor/activity-detail/index.css`、`apps/mini-program-taro/src/pages/visitor/day-flow/index.css`、`apps/mini-program-taro/src/pages/visitor/home/index.css`、`apps/mini-program-taro/src/pages/visitor/meals/index.css`、`apps/mini-program-taro/src/pages/visitor/public-info.css`
- MODIFY `packages/brand-assets/web-interface.css`、`packages/brand-assets/website-usage-guide.css`、`packages/brand-assets/workspace-standard.css`
- MODIFY `PLANS.md`、`docs/exec-plans/active/project-completion.md`
- 本地验证（2026-12-12，基线 `8fe259c08`）　管理员端和用户端的 lint、Next 构建通过。两端 `next:e2e` 分别通过 19/19、65/65，管理员检查含 38 个导航目标。用户端此前两轮分别遇到本机浏览器端口和临时文件清理问题，相关用例单独复测通过，随后用独立 Chromium 在本机模拟环境完整复跑通过。工作台截图见 `artifacts/oil-square/run/admin-final-e2e/workbench-{1365,390,320}.png`。
- 小程序本地验证　类型检查、`build:weapp` 和 `node --experimental-strip-types --test --test-concurrency=1 "apps/mini-program-taro/test/*.test.mjs"` 通过（342/342）。核对 47 个路由的构建文件、33 份 WXSS 以及本地预览工程的一致性。用编译样式在 320、375、430 像素宽度检查老师工作台局部和两处折叠卡片，样式示例见 `artifacts/oil-square/run/mini-style-sample.png`。微信开发者工具连接不可用且窗口被遮挡，未核实最后一版小圆角的微信模拟器或真机画面。`common.js` 为 259 KiB，构建工具提示超过 244 KiB 建议值。本轮未推送、部署或上传。

### 校区工作台上线反馈修正（2026-12-11）

- 最后复测的 iPhone 回执为 6/6。老师从工作台进入我的账号后读回上岗日期，两次原生本地文件检查分别为 10,485,760 与 10,485,761 字节，只有前者触发隔离上传。此前 iPhone 已通过已开通考勤的工作台、未开通考勤的工作台及中文 TXT 预览。最终候选通过 15 项发布检查及微信原生编译，两次独立构建的 196 个小程序文件一致，摘要为 `1001b92a3a7edc69671ad4338c16702acf8798a3808a47a8a4e3f3c67c9979a9`。
- 资格证照片真机反馈的补充写集为 MODIFY `apps/mini-program-taro/src/pages/admin/staff-credentials/index.tsx`、`PLANS.md`、`docs/exec-plans/active/project-completion.md`。微信开发者工具已复现当前 Taro 运行时直接返回原生接口结果，不代办文件选择的 Promise。页面补全微信成功及失败回调，保持大小、类型和保存校验。操作入口、10 MiB 保存、超限拦截在模拟器复现后由 iPhone 使用隔离资料复核。
- 普通老师考勤权限专项已用现有接口复现缺陷。修复后通过真实 PostgreSQL 的 3 项 HTTP 回归和小程序 341 项测试，覆盖已开通、未开通、组织暂停和其它角色。修复仅修改应用接口和界面，已批准的两份 SQL 内容不变。
- 真机验收准备中发现普通老师的授权接口省略了套餐字段，网站及小程序因此无法显示已开通的考勤。修复仅返回当前老师可用考勤的布尔值，继续由现有服务校验访问权限。精确 MODIFY `apps/api/src/modules/licensing/types.ts`、`apps/api/src/modules/licensing/store.ts`、`apps/api/test/organization-licensing-http.test.ts`、`apps/user-web/src/app/organization/licensing-client.ts`、`apps/user-web/src/app/web/staff/layout.page.tsx`、`apps/mini-program-taro/src/organization/access.ts`、`apps/mini-program-taro/src/pages/staff/workbench/index.tsx`、`apps/mini-program-taro/test/organization-access.test.mjs`、`tests/e2e/helpers/user-web-organization-fixture.mjs`。生产迁移及配套权限已获批准，以修复版真机验收通过为前提。
- 15 项本地发布检查全部通过（`node scripts/local-release-preflight.mjs --run-local --artifact-root=artifacts/campus-followup-release-gate/run`）。本地检查生成的小程序包与上述原生编译包的文件数及逐文件 SHA-256 清单一致。正式数据库迁移与配套权限须单独批准。真机验证完成后核对实际发布目标及产物，再执行正式动作。
- 本轮候选已验证管理端浏览器 18/18、用户端专项浏览器 45/45、隔离 API 16/16、网关配置 7/7、小程序 340/340。资格证原图精确 10 MiB 可上传、读回；超限拦截。最新小程序包原生编译 196 个文件、47 个注册页面，产物摘要 `373aeb3a43ffd41e710c9c63d31ed9a5366144395941eebc849192ba41ce5aeb`。正式站公开 Logo 与附件字节一致；品牌资料页的上传链路修复已在本地验证。微信开发者工具没有提供自动化连接，当前候选真机待验证。
- 补充精确 MODIFY `apps/user-web/src/app/web/website-session-context.tsx`、`apps/user-web/src/app/web/staff/layout.page.tsx`、`tests/e2e/helpers/user-web-organization-fixture.mjs`。宽回归发现老师页面在套餐未开通考勤时自动请求考勤接口。沿用服务器已查验的机构功能清单，在双端控制考勤摘要的读取。正向浏览器样例明确开通功能，其他用例原请求与权限断言保留。
- 补充精确 MODIFY `tests/e2e/user-web-next-staff-workbench.spec.mjs`，实际浏览器用合成老师账号核对工作台的排班与打卡，以及我的账号展示上岗日期。
- 补充精确 MODIFY `apps/mini-program-taro/test/home-header-navigation.test.mjs`，设备路由模拟器识别新增的考勤摘要依赖，原按钮断言继续执行。
- 补充精确 MODIFY `apps/admin-web/src/app/api/admin/[...path]/handler.ts`、`packages/brand-assets/workspace-standard.css`，上岗日期沿用既有账号代理，长卡片复用现有网站工作台样式。
- 基线 `96569273ac46dec895ee2b24c794e87e6473566d`。先复现 TXT 乱码、证照照片及品牌上传链路，再用隔离资料检查排班、老师上岗日期、积分更正和长卡片。对照同一候选验证两端与权限。正式迁移另行提交精确脚本与权限影响；沿用全部发布验证要求。上传附件图标确认为与已部署 `/assets/admin-brand-logo.png` 同一 SHA-256；品牌管理的独立上传链路仍需修复。
- 记录及数据策略：TXT 预览用明确 UTF‑8，兼容 GB18030 和带标记的 Unicode，下载保留原始字节；证照原始图像允许 10 MiB。老师上岗日期按机构内老师成员保存，历史空值不回填。积分更正附加更正凭据，原积分流水仍不可更新或删除；基于有效流水重算，余额不得低于零。
- CREATE `apps/api/prisma/migrations/202612110005_campus_workbench_followup/migration.sql`、`docs/operations/campus-workbench-followup-privileges.sql`、`apps/api/src/modules/campus-content/campus-text-preview.ts`、`apps/user-web/src/app/web/staff/workbench/staff-attendance-summary.tsx`。MODIFY `packages/contracts/src/campus-files.ts`、`packages/contracts/src/staff-credentials.ts`、`packages/contracts/src/teacher-attendance-calendar.ts`、`packages/contracts/src/identity.ts`、`packages/contracts/src/campus-points.ts`、`packages/brand-assets/website-campus-files-proxy.ts`、`packages/brand-assets/website-staff-credentials-proxy.ts`、`apps/api/src/modules/campus-content/private-media.ts`、`apps/api/src/nest/campus-content.module.ts`、`apps/api/src/nest/staff-credentials.controller.ts`、`apps/api/src/modules/staff-credentials/prisma-staff-credentials.service.ts`、`apps/api/src/nest/identity.controller.ts`、`apps/api/src/nest/api-tokens.ts`、`apps/api/src/nest/invite-auth.service.ts`、`apps/api/src/nest/invite-account.store.ts`、`apps/api/src/nest/prisma-invite-account.store.ts`、`apps/api/src/nest/campus-directory.module.ts`、`apps/api/src/modules/directory/campus-points.ts`、`apps/api/src/modules/directory/prisma-campus-directory.ts`、`apps/admin-web/src/app/admin/content/campus-files-panel.tsx`、`apps/admin-web/src/app/admin/staff-credentials/persistent-staff-credentials-panel.tsx`、`apps/admin-web/src/app/admin/staff-credentials/staff-credentials.module.css`、`apps/admin-web/src/app/admin/teacher-attendance/attendance-panel.tsx`、`apps/admin-web/src/app/admin/teacher-attendance/teacher-schedule.tsx`、`apps/admin-web/src/app/admin/teacher-attendance/attendance-rules.tsx`、`apps/admin-web/src/app/admin/teacher-attendance/attendance.module.css`、`apps/admin-web/src/app/admin/accounts/managed-accounts-panel.tsx`、`apps/admin-web/src/app/admin/points/points-panel.tsx`、`apps/admin-web/src/app/admin/points/points-panel.module.css`、`apps/user-web/src/app/web/staff/workbench/staff-workbench-panel.tsx`、`apps/user-web/src/app/web/staff/workbench/staff-workbench.module.css`、`apps/user-web/src/app/web/account/account-panel.tsx`、`apps/mini-program-taro/src/pages/admin/campus-files/index.tsx`、`apps/mini-program-taro/src/pages/admin/staff-credentials/index.tsx`、`apps/mini-program-taro/src/pages/staff/workbench/index.tsx`、`apps/mini-program-taro/src/pages/staff/workbench/index.css`、`apps/mini-program-taro/src/pages/account/index.tsx`、`apps/mini-program-taro/src/auth/invite-session.ts`、`apps/mini-program-taro/src/directory/panel.tsx`、`scripts/campus-file-gateway.mjs`、`docs/operations/trial-web.nginx.conf`、`docs/operations/trial-web-backend.nginx.conf`、`docs/operations/trial-mini-api.nginx.conf`、`scripts/campus-file-gateway.test.mjs`、`apps/api/test/campus-files.integration.test.ts`、`apps/api/test/identity-account-management.test.ts`、`apps/api/test/prisma-invite-account.store.test.ts`、`apps/admin-web/test/next-admin-shell-browser.mjs`、`apps/admin-web/test/staff-credentials-proxy.test.mjs`、`apps/mini-program-taro/test/staff-credentials.test.mjs`、`apps/mini-program-taro/test/staff-attendance.test.mjs`、`PLANS.md`、`docs/exec-plans/active/project-completion.md`。验证证据保存在本地且不暂存 `artifacts/campus-workbench-followup/**`。

### 同芯多机构授权首版（2026-12-10，本地实现与验收）

依据负责人本轮授权与开发指令 SHA-256 `C23D4A78AF6432A572D60E0661A277F6F608279A15AAA85014E3B01BAF5BC6D1`。三阶段为核实与设计、实施与隔离验证、全量验收与上线准备。实施记录及接口约定见 [多机构商业授权](docs/multi-org-licensing/implementation.md)。线上网站基线 19ab77d37，已提交微信审核的小程序 1.0.12 基线 447c8e5a0。生产启用、首次所有者绑定、同芯授权时长和商业配置按[正式切换清单](docs/multi-org-licensing/operations.md)集中确认。[逐项验收与上线准备](docs/multi-org-licensing/acceptance.md)记录了数据库、两端构建、浏览器、微信及真机的实际验证范围。本轮候选 `447df901c` 已通过 15 项本地发布检查，用户网页浏览器 65/65、管理网页浏览器 16/16。最终小程序包已使用微信原生编译器验证。2026-12-10 22:16（北京时间），iPhone 使用本地隔离接口通过机构入口、登录后切换机构、暂停后旧页拦截、恢复后原班级读回共 4 项重点检查。正式小程序码、正式环境复核和生产操作待负责人确认。

### Notion 网站与小程序优化（2026-12-10）

负责人已明确批准本轮九份数据库迁移和运行权限。仅当网站所需的本地检查和正式目标核对通过后执行。权限脚本 SHA-256 为 E37026B9185395DF4618048E8AC4596908DC12456A8D797082CF909611FC50B0。迁移逐份 SHA 在当前发布证据目录的 migration-approval.md，原迁移历史不改。

来源为 Notion「网站优化」430a6ddae8bd803fb570f43fc7906089。以远端已核对的 51710a7605c0e147a680668ae4e2e70ca880ae8f 为起点，保留现有工作区。按现有身份鉴权和已选校区构建管理入口。网站全门禁通过后推送既有分支、部署至既有腾讯云目标并验证。小程序单独工作区本地验证。任何正式库结构或权限迁移单独列出脚本、影响和合成验证证据。按需求形成多机构授权码方案。

执行记录与精确写集见下列活动计划。更新范围覆盖原清单，逐项标记真正完成和外部依赖。

### 图文使用指导、三角色复验及双端发布（2026-12-08）

本轮为两端手册和登录后的指南补齐实操截图，逐一复验家长、老师、机构管理员。发布顺序和精确文件清单见[活动计划](docs/exec-plans/active/project-completion.md)。

### 三角色使用指导及当前进度核对（2026-12-08）

基于已验证的双站与刷新对齐候选，新增登录后的分角色使用指导和两份可独立查阅的操作文档。写集和检查见 [活动计划](docs/exec-plans/active/project-completion.md)。

### 小程序刷新按钮统一右对齐（2026-12-07）

检查老师端、家长端、管理端和访客端的刷新与重新读取按钮。布局、验证与精确文件清单见 [当前计划](docs/exec-plans/active/project-completion.md#小程序刷新按钮统一右对齐2026-12-07)。

### 清理双端验收资料与调整小程序首页（2026-12-04）

负责人授权清理网站和小程序验证生成的数据及临时账号，并移除小程序首页底部的「预约咨询」。首页三项入口为「了解同芯学园」「服务理念」「联系我们」，沿用现有尺寸、顺序和跳转。

MODIFY `apps/mini-program-taro/src/pages/visitor/home/index.tsx`、`apps/mini-program-taro/test/home-header-navigation.test.mjs`、`PLANS.md`、`docs/exec-plans/active/project-completion.md`。在本轮专用目录保存清理核对、构建及发布回执。根据验收记录核对数据来源和依赖，清理已识别的临时资料、账号与会话，再复核两端。使用既有网站构建和数据库结构，复核输入一致性及线上路由。

先用现有首页测试复现多出的入口，再验证三项入口、完整小程序测试、类型检查、构建及同包微信开发者工具。完成本轮门禁后按已授权目标上传、提审、推送和部署。小程序候选使用 1.0.10。

### 校区打卡范围（2026-12-04）

负责人指定每个校区可选 50、100、200 米。新表单及旧考勤规则默认 200 米，按已有规则版本和北京时间生效日期执行。网站和小程序展示当前班次的范围，后端按同一范围核验。定位精度上限维持 50 米。复用已批准考勤迁移的规则 JSON 字段。

MODIFY `packages/contracts/src/teacher-attendance.ts`、`packages/contracts/src/teacher-attendance-view.ts`、`packages/contracts/openapi/v1.json`、`packages/brand-assets/website-teacher-attendance-proxy.ts`、`apps/api/src/modules/teacher-attendance/rules.ts`、`apps/api/src/modules/teacher-attendance/service.ts`、`apps/admin-web/src/app/admin/teacher-attendance/attendance-rules.tsx`、`apps/user-web/src/app/web/staff/attendance/attendance-panel.tsx`、`apps/mini-program-taro/src/attendance/staff-attendance.ts`、`apps/mini-program-taro/src/auth/invite-session.ts`、`apps/mini-program-taro/src/pages/staff/attendance/index.tsx`、`apps/api/test/teacher-attendance.test.ts`、`apps/user-web/test/teacher-attendance-proxy.test.mjs`、`apps/mini-program-taro/test/staff-attendance.test.mjs`、`tests/e2e/teacher-attendance.spec.mjs`、`PLANS.md`、`docs/exec-plans/active/project-completion.md`。CREATE 当前候选的隔离构建、真机和发布回执，存于既有 `artifacts/teacher-attendance-release` 或其专用临时目录。

核验三档边界、无效选项、未来规则、不同校区及旧规则。浏览器验证管理员配置、老师显示和打卡回读。新包以 iPhone 实际定位核对选定范围内外及网站同步，再核验同批月历和保持登录，继续原发布流程。

MODIFY `apps/mini-program-taro/src/app.config.ts`，定位授权文案说明按校区考勤范围核验。
MODIFY `packages/contracts/tsconfig.json`，令共享合同的 TypeScript 源导入在输出中重写为 JavaScript，兼容 Node 源码测试及 API 构建。

### 网站和小程序保持登录（2026-12-04）

负责人要求登录时可选择记住登录，随考勤月历同批发布。网站登录表单兼容浏览器密码填充，勾选后保存服务端现有期限内的 HttpOnly 会话，常规浏览器会话模式用于未勾选时。小程序勾选后保存已验证的会话和账号名，未选时只在小程序运行会话内使用临时凭证。退出、过期、撤销仍沿用既有校验。账号认证、授权规则和 8 小时服务端期限沿用现行实现。

MODIFY `packages/contracts/src/website-session.ts`、`apps/user-web/src/local-synthetic/invite-session.ts`、`apps/user-web/src/app/api-local/[...path]/handler.ts`、`apps/user-web/src/app/web/login/login-panel.tsx`、`apps/user-web/src/app/web/login/login-panel.module.css`、`apps/user-web/src/app/web/parent/home/parent-home-panel.tsx`、`apps/user-web/src/app/web/parent/home/parent-home.module.css`、`apps/admin-web/src/app/api/admin/[...path]/handler.ts`、`apps/admin-web/src/app/admin/login/login-panel.tsx`、`apps/admin-web/src/app/admin/login/login-panel.module.css`、`apps/mini-program-taro/src/auth/invite-session.ts`、`apps/mini-program-taro/src/auth/runtime-session.ts`、`apps/mini-program-taro/src/pages/auth/login/index.tsx`、`apps/mini-program-taro/src/pages/auth/login/index.css`、`apps/user-web/test/api-local-proxy.test.mjs`、`apps/admin-web/test/admin-auth-route.test.mjs`、`apps/mini-program-taro/test/invite-session.test.mjs`。验收覆盖勾选与不勾选、关闭后恢复、过期、退出、网页两种入口以及小程序仅存会话和账号。

### 老师考勤月历（2026-12-04）

负责人确认在老师网页和小程序的「我的记录」中加入月历，与考勤及记住登录合并验收发布。按服务端北京时间和现有班次数据归并日期。迟到、早退或缺卡优先显示红色。全部应打班次正常显示绿色。待打、待复核、免打和未排班显示中性样式。选择日期复用已有班次记录和补卡，补卡通过后的颜色按重新读取的班次状态计算。

CREATE `packages/contracts/src/teacher-attendance-calendar.ts`。MODIFY `apps/user-web/src/app/web/staff/attendance/attendance-panel.tsx`、`apps/user-web/src/app/web/staff/attendance/attendance.module.css`、`apps/mini-program-taro/src/pages/staff/attendance/index.tsx`、`apps/mini-program-taro/src/pages/staff/attendance/index.css`、`apps/mini-program-taro/test/staff-attendance.test.mjs`、`tests/e2e/teacher-attendance.spec.mjs`。复用现有月查询、账号和权限，数据库迁移及权限仍沿用已批准的两份考勤脚本。合版检查周一对齐、日期状态、跨月、选中班次、补卡、长字及窄屏交互、同包开发者工具验证和网页端回归。


### 教师考勤上线（2026-12-04）

负责人已批准本次五张考勤表迁移及 11 列更新权限，沿用活动计划中的两份脚本签名。发布顺序为剩余回归、微信定位权限核对、真机验收、推送和双站部署、小程序 1.0.9 上传与提审。微信审核通过后发布。

MODIFY `apps/user-web/test-next-unit.mjs` 和 `apps/user-web/src/pages/visitor-public-institution.test.ts`，复验上一轮的两项访客渲染失败。按已经验收的页面行为核对官网介绍、动态内容及详情的公开边界。

MODIFY `scripts/local-release-api-tests.test.mjs`，逐条核对当前 API 测试命令，并明确核对老师考勤和审计测试均已进入发布验证。

MODIFY `apps/mini-program-taro/src/attendance/staff-attendance.ts` 和 `apps/mini-program-taro/test/staff-attendance.test.mjs`，识别微信返回的位置接口停用提示。手机定位设置和微信小程序后台权限分别处理，捕获定位和提交打卡的流程保持原有验证。

负责人已发出上线、推送与部署指令。发布目标沿用既有 GitHub 分支、腾讯云合成试用环境和微信应用。先复跑发布检查并封存候选，再核对公开页面与同包小程序。涉及已有试用数据库的新表、列权限和微信定位接口开通按各自范围核对授权。

MODIFY `scripts/local-release-preflight.test.mjs`，精确检查当前 51 个小程序测试文件，原 36 文件断言已落后于分支。

MODIFY `apps/admin-web/test/next-admin-shell-browser.mjs`，把考勤月查询纳入现有 React Strict Mode 检查。仅在同一访问的第二次同月查询实际完成后识别第一次中止。

同一管理端浏览器测试按工作台统一样式检查移动菜单：64 像素栏内垂直居中，按钮触控高度至少 44 像素。实测统一样式的按钮高度为 46 像素，栏内上下留白各 9 像素。

本次发布准备写集为 `.gitattributes`、`PLANS.md`、`docs/exec-plans/active/project-completion.md`、`apps/admin-web/test/invited-staff-library.test.mjs`、`docs/operations/teacher-attendance-release-privileges.sql`，以及独立目录 `artifacts/teacher-attendance-release/` 中的合成测试、打包及验收输出。资料库回归补齐现有身份读取的合成模拟，保留原业务断言。

### 教师考勤 · 已确认方案的本地开发（2026-12-04）

**整合回执。** 产品提交 `b21c36b7c3228993c9c9bf67ee2def136080f497`。微信开发者工具模拟器使用整合源码，经登录和老师工作台进入考勤，验证未排班提示、无可打按钮及个人月报零值。真实 Nginx 1.30.6 的 17 次本地 HTTPS 检查通过，Edge 已对最终双站构建重跑打卡、审批和跨月调休。管理端常规回归 330 项中 328 项通过，原有资料库身份模拟问题 1 项未通过，另有 1 项依赖默认构建路径的模型管理检查跳过。考勤专项全部执行。为本轮创建的测试数据库已清除，回查数据库名数量为 0。正式库、手机现场定位及正式发布尚未执行。

MODIFY .gitattributes，仅固定本次考勤迁移的 LF 换行，使跨平台签名一致。

**开发验证。** 校区打卡点固定 200 米，精度上限 50 米。老师网页及管理站已构建，用户站核心测试 264 项、小程序 311 项和接口契约 94 项通过。6 组服务端验证包含真实 HTTP 和隔离 PostgreSQL，覆盖内外边界、并发、调校和角色隔离。Edge 在两套网站与合成数据库完成范围外与低精度拒绝、范围内打卡、移动接口读回与重复提交、补卡审批及跨月调休读回。管理端资料库旧测试只模拟业务请求，身份读取缺少模拟数据；已在未改考勤的基线重现 503，补全临时身份模拟后该用例通过。现场定位、微信位置权限及发布门禁待核实。

MODIFY apps/user-web/src/local-synthetic/invite-session.test.ts，精确核对老师入口及家长入口的隔离。

MODIFY packages/contracts/test/schema.test.ts，向原精确端点清单加入八个考勤入口及契约断言。

MODIFY apps/api/package.json，将新考勤测试纳入现有 API 测试命令。MODIFY packages/contracts/openapi/v1.json，将两端使用的考勤接口纳入现有接口说明。

MODIFY apps/mini-program-taro/test/staff-monthly-page.test.mjs，精确路由清单新增考勤页。

补充 CREATE apps/api/src/modules/teacher-attendance/projection.ts，负责从规则、成员关系、班次事实计算月报。CREATE packages/contracts/src/teacher-attendance-view.ts，校验角色对应的浏览器可见字段。

以 3cf860890 为基线，按负责人本轮确认的四时段、200 米、员工位置最少保留及对应校区审批实施。合成数据库、独立工作树；仅本地迁移验证。验证范围为端点授权、规则和月报、重复提交、补卡/校区隔离、两端入口及构建。测试地点与微信前台定位权限另行实测。

MODIFY PLANS.md, docs/exec-plans/active/project-completion.md, packages/contracts/src/{website-role.ts,index.ts}, apps/api/src/nest/{api-tokens.ts,api.module.ts,production-api-options.ts}, apps/user-web/src/app/api-local/[...path]/handler.ts, apps/user-web/src/app/web/staff/{staff-navigation.tsx,workbench/staff-workbench-panel.tsx}, apps/admin-web/src/app/{admin-routes.ts,api/admin/[...path]/handler.ts}, apps/admin-web/test/next-admin-shell-browser.mjs, apps/mini-program-taro/src/{app.config.ts,auth/invite-session.ts,pages/staff/workbench/index.tsx}, docs/operations/trial-mini-api.nginx.conf。

CREATE packages/contracts/src/teacher-attendance.ts, packages/brand-assets/website-teacher-attendance-proxy.ts, apps/api/prisma/migrations/202612040001_teacher_attendance/migration.sql, apps/api/src/nest/teacher-attendance.module.ts, apps/api/src/modules/teacher-attendance/{rules.ts,service.ts}, apps/api/test/teacher-attendance.test.ts, apps/user-web/src/app/web/staff/attendance/{page.page.tsx,attendance-panel.tsx,attendance.module.css}, apps/user-web/test/teacher-attendance-proxy.test.mjs, apps/admin-web/src/app/admin/teacher-attendance/{page.page.tsx,attendance-panel.tsx,attendance-rules.tsx,attendance-client.ts,attendance.module.css}, apps/admin-web/test/teacher-attendance-proxy.test.mjs, apps/mini-program-taro/src/pages/staff/attendance/{index.tsx,index.config.ts,index.css}, apps/mini-program-taro/src/attendance/staff-attendance.ts, apps/mini-program-taro/test/staff-attendance.test.mjs, tests/e2e/teacher-attendance.spec.mjs。

### A1.652 登录页布局与小程序LOGO最新回执（2026-12-01）

LOGIN_LAYOUT=PASS_DEPLOYED_PUBLIC_VERIFIED;WEBSITE_PRODUCT_COMMIT=4b4542183946d66be786b2c28527d8f2ecbc8a1d;MINI_LOGO=EXACT_OWNER_IMAGE_INCLUDED_IN_SUBMITTED_1.0.6

登录页已推送既有GitHub分支并部署腾讯云：居中最大1080px，移除文案背景，短页页尾贴底、长页自然下移，桌面双列及手机单列。用户站源码和正式Linux包各10组布局/状态、键盘登录退出、全量用户站Lint/类型/构建通过，公网再验3组通过。15项门禁中用户站4项重新执行，其余11项在源码及40份原始证据哈希验证后复用，并保留同一Mini原生产物。用户站新包SHA-256 1BAB196BEA6480CB04B3C991B1CD1CDDCA18311D14AC8D2998C6ACB4CF1903E7。仅用户站切换至18371；管理站、API和两个接口网关文件指纹未变，未执行数据库操作。上一用户站包保留用于回退，旧用户进程已停止以节约内存。

负责人追加的横版LOGO与源码、已上传1.0.6的对应图片三份哈希完全一致（FD9201471DA20753A753A6DE08180647384B4CDD5B7281A7E3F2542C901EFED7），顶部代码按原图比例展示。未覆盖负责人已提交审核的版本，正式版需在微信审核通过并发布后生效。最终回执及截图位于 artifacts/rc-a1652/run/login-layout/，源码版本与后续仅修改计划的回执提交分开记录。

### A1.652 当前发布回执（2026-12-01）

CURRENT_ACTIVE_BATCH=A1.652;STATUS=WEBSITE_DEPLOYED_MINI_REVIEW_SUBMITTED;PRODUCT_COMMIT=e7537faca20e7ba5dca732730b2a8452bd3be1c1;WEBSITE_BUILD_COMMIT=d565850cae14f9c1d096c930711b6aa588c65103;WEBSITE_DEPLOY_STATUS=PASS;MINI_UPLOAD_STATUS=PASS;MINI_VERSION=1.0.6;MINI_REVIEW_SUBMISSION=OWNER_REPORTED;MINI_RELEASE_STATUS=PENDING_PLATFORM_APPROVAL;RELEASE_READY=NO

本条为当前状态，后续同批“尚未批准/尚未执行”等准备记录作为历史保留。负责人已批准6517E5981FB6ED6B1392A8D54C55FDBB1AD9A50C66A2818C8708DEE1210E2C3C范围；003—010在既有合成环境执行，新表最小权限、旧数据不变与一次性身份撤销均通过。默认授予新只读表的两项额外INSERT已精确撤销，未重跑迁移、不改旧权限。GitHub既有分支已快进到产品提交，腾讯云API和独立双站已部署，19项原审批产物哈希仍一致。源码/素材最终输入清单为650项；原视频和封面已按原字节补齐，无需改页面代码。

全部15项本地门禁通过：API485项、Mini281项及同一41页原生微信开发者工具场景通过。公网46项页面、资源及接口检查通过；新增443网关80项真实Nginx测试通过，只补既有小程序精确路由、校区选择与照片版本请求头，保留鉴权、默认拒绝及JSON64KB/单照片3MB边界。负责人指定杨老师名片及原图已初始化到现有网站公开范围，原账号和班级不变；网站与Mini公开接口原图SHA-256均612D9EB202467ABF729383681601C85ECE5BEFBA3A5BDAF7481AA23682B0BECD。

Mini1.0.6由官方开发者工具CLI上传成功，AppID wxd504f4d0eba35411，174文件在上传后逐项哈希未变，产物26aaee6608775ec9b5f34f4ddcb4d9bba6f908048e4ac3ece9847cee1ee417e2。负责人随后回复“已提交审核”，按本人回执记录；电脑操作工具受当前网址限制，没有独立读取审核页，没有执行发布或绕过审核。当前唯一外部未完成项为微信审核结果及审核通过后的正式发布。无新增付费资源或真实模型调用。发布数据与回执位于 artifacts/rc-a1652/run/learning-review/release/release-final.{json,md}，独立三角色公网最终报告SHA-256为0D05F8681AE0BE728AAB1314DBF1D7B0C8A34AA16E16555E99F0CFF50FFEC1B9。原生字体网络探测工具未取得可靠回执的边界保留，不把它计作单独PASS；字体加载器成功/失败、原文件及公开字体CORS已有实际证据。

### A1.652 最终候选封存与新增迁移准备（2026-12-01）
网站d565850cae14f9c1d096c930711b6aa588c65103已获第十四轮独立合成验收PASS：三角色及访客71入口、完整家庭链和独立模型操作员模拟流程；报告SHA-256为6FB36D465045DD4D93E5B6EADCF1C4C26188DEC40EA09E6A2C1A14FE90AE76C4。Mini 281项测试、类型及实际41页同产物DevTools场景通过，产物26aaee6608775ec9b5f34f4ddcb4d9bba6f908048e4ac3ece9847cee1ee417e2；原生实测采用运行时受限桥转发本机合成API，编译产物未变，退出会话后恢复mock。字体加载器与网站原字体/CORS有检查，原生字体网络探测工具未取得可靠回执，不声称该探测PASS。Linux双站归档及视频Range206通过；源码清单649项与构建输入一致，Mini镜像230项输入一致。API主套件427项、类型、schema与新增实际数据库链通过。
003—010规范LF迁移的本地角色演练PASS：故障注入整批回滚、20表/140项权限标志、实际会话审计触发、旧数据指纹、一次性身份撤销和旧登录拒绝。私有素材密钥Linux安装、拒绝覆盖/符号链接/可写父目录通过，测试密钥已清空。服务器只读确认原44迁移及001/002保持、旧迁移身份不存在；模型私有目录/凭据/原专用操作员已正确配置并沿用，不新增模型权限或轮换密钥。新增素材加密密钥和003—010新表最小权限仍需准确范围的单独批准，尚未远端执行。所有部署/推送/上传保持未执行。精确发布准备写集沿用artifacts/rc-a1652/run/learning-review/release/**，只在最终15项证据封存与新迁移批准后使用既有目标发布。

### A1.652 老师学习人工复核与WEB-17回修
- MODIFY .gitattributes、apps/api/prisma/migrations/202612010005_staff_credentials/migration.sql、202612010006_campus_content/migration.sql、202612010007_content_links/migration.sql：仅把尚未获远端批准/未执行的SQL换行统一为LF，003—010逐文件固定eol=lf；与原提交去除CR后字节相同。更新本地源清单后再给出独立迁移提案，不沿用旧CRLF哈希。
- RESTORE_ARTIFACT_ONLY apps/user-web/public/assets/field.mp4：隔离树未带入已获官网使用授权且已部署的原视频；按A40B4E5F5F7ECF3D5DEF1AA3DBEEF561684931FF169A94D1AE9D563E4BB9845B、13,664,854字节恢复原字节。仅进入官网发布包及私有输入清单，许可素材继续不进公开Git。Linux重打包验证Range206，不重编译未变化的页面代码。
本地网站收尾复验：2026-12-01，双站新构建PASS，42项契约/OpenAPI检查PASS，真实数据库学习复核1组PASS；重新初始化独立合成数据库后，既有11条浏览器链和新增WEB-16/17、老师正常接手/发布/家长读回、角色/班级拒绝及重复409全部PASS。留存说明1366/390px实际对比度均7.928:1；公开原OPPO字体同源HEAD200及CORS为*。转班专用发起人使用明确的非标准合成岗位配置，只有原方案允许的发起能力和来源班分配，独立审核人另设；待审健康摘要已由同一合成家庭明确授权，班级待审通知保留供QA使用。未修改现网岗位或关系。初次新增浏览器脚本使用错误登录状态选择器、错误管理路径，两份失败回执保留；按实际页面和既有同源路径更正后，从新数据库完整复跑PASS。网站可独立交接，Mini编译、原生实测和全批发布门禁继续；模型配置假供应商独立验证仍待运行，不把网站checkpoint称为发布。
- MODIFY apps/mini-program-taro/src/pages/staff/workbench/index.config.ts、apps/api/src/modules/health-incidents/prisma-health-incident-review.service.ts（补齐残留用户可见“员工”称呼为“老师”，不改岗位枚举）

在同一隔离候选补齐网站及Mini老师工作台的学习跟进入口：只允许实际STAFF且有care:write、所属校区及负责班级的老师读取固定练习的计数、知识点和家长联系请求，不开放原始作答或模型日志。按北京时间的日期只汇总已结束练习；存在进行中练习时先结束或等待，老师逐项核对并明确确认后，以当前来源指纹和串行事务生成既有不可变家长摘要，防止重复与过时发布。家长只读取已人工复核摘要；联系请求持久记录并在负责老师页面可读，不自动发送外部消息。新增入口不增加顶部六项导航、不修改现网岗位、班级或家庭关系，无新数据库迁移。

精确写集：
- CREATE packages/contracts/src/learning-review.ts、test/learning-review.test.ts；MODIFY packages/contracts/src/index.ts、package.json（补充本项测试命令，无依赖变更）、openapi/v1.json、test/schema.test.ts
- CREATE apps/api/src/modules/learning/prisma-staff-learning-review.service.ts、apps/api/src/nest/staff-learning-review.module.ts、apps/api/test/prisma-staff-learning-review.integration.test.ts
- MODIFY apps/api/src/nest/{api-tokens,api.module,production-api-options}.ts
- CREATE packages/brand-assets/website-learning-review-proxy.ts、apps/user-web/test/learning-review-proxy.test.mjs
- CREATE apps/user-web/src/app/web/staff/learning/{page.page.tsx,learning-review-panel.tsx}；MODIFY apps/user-web/src/app/web/staff/workbench/staff-workbench-panel.tsx、src/app/api-local/[...path]/handler.ts
- MODIFY apps/user-web/src/local-synthetic/parent-learning-invite-client.ts及其test.ts、src/app/web/parent/learning/learning-panel.tsx（最小三字段联系回执、精确当前孩子/称呼/状态校验，首次201后保持READY，状态对应文案）
- CREATE apps/mini-program-taro/src/learning/staff-learning-review.ts、src/pages/staff/learning/{index.tsx,index.config.ts}、test/staff-learning-review.test.mjs；MODIFY src/app.config.ts、src/pages/staff/workbench/index.tsx、test/staff-monthly-page.test.mjs、src/auth/invite-session.ts
- CREATE artifacts/rc-a1652/run/learning-review/**（本地回归、合成夹具和独立同版预览）；MODIFY PLANS.md、docs/exec-plans/active/project-completion.md

先最小契约和WEB-17失败复现，再实现服务和双端入口；验证普通家长/管理员/无班级老师/跨校区拒绝、旧指纹及重复发布409、首次联系成功/刷新读回和老师看到同一请求。沿用原15项全批门禁，不以局部通过替代。

CURRENT_ACTIVE_BATCH=A1.652;STATUS=CORE_RELEASED_LOCAL_MANAGEMENT_CONTINUATION;BASE=533e3adf90d0ade69082d357554e2e590cd88ac1

### A1.652 学习网页链路与双端契约补齐
### A1.652 小程序同步与最后业务联动
- MODIFY apps/user-web/src/app/web/parent/binding/parent-binding-panel.module.css（WEB-16留存说明对比度，沿用原深绿色；普通文字至少4.5:1）
- MODIFY packages/contracts/openapi/v1.json、packages/contracts/test/schema.test.ts（补齐既有CONTENT审计来源，与新ACCOUNT/ADMIN_OPERATIONS共17项；仅修正文档，不改变审计范围）
- MODIFY apps/mini-program-taro/test/staff-monthly-page.test.mjs（保留全部既有路由并精确增加两个新页面，原月报权限和交互断言不变）；配置compile.include补入已使用的packages/brand-assets/campus-dynamics.ts，避免构建器把TypeScript当普通JS。
- MODIFY apps/admin-web/src/app/admin/audit-logs/persistent-audit-panel.tsx、apps/user-web/src/app/web/parent/binding/parent-binding-panel.tsx（整合206e37a3de4b72960d547438fed456e4c64eece0已实际验证的WEB-14/15显示修复，API权限与数据不变）
- MODIFY packages/contracts/src/campus-governance.ts、campus-staff-operations.ts、platform-operations.ts（使用兼容ES2017的own-property判断，保留精确字段校验，不提高编译目标规避失败）

网站管理候选de0900deb已封存并保留59244独立合成预览。本续作在C:/Users/Administrator/AppData/Local/Temp/tongxin-a1652-mini-completion/source，继承同一A1.652，不改I树。新增小程序快捷查看/人工处理：学习安全、用途授权与隐私、老师支持招聘、独立平台状态；复杂编辑仍按原方案由管理网页承担。保留账号/校区/班级边界、真实时间、明确确认与乐观版本，不新增模型调用或付费资源。字体沿用原始授权OPPO TTF，不做许可禁止的裁剪或修改，原22MB文件不塞进Mini主包；验证HTTPS网络加载、公开字体CORS和失败时可用性。四张公开头图自然3:1，其余首卡自适应左对齐；首页/账号资料与动态轮播保持原确认方案。

精确写集：
- CREATE apps/mini-program-taro/src/operations/campus-operations.ts、test/campus-operations.test.mjs
- CREATE apps/mini-program-taro/src/pages/admin/operations/{index.tsx,index.config.ts,index.css}、src/pages/parent/privacy/{index.tsx,index.config.ts}
- MODIFY apps/mini-program-taro/src/app.config.ts、src/auth/invite-session.ts、src/community/panel.tsx、src/pages/parent/binding/index.tsx、src/pages/parent/learning/index.tsx
- MODIFY packages/contracts/src/consent.ts、apps/mini-program-taro/src/learning/parent-learning-sessions.ts、test/parent-learning-sessions.test.mjs（接受真实当前人工复核政策；旧原型仍仅为兼容）
- MODIFY apps/mini-program-taro/src/app.tsx、src/app.css、config/index.ts、types/global.d.ts、src/pages/account/index.tsx
- CREATE apps/mini-program-taro/src/brand-font.ts、test/brand-font.test.mjs、src/assets/brand-logo.png（指定原横版LOGO原字节）
- MODIFY apps/mini-program-taro/src/pages/visitor/home/{index.tsx,index.css}
- MODIFY apps/user-web/next.config.ts（仅公开静态字体资源CORS，供小程序加载；无认证或私有图片暴露）
- CREATE artifacts/rc-a1652/run/mini-completion/**（构建、类型、契约及同产物微信开发者工具检查；受限合成凭据另存）
- TEMP_LINK原已核对40处依赖，仅workspace包指向本树；BUILD_ONLY packages/*/dist与Mini产物，依赖链接/构建产物不提交
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md

先做契约/授权/路径反例与类型检查，再构建同一1.0.6候选并实际DevTools检查；最后封存全批15项门禁与准确SQL/权限/私有配置提案，取得新增远端变更的独立批准后执行既有GitHub/腾讯云/微信目标发布。此前现网只读。

- MODIFY .gitattributes（008—010迁移明确LF，保持隔离树/后续Linux产物的SQL哈希一致）
本批新增五项管理功能及账号安全审计已完成真实数据库与浏览器闭环：数据库5组PASS，HTTP2组PASS，严格同源/导航/错误反馈10项PASS，契约及OpenAPI固定路由检查PASS，双站构建和70个相关源码Lint PASS。网页练习另完成开始、先尝试、分层提示、巩固、完成及刷新读回；撤回真实进行中授权后会话关闭且作答被拒绝。五页390px无横向溢出，截图的抽屉过渡需等隐藏后拍摄，不把过渡中截图当成移动布局结果。账号审计仅新增事件，旧历史不回填。独立QA尚待本批封存后交接；Mini新增管理快捷页、授权/隐私与字体/头图同步、完整15项发布矩阵、老师学习人工摘要入口和最终远端精确迁移审批仍待处理，不冒称全批已完成。现网保持核心ebac版本，不执行003—010远端迁移。
- MODIFY packages/contracts/openapi/v1.json、packages/contracts/test/schema.test.ts（新管理接口与账号审计来源的精确契约）；MODIFY tests/e2e/website-community.spec.mjs（去除已失效的13项未开通假设，保留同源、岗位和实际页面验证；完整新业务用真实数据库浏览器闭环验证）

实际管理浏览器验收已通过授权、隐私反馈和撤回关闭会话的前半链；补测发现网页BFF未转发既有持久学习会话，GET实际返回404，不能用隐藏直连接口绕过。保留三次原始验收回执，补齐严格同源家长练习入口及与Mini共用的版本投影；已有监护、校区、人工同意、监督开关和逐层提示限制保持。仍使用固定题目，不调用模型或产生费用。移除家长摘要中已不符合持久服务的“重启清空”文案。

精确追加写集：
- MODIFY packages/contracts/src/learning-session.ts、campus-governance.ts；CREATE packages/contracts/test/learning-session.test.ts（严格会话/输入投影和版本字段）
- MODIFY apps/api/src/modules/campus-operations/prisma-campus-governance.service.ts（学习用途的同意/政策版本投影）
- CREATE packages/brand-assets/website-learning-session-proxy.ts、apps/user-web/test/learning-session-proxy.test.mjs
- MODIFY apps/user-web/src/app/api-local/[...path]/handler.ts
- CREATE apps/user-web/src/app/web/parent/practice/page.page.tsx、practice-panel.tsx；复用既有learning-panel.module.css
- MODIFY apps/user-web/src/app/web/parent/learning/page.page.tsx、learning-panel.tsx、learning-panel.module.css（练习入口、状态和相称移动布局）
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md；验证脚本与原始回执仍在已有admin-completion写集

先执行严格投影/来源/角色及负面测试，再用真实持久网页在撤回前读取200、撤回后拒绝作答，完成固定练习、保存后刷新和监督开关分支。不得为测试放宽能力或改现网家庭关系。

### A1.652 管理功能持续化续作：授权、隐私、老师支持、平台与账号审计

学习安全契约、HTTP及数据库计数已通过；数据库首轮夹具使用了既有约束不接受的20分钟和缺少结束时间，已按真实约束改为15分钟并补结束时间，复验PASS，不改数据库约束。后续在同一隔离树继续：成长/健康用途授权记录新增独立持久表，学习用途沿用既有guardian_consents，不更改既有同意版本；复核只记录人工处理，不自动删除、延期授权或作法律结论。家长隐私申请支持提交、受理、明确反馈、撤回，反馈不伪称资料已删除。老师支持/招聘只存实际本校区老师引用及固定分类，不自动决定用工权益。平台操作仅供独立持久授权表中的PLATFORM_ADMIN（保留原成员岗位约束），机构管理员不得获得跨租户权限；不新增现网平台账号或授权。账号审计只从新事件发生时封存校区，不按当前成员关系倒推旧事件。

追加精确写集：
- CREATE packages/brand-assets/website-feedback.ts、apps/admin-web/test/website-feedback.test.mjs（统一新五页的中文错误反馈，不显示原生网络/JSON错误）
- MODIFY apps/admin-web/test/production-module-status.test.mjs（已接入模块进入实际权限/服务状态；不能沿用早期13模块未开通断言）
- MODIFY apps/admin-web/test/admin-navigation.test.mjs（机构35项、平台36项的岗位边界；不是放宽导航验证）
- CREATE apps/api/prisma/migrations/202612010010_platform_operations/migration.sql（仅平台套餐计划、支持工单及其操作历史；无租户个人资料或云端资源购买）
- MODIFY apps/admin-web/src/app/website-session.ts、admin-shell.tsx、packages/contracts/src/website-role.ts（平台菜单仅由服务端持久岗位判断）
- CREATE apps/api/test/helpers/campus-operations-fixture.ts（专用明显合成机构、校区及批准家庭关系，只在127.0.0.1测试数据库使用）
- CREATE packages/contracts/src/campus-governance.ts、campus-staff-operations.ts、platform-operations.ts及对应test/*.test.ts；MODIFY contracts/src/index.ts、package.json（测试脚本，无依赖变更）
- CREATE apps/api/prisma/migrations/202612010008_campus_operations/migration.sql、202612010009_account_scope_audit/migration.sql
- CREATE apps/api/src/modules/campus-operations/prisma-campus-governance.service.ts、prisma-campus-staff-operations.service.ts、prisma-platform-operations.service.ts
- CREATE apps/api/src/nest/campus-governance.module.ts、campus-staff-operations.module.ts、platform-operations.module.ts
- MODIFY apps/api/src/nest/{api-tokens,api.module,production-api-options}.ts
- CREATE apps/api/test/campus-governance-http.test.ts、prisma-campus-governance.integration.test.ts、prisma-campus-staff-operations.integration.test.ts、prisma-platform-operations.integration.test.ts、campus-account-audit.integration.test.ts
- CREATE packages/brand-assets/website-campus-governance-proxy.ts、website-campus-staff-operations-proxy.ts、website-platform-operations-proxy.ts
- MODIFY apps/{admin-web,user-web}/src/app/{api/admin,api-local}/[...path]/handler.ts（各自实际路径）
- CREATE apps/admin-web/src/app/admin/consent-review/campus-consent-panel.tsx、privacy-requests/campus-privacy-panel.tsx、staff-operations/campus-staff-operations-panel.tsx、platform-operations/persistent-platform-panel.tsx
- MODIFY上述四页page.page.tsx及各既有CSS；MODIFY production-module-status.ts（验证后移除已接通项）、admin-shell-frame.tsx、admin-routes.ts（平台专有入口能力判断）
- MODIFY apps/user-web/src/pages/parent-consent.ts、src/app/web/parent/binding/parent-binding-panel.tsx（正式持久回执、保留旧原型兼容，无测试备注）
- MODIFY packages/contracts/src/operation-audit.ts、apps/api/src/modules/audit/prisma-operation-audit.service.ts（真实ADMIN_OPERATIONS/ACCOUNT新事件，历史范围不倒推）
- CREATE apps/{admin-web,user-web}/test/campus-governance-proxy.test.mjs、apps/admin-web/test/campus-staff-operations-proxy.test.mjs、platform-operations-proxy.test.mjs
- CREATE artifacts/rc-a1652/run/admin-completion/**（本地验证及受限合成数据；不含公开凭据）
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md

008/009仅在本地新合成数据库执行；全部实现和门禁稳定后统一提供003—010准确SQL、权限及私有配置的最终范围，等待单独批准再操作远端。无需负责人操作本地步骤。


### A1.652 余下管理功能续作：第一步接真实学习安全汇总

c47b6a488c30dfa626df7ff58001b64ece4e4090封存首页编排、内容引用、旧作用域Cookie回跳与管理导航修复，隔离树保留供独立复测。继续同一A1.652，在C:/Users/Administrator/AppData/Local/Temp/tongxin-a1652-admin-completion/source补齐学习安全、数据授权、隐私申请、老师支持与招聘、平台运营及账号安全审计。不创建新治理版本；现网仍只读，不替普通老师分班或替家长绑定。设计样板继续停止，主题色和字体不变。

本步先接学习安全真实数据库汇总：只读当前已验证校区内、按北京时间开始日期筛选的学习会话；机构管理员权限和实际持久角色都须通过。统计仅取实际已有的会话状态、提示层级、作答、巩固及待跟进字段，不暴露孩子、题目正文、模型内部信息。未持久记录的安全事件/实际教师接手不编成0或虚构通过率。数据授权仍由后续实际授权服务处理，不把统计页面当成该模块完成。其余模块继续按现有顺序开发及合成闭环，未接入的不标记可用。

精确第一步写集：
- CREATE packages/contracts/src/campus-operations.ts、packages/contracts/test/campus-operations.test.ts
- MODIFY packages/contracts/src/index.ts、packages/contracts/package.json
- CREATE apps/api/src/modules/campus-operations/prisma-campus-operations.service.ts
- CREATE apps/api/src/nest/campus-operations.module.ts
- MODIFY apps/api/src/nest/api-tokens.ts、api.module.ts、production-api-options.ts
- CREATE apps/api/test/campus-operations-http.test.ts、prisma-campus-operations.integration.test.ts
- CREATE packages/brand-assets/website-campus-operations-proxy.ts
- MODIFY apps/admin-web/src/app/api/admin/[...path]/handler.ts
- CREATE apps/admin-web/test/campus-operations-proxy.test.mjs
- CREATE apps/admin-web/src/app/admin/learning-safety/campus-learning-safety-panel.tsx
- MODIFY apps/admin-web/src/app/admin/learning-safety/page.page.tsx、learning-safety.module.css
- MODIFY apps/admin-web/src/app/production-module-status.ts（实际接通并验证后只移除此项）
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md
- CREATE artifacts/rc-a1652/run/admin-completion/**（本地回执、精确依赖链接及后续完整集成合成预览；凭据只在受限目录）
- CREATE apps/api/.dist-a1652-admin-completion/**、apps/{user-web,admin-web}/.next-a1652-admin-completion/**（本地构建产物，不提交）
- BUILD_ONLY packages/{contracts,validation,auth,tenant}/dist/**（已有依赖，不安装或改锁文件）
- TEMP_LINK沿用c47本地已核对的40处依赖，只有workspace包改指本隔离树。所有依赖链接和node_modules排除提交和部署。

三步：契约与数据库隔离/准确计数测试；接同源API与网页/移动显示并检查错误恢复；随后补Mini快捷查看和其他管理模块，最后做同版完整发布矩阵。远端新迁移、配置和权限仅在全部本地实现与验证稳定后形成一份可审阅的精确提案，不提前扩大旧C981审批范围。

### A1.652 追加管理端校区回跳与导航布局修复

本地检查进展：数据库两组（画廊、教师照片/指南附件）PASS，包含校区隔离、管理员无个人任教班级仍可管理本校区指南、老师伪造管理能力仍403、撤下后下载404、真实审计9条及匿名对象一致；双站及Mini类型检查、双站构建PASS。12项导航/校区/角色检查、11项内容代理/Mini回归PASS。实际双站浏览器149.8秒闭环PASS，覆盖重复旧作用域Cookie下4次切换并跨页刷新、菜单折叠与手机Escape、首页动态草稿/顺序/标题/发布/撤下、教师照片、老师PDF附件读回与撤下404、原活动/素材状态回归。首个浏览器前置缺本地TLS、重复登录辅助函数未退出旧合成会话两项已保留原日志并修正，不属于现网故障。最后仅补管理按钮和面包屑的同色系样式，并重建管理站；将用该最终产物再跑同一浏览器检查。源码与构建留在隔离树，所有本地数据库均关闭并保留，无临时明文密码残留。g树cc6的第十轮独立验收已另行PASS，预览58460仍保留。五项未开通管理功能和账号安全审计继续，不以本地功能checkpoint代替全批发布门禁。003—007远端迁移/新私有配置仍未批准和执行。

负责人补充：校区选择后回跳；一级字号小于二级；二级箭头去除并按一级折叠，按日常/审核/月度/内容/账号频率排序；侧栏品牌改用指定横版原LOGO；管理布局参考ENHE后台，保留现有卡片样式、绿色及OPPO字体。继承先停止样板的要求，仅改实际产品。已只读核对ENHE本机src/app/admin/layout.tsx（260px侧栏及右侧内容布局）；公网后台读取不可用，不冒称已登录查看。线上既有Nginx三份目标配置只读核对，网站未配置Cookie改写或丢弃规则；实际回跳原因继续以可复现证据定位，不凭猜测改云端。

精确追加写集：
- MODIFY apps/admin-web/src/app/admin-shell-frame.tsx、admin-shell.css、admin-routes.ts
- MODIFY apps/user-web/src/app/web/community-panel.tsx（家长评价审核的紧凑筛选栏、列表层级及中文错误反馈；审核/公开权限和原文不改）
- MODIFY apps/user-web/src/app/web/campus-selector.tsx（选择后核对服务端读回，不把HTTP200冒称已保存）
- MODIFY packages/contracts/src/website-campus.ts、website-session.ts
- MODIFY packages/contracts/test/website-campus.test.ts、website-access.test.ts（现有会话测试位置）
- MODIFY packages/brand-assets/website-campus-proxy.ts
- CREATE apps/admin-web/public/assets/admin-brand-logo.png、apps/user-web/public/assets/admin-brand-logo.png（仅复制负责人指定原图，SHA-256 FD9201471DA20753A753A6DE08180647384B4CDD5B7281A7E3F2542C901EFED7；原图不改）
- CREATE apps/admin-web/test/admin-navigation.test.mjs
- MODIFY apps/user-web/test/campus-directory-proxy.test.mjs（现有校区切换同源代理测试）
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md
- CREATE artifacts/rc-a1652/run/integration/**（隔离浏览器回跳复现、目标只读检查和新版实测；无真实凭据或现网业务写入）

将校区选择留在“我的账号”资料卡，与之前已确认要求一致；选择只影响当前浏览会话，不改变任何成员校区范围。首先复现旧作用域Cookie冲突，再用当前候选重复切换并检查有记录的两校区、刷新、跨页面及退出登录。新旧Cookie都按服务端实际成员范围验证，不能借修复放宽校区隔离。侧栏只展开当前分组，所有分组均可键盘展开/关闭，移动抽屉继续有Escape和焦点返回；我的账号排在末位。

### A1.652 最终整合续作：停止样板，补齐实际内容管理

负责人最新要求为先不设计，先完成全部优化再推送部署。本地cc6b7dbaac4a8f7f4f0033aec3b21343ad162ccf及其双站浏览器证据保留；在隔离树C:/Users/Administrator/AppData/Local/Temp/tongxin-a1652-integration/source继续同一A1.652，不建立并行治理版本。样板预览已停止，不做样板修改。用户新增照片五张及品牌、字体、全部已验证角色隔离均保留。

下一步补齐独立首页动态编排（顺序、逐图标题、草稿/明确发布/撤下），避免必须伪造一条带日期的校园活动才能更新首页。默认素材只在未配置时使用；已明确撤下时不得重新回退到默认照片。新增配置使用同校区素材实际引用，与活动、教师照片、指南附件共同防止删除仍在使用的素材。教师原照片保留，新增素材引用仅在明确选择后生效。普通老师/家长无管理权限。用户已授权本地功能开发；新的007迁移、云端权限和配置另列一次可审阅提案，本阶段不执行远端。

精确写集：
- CREATE apps/api/prisma/migrations/202612010007_content_links/migration.sql
- CREATE packages/contracts/src/campus-gallery.ts
- MODIFY packages/contracts/src/index.ts、packages/contracts/src/campus-content.ts
- MODIFY packages/contracts/src/operation-audit.ts、apps/api/src/modules/audit/prisma-operation-audit.service.ts（真实内容事件进入既有校区审计；匿名对象引用保留）
- CREATE packages/contracts/test/campus-gallery.test.ts
- MODIFY packages/contracts/package.json（只将新画廊契约测试加入既有脚本，不改任何依赖或锁文件）
- CREATE apps/api/src/modules/campus-content/prisma-campus-gallery.service.ts
- MODIFY apps/api/src/modules/campus-content/prisma-campus-media.service.ts
- MODIFY apps/api/src/nest/campus-content.module.ts、api-tokens.ts、production-api-options.ts
- MODIFY apps/api/src/nest/website-community.module.ts
- MODIFY apps/api/src/modules/staff-library/prisma-staff-library.ts、operations.ts
- CREATE apps/api/test/prisma-campus-gallery.integration.test.ts、campus-content-links.integration.test.ts
- MODIFY packages/brand-assets/website-campus-content-proxy.ts
- MODIFY apps/admin-web/src/app/admin/content/content-panel.tsx、content-panel.module.css
- CREATE apps/admin-web/src/app/admin/content/gallery-panel.tsx（独立首页动态编辑，复用既有绿色表单样式）
- CREATE apps/admin-web/src/app/admin/content/links-panel.tsx（教师照片/老师资料附件的明确绑定与解除）
- MODIFY apps/user-web/src/app/api-local/[...path]/handler.ts、src/app/web/staff/library-panel.tsx（老师附件列表与有界私有下载）
- MODIFY apps/user-web/src/app/web/visitor/public-campus-content.ts、route-view.tsx、campus-carousel.tsx
- MODIFY apps/mini-program-taro/src/public/campus-content-client.ts、use-campus-activities.ts、src/pages/visitor/home/index.tsx
- MODIFY apps/admin-web/test/campus-content-proxy.test.mjs、apps/mini-program-taro/test/campus-content-client.test.mjs
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md
- CREATE artifacts/rc-a1652/run/integration/**（依赖链接清单、本地生成/编译/测试、合成预览与发布准备，无敏感值）
- CREATE apps/api/.dist-a1652-integration/**、apps/{user-web,admin-web}/.next-a1652-integration/**（验证产物，不提交）
- BUILD_ONLY apps/api/src/generated/prisma/**、packages/{contracts,auth,validation,tenant}/dist/**（现有生成工具，锁文件和依赖不改）
- TEMP_LINK artifacts清单中的40处node_modules到原已核对依赖；仅workspace包指向本隔离树。保留被工具阻止清理的旧链接，排除所有链接及依赖目录于提交和部署。

三步执行及检查：先用本地数据库证明配置与素材引用约束、版本冲突和校区隔离；再接HTTP及三端并跑真实浏览器发布/撤下回读；随后补齐仍未开通的五个模块和账号安全审计，稳定后封存同源候选做完整发布矩阵。已通过且源码未变的独立回执保留，新增行为需要实际验证。尚未完成项不提前宣称可用。

## A1.652 按角色登录、页面隔离及导航修复（2026-12-01）

### A1.652 现网角色范围诊断与月报提示修复

核心封存版本ebacfaab264d1ff84af64333efd41771a5ce4cda已按C981审批推送GitHub并部署腾讯云，两个网站切换02:44:44Z、公网19项通过；迁移身份已撤销。原13项未接模块只代表该线上核心版，本树后续已独立验证5项，8项仍在续作。最高管理员5校区、其他管理员仍1校区，经只读数据库逐岗位核对；老师现有负责班级0，家长有效关联0，未获依据不得替他们分班/绑定。两类月报403沿用服务端严格班级隔离，不增加权限、不修改名单或线上数据。关系审核对缺少binding:review的普通老师直接访问403为预期。consent-policies404为既有未接模块，另行完成持久化治理接口，不把它冒称已关闭。

本次只修复网页和Mini的月报错误解释：只有从同一会话身份核实老师岗位、feedback:read及校区，并从同源班级目录核实该校区确实无负责班级，才提示“当前校区尚未分配负责班级，请联系校区管理员。”；其他403保持权限拒绝，401仍登录失效，网络/格式失败不误称未分班。请求晚到或退出不得复原旧资料；本地专用合成用例验证后再随同版候选构建。

精确补充写集：
- MODIFY packages/contracts/src/website-role.ts
- MODIFY packages/contracts/test/website-access.test.ts
- MODIFY apps/user-web/src/local-synthetic/invite-staff-monthly-client.ts
- MODIFY apps/user-web/src/local-synthetic/invite-staff-child-monthly-client.ts
- MODIFY apps/user-web/src/local-synthetic/invite-staff-monthly-client.test.ts
- MODIFY apps/user-web/src/local-synthetic/invite-staff-child-monthly-client.test.ts
- MODIFY apps/mini-program-taro/src/pages/staff/monthly/index.tsx
- MODIFY apps/mini-program-taro/src/pages/staff/child-monthly/index.tsx
- MODIFY apps/mini-program-taro/test/staff-monthly-page.test.mjs
- MODIFY apps/mini-program-taro/test/child-monthly-pages.test.mjs
- MODIFY apps/mini-program-taro/test/helpers/staff-monthly-page-harness.mjs
- MODIFY apps/mini-program-taro/test/helpers/child-monthly-page-harness.mjs（仅加载真实共享判断，不模拟规则）
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md
- CREATE artifacts/rc-a1652/run/role-scope/**（本地验证及诊断，不含凭据）

### A1.652 负责人新增版式与账号导航优先修复（2026-12-01）

负责人追加素材目录：C:/Users/Administrator/Desktop/同芯学院资料/学园动态，已定向核到5张PNG。只用这5张替换首页动态默认照片，标题沿用文件所给文案；不读取其他资料、不生成替代照片、不增加人物信息。Web资产只做保持构图的等比例压缩并剥离附带元数据，原文件不改；Mini通过既有官网HTTPS读取，避免把大图塞入小程序包。增加精确写集：CREATE packages/brand-assets/campus-dynamics.ts；CREATE apps/user-web/public/assets/campus-dynamics/{encouragement,clean-plate,reading-trip,learning-environment,autumn-outing}.webp；MODIFY apps/mini-program-taro/test/visitor-home-images.test.mjs（原团队图片仍保留在教师区，动态区新增5图/3秒/逐图标题断言）。前端两端共用同一默认照片清单，管理活动已发布照片仍优先使用，确保管理员可以持续更新。


eea0c07a0对应的双站构建、16项目标测试及真实数据库浏览器内容闭环PASS，证据run/content/browser-validation.json；仍仅本地，其他未接模块继续，不宣称全项目完成。负责人新增七项先处理，再与既有范围整合发布。已定位共用卡片min-height和column+align-items:end造成大空白/靠右，以及登录模块底部单列覆盖。四张原图均3:1，封面按同一固有比例无上下留白；其他标题卡片恢复内容自适应、左对齐。页尾徽章宽高减半，不换素材/主题色/字体。轮播普通情况下默认3秒循环，保持人工暂停、失焦/隐藏暂停和系统减少动效；照片标题复用持久images.alt作为轮播副标题和无障碍说明，由活动编辑页管理员编辑。校区选择只移动显示位置，不改服务端范围、成员关系或账号权力，切换后仍全页刷新。

精确补充写集：
- MODIFY packages/brand-assets/web-interface.css
- MODIFY apps/user-web/src/styles/user-web.css、apps/user-web/src/app/web/login/login-panel.module.css
- MODIFY apps/user-web/src/app/web/visitor/campus-carousel.tsx、route-view.tsx、site-header.tsx
- MODIFY apps/user-web/src/app/web/account/account-panel.tsx、page.page.tsx
- MODIFY apps/admin-web/src/app/admin-shell-frame.tsx、apps/admin-web/src/app/admin/account/account-panel.tsx
- MODIFY apps/admin-web/src/app/admin/content/content-panel.tsx（每张照片的标题编辑说明）
- MODIFY apps/mini-program-taro/src/pages/visitor/home/index.tsx
- MODIFY apps/mini-program-taro/src/pages/visitor/home/index.css（轮播逐图标题排版）
- MODIFY apps/mini-program-taro/src/directory/panel.tsx、src/community/panel.tsx、src/components/supply-panel.tsx
- MODIFY apps/mini-program-taro/src/pages/admin/audit/index.tsx、src/pages/admin/staff-credentials/index.tsx、src/pages/admin/statistics/index.tsx、src/pages/staff/workbench/index.tsx、src/pages/account/index.tsx
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md
- CREATE artifacts/rc-a1652/run/priority-ui/**（版式回归、逐页截图及样板；构建仍用原已记录的隔离产物目录）
- MODIFY artifacts/rc-a1652/run/content/**（浏览器对校区入口的新位置及版式检查，不削弱权限/版本断言）
网站账号页继续同角色全导航且“我的账号”最后；老师按能力显示六个常用入口，家长仍只见家长入口，管理员统一进入/admin/account。Mini同步移动选择器到账号资料卡，不机械复制桌面管理布局。独立设计样板使用Hallmark，新主题仅做回环预览供负责人挑选，不替换现网；既有品牌绿、OPPO Sans和已授权真实素材保留。

### A1.652 公开活动与轮播第六步（仅本地）

第五步保存3dc1470f5：管理页面/同源代理7项契约与边界测试、管理站类型检查通过；尚未进行本树浏览器/整体发布验收。继续把实际已发布活动同步网站、手机网页与Mini访客页。公开响应仅有白名单字段，私有备注/文件及未发布草稿不能进入前端；图片通过服务器已验证的public_ref和实际发布引用读取。网站和Mini在刷新/重新进入时重新读取，不用本地示例充当已发布活动。首页没有动态图片时仍保留原获准展示的三张机构照片，读取失败明确提示。轮播保留暂停、手动切换、失焦暂停和低动态偏好。图片URL从受控API和UUID生成，不允许自由外链。

精确补充写集：
- MODIFY packages/contracts/src/campus-content.ts、packages/contracts/test/campus-content.test.ts
- MODIFY packages/brand-assets/website-campus-content-proxy.ts
- MODIFY apps/admin-web/test/campus-content-proxy.test.mjs（公开边界测试）
- CREATE apps/user-web/src/app/web/visitor/public-campus-content.ts
- MODIFY apps/user-web/src/app/api-local/[...path]/handler.ts、apps/user-web/src/app/web/visitor/route-view.tsx、apps/user-web/src/app/web/visitor/campus-carousel.tsx
- CREATE apps/mini-program-taro/src/public/campus-content-client.ts、apps/mini-program-taro/test/campus-content-client.test.mjs
- CREATE apps/mini-program-taro/src/public/use-campus-activities.ts（三个访客页共用的重新进入刷新/晚到请求隔离）
- MODIFY apps/mini-program-taro/test/visitor-home-images.test.mjs（随首页新增发布轮播检查，不降低原图片保留要求）
- MODIFY apps/mini-program-taro/src/pages/visitor/home/index.tsx、apps/mini-program-taro/src/pages/visitor/activities/index.tsx、apps/mini-program-taro/src/pages/visitor/activity-detail/index.tsx
- MODIFY apps/mini-program-taro/src/pages/visitor/activities/index.css、apps/mini-program-taro/src/pages/visitor/activity-detail/index.css
- MODIFY apps/mini-program-taro/test/visitor-activities.test.mjs（旧示例工具测试保留，正式页面断言改为持久数据和失败分支）
- CREATE apps/user-web/.next-a1652-content/**；构建next-env.d.ts仅核对后恢复，不进入提交和包
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md
- CREATE artifacts/rc-a1652/run/content/**（本地构建/真实数据库浏览器/受限凭据与独立预览）

### A1.652 内容同源代理和管理页面第五步（仅本地）

第四步HTTP与生产接线已保存2f328b120；上传/下载和角色边界两组用例、网页19项和Mini23项月报回归通过。下一步只接通素材、活动及发布三个页面：同源代理严格校验输入/输出，拒绝前端伪造范围及跨站写入，不放大旧代理的全局正文限制。管理员上传、确认素材、编辑草稿、核对后发布/撤下均用真实接口；仍被草稿或已发布内容引用的素材不能归档/删除，需先在相应内容中解除引用。草稿变更不自动覆盖公开快照。所有写操作保留版本冲突；切校区/退出/卸载后不得回显晚到的旧校区结果。现网、新006迁移及私有配置保持原授权边界。教师照片和指南引用、小程序和公开活动接入继续后续步骤，本步不宣称三项完整交付。

精确补充写集：
- MODIFY packages/contracts/src/campus-content.ts、packages/contracts/test/campus-content.test.ts（管理投影和公开列表校验）
- CREATE packages/brand-assets/website-campus-content-proxy.ts
- CREATE apps/admin-web/test/campus-content-proxy.test.mjs
- MODIFY apps/admin-web/src/app/api/admin/[...path]/handler.ts（提前分发，不放宽旧正文限制）
- CREATE apps/admin-web/src/app/admin/content/content-panel.tsx、content-panel.module.css
- MODIFY apps/admin-web/src/app/admin/files/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/activities/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/publishing/page.page.tsx
- MODIFY apps/admin-web/src/app/production-module-status.ts（三项页面切到真实同源接口；本地浏览器未通过不发布）
- CREATE apps/admin-web/.next-a1652-content/**；构建临时生成next-env.d.ts仅哈希核对还原，不进入提交或包
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md
- CREATE artifacts/rc-a1652/run/content/**（本地测试、构建及同版合成预览；不含凭据）

### A1.652 内容接口第四步（仅本地）

仅把本批新增导入放回源文件顶部（网页两个月报客户端、Mini两个月报页和本步API三文件）；不重排旧导入、不改原业务逻辑。两次HTTP启动缺失依赖已记为INFRASTRUCTURE_ISSUE，按声明闭包补齐contracts/auth/validation/tenant的现有TS编译产物后，HTTP及生产配置两个用例均通过。无安装或锁文件变化。

负责人已确认微信线上版和开发版均1.0.5；本批下一次上传选1.0.6，审核状态尚未另行核实。不提前上传旧核心小程序来冒称包含本树新修复。原网站ebacfaab已上线；本树按完整候选门禁及单独数据库/私有配置审批后一起发布。

活动/素材真实数据库三组闭环通过，继续接入同源HTTP边界。上传采用有界原始二进制和小型编码元信息，不放宽整个Nest的JSON解析限制；服务端核实真实字节/范围/版本，响应不返回私有载荷、密钥、SQL或原始异常。公开API仅暴露已发布快照及有效图片，PDF只供当前校区管理员下载。生产接口只在独立CAMPUS_CONTENT_PRIVATE_KEY_FILE已配置时注册；新表、必要权限及这个配置尚未获远端批准，本阶段不改云端。旧静态/原型模块与已上线包保持可回退，未接入的项目继续明确保留。

精确补充写集：
- CREATE apps/api/src/nest/campus-content.module.ts
- CREATE apps/api/test/campus-content-http.test.ts
- CREATE apps/api/test/campus-content-production-wiring.test.ts
- MODIFY apps/api/src/nest/api-tokens.ts
- MODIFY apps/api/src/nest/api.module.ts
- MODIFY apps/api/src/nest/production-api-options.ts
- MODIFY apps/api/package.json（仅追加本地HTTP/接线测试，不改依赖）
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md
- CREATE artifacts/rc-a1652/run/content/**（本地验证、受限配置和交接）

### A1.652 活动草稿与发布快照第三步（仅本地）

第二步真实素材服务/加密/契约已通过本地验证；尚未注册HTTP或管理页面，不计入已开通模块。继续实现当前校区活动的持久草稿、独立公开快照、单独发布/下架和真实素材引用。编辑草稿保留原公开快照；未确认/过期/跨校区素材不能发布；失败事务不移除原公开引用。只有已发布且全部公开图片仍有效的活动进入公开列表。老师/家长即使传入管理能力声明也须被持久角色校验拒绝。HTTP、教师照片/指南真实引用、统一发布页及移动端/小程序接入仍在后续实施，不提前标记可用。

精确补充写集：
- CREATE apps/api/src/modules/campus-content/prisma-campus-activity.service.ts
- CREATE apps/api/test/prisma-campus-activity.integration.test.ts
- MODIFY packages/contracts/src/campus-content.ts
- MODIFY packages/contracts/test/campus-content.test.ts
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md
- CREATE artifacts/rc-a1652/run/content/**（本地测试/封存证据）

### A1.652 内容素材服务第二步（仅本地）

源码自检发现UUID大小写可能导致素材AAD与数据库规范化ID不一致；先增加大小写存取回归，再统一加密身份的规范形式。只影响尚未接入/上线的素材代码，不改既有目录加密或原数据。补充MODIFY apps/api/src/modules/campus-content/private-media.ts、apps/api/test/private-campus-media.test.ts。

7e3b056bb1748a94a02816b33a1cf0f05ddda574保存基础约束和未分班提示；不代表整站构建/独立浏览器验收通过，不推送或部署。继续实现真实加密上传、限定读取、重命名/有效期与版本状态操作，范围仅当前校区的有效机构管理员；公开读取必须同时验证已发布活动或教师实际引用，私有PDF绝不公开。仍有引用的撤回/归档先拒绝，本阶段不做未获逐项影响确认的自动级联；替换与发布联动在后续服务中整体闭环后才开通管理页面。每校区最多200份、100MiB（包括软删除保留的数据），并发配额在事务锁下检查；不使用内存存储冒称持久化。

精确补充写集：
- CREATE apps/api/src/modules/campus-content/prisma-campus-media.service.ts
- CREATE apps/api/test/prisma-campus-media.integration.test.ts
- MODIFY packages/contracts/src/campus-content.ts
- MODIFY packages/contracts/test/campus-content.test.ts
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md
- CREATE artifacts/rc-a1652/run/content/**（本地56532专用库及工具，验证后关闭并保留）

最终集成预览按负责人最新QA口径准备：三角色共享的同一虚构孩子/负责班级/批准监护关系；另外保留有feedback:read但无负责班级的老师。现网只读核验，不准备现网家庭写入或追加普通老师班级权限。根目录误生成的.dist-a1652-content只作为本轮临时编译残留保留，排除输入/提交/部署；有效编译根为apps/api/.dist-a1652-content。

### A1.652 文件、活动与发布联动续作（WEB-10已独立通过）

真实PostgreSQL约束用例已先复现：已发布引用在撤销公开确认时仍可成功更新，属于PRODUCT_ISSUE；同一修正还对教师资料中的实际photo_asset_id补做状态约束，避免引用登记缺项时可归档公开照片。只修正未批准/未远端执行的006草稿，不改001—005或现网。

DDL对象收敛：新增campus_media_assets、campus_activities、campus_media_references、campus_content_events四表；web_teacher_profiles只加可空photo_asset_id及同校区外键，不搬动旧照片或旧记录。引用表用三个真实复合外键分别指向活动、教师介绍和老师资源/指南，禁止只登记一个无法回读的引用名称。新上传加密数据有容量约束；公开图片需人工确认，私有PDF不进公开引用。活动编辑与公开快照分开；未来下架、替换与附件联动在同一事务及版本核对中处理。资源/指南当前状态为PUBLISHED/REVOKED，后续接入时按其实际规则，不捏造不存在的草稿状态。

74b800327f3b92ffa97cfe6f7ad8033b473ce225的WEB-10独立复验通过：断网中文提示、清空旧列表、刷新200，受控503及非法日期不发请求，三角色隔离/退出保留。原审计49306与回修58298、其他已验收预览都保留；8项管理模块和机构账号审计仍开放。当前仅同一A1.652在C:/Users/Administrator/AppData/Local/Temp/tongxin-a1652-publishing/source、codex/a1652-content-publishing本地续作，无远端操作。

三步：先实现真实素材存储/契约和迁移，本地测试输入与加密边界；再接活动持久化、引用一致性及明确人工发布/撤回，并用实际数据库验证跨角色/校区、版本并发与回滚；最后接网页/移动网页/Mini并独立复测，同版构建封存。保持主题、字体和现有页面风格；正式UI样板仍在功能发布后另供负责人挑选。

采用现有PostgreSQL保存有界加密素材，不创建付费存储或依赖，不使用InMemoryCosStorage冒称真实存储，不把元数据登记冒称已上传文件。PNG/JPEG/WebP图片和私有PDF由服务器核实内容、字节数及SHA；图片仅在机构管理员确认公开许可、发布引用后才允许公开读取，PDF仅管理下载。单文件最多5MiB、每校区有限配额。加密使用既有服务端私有主密钥的独立用途派生，不在任何客户端或日志出现密钥；未配置时明确不可用。旧私有目录数据格式不改。实际远端新表/授予及配置用途须完成后形成精确可审阅提案，延续尚未批准边界；这里只做合成库迁移。

公开活动草稿、已发布快照、版本和下架分开；修改草稿不能悄悄修改现网已发布内容。引用检查必须对应真实内容，跨校区拒绝；归档/软删除有引用时拒绝，撤回或更换引用须明确核对影响并原子更新关联公开状态。文件、活动和发布事件进入共享审计，读取不泄露正文/文件字节。历史静态构建素材、教师旧照片和指南引用须核对实际存储后接入，尚未接入时明确列出，不以空元数据伪称全部完成。

本阶段精确写集（仅契约/存储地基；后续服务和各端文件在修改前补入同一记录）：
- CREATE apps/api/test/campus-content-schema.test.ts（仅本机56532真实迁移约束验证）
- MODIFY apps/api/package.json（把无数据库的加密/签名单测接入现有test脚本，不改依赖）
- CREATE packages/contracts/src/campus-content.ts
- CREATE packages/contracts/test/campus-content.test.ts
- MODIFY packages/contracts/src/index.ts
- MODIFY packages/contracts/package.json
- CREATE apps/api/src/modules/campus-content/private-media.ts
- CREATE apps/api/test/private-campus-media.test.ts
- CREATE apps/api/prisma/migrations/202612010006_campus_content/migration.sql
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md
- CREATE artifacts/rc-a1652/run/content/** 与content-private/**仅本地工具/受限合成库/回执，排除Git/部署。
- TEMP 临时依赖链接40项仅映射本树，不安装依赖/改锁；后续next-env和构建输出均排除。

源码检出字节对齐（只从上批封存输入恢复行尾或复制已授权媒体，不改行为）：
- RESTORE_BYTES_EOL_ONLY apps/admin-web/src/app/admin/audit-logs/page.page.tsx
- RESTORE_BYTES_EOL_ONLY apps/admin-web/src/app/api/admin/[...path]/handler.ts
- RESTORE_BYTES_EOL_ONLY apps/admin-web/src/app/production-module-status.ts
- RESTORE_BYTES_EOL_ONLY apps/api/package.json
- RESTORE_BYTES_EOL_ONLY apps/api/src/nest/admin-audit.controller.ts
- RESTORE_BYTES_EOL_ONLY apps/api/src/nest/admin-audit.module.ts
- RESTORE_BYTES_EOL_ONLY apps/api/src/nest/api-tokens.ts
- RESTORE_BYTES_EOL_ONLY apps/api/src/nest/api.module.ts
- RESTORE_BYTES_EOL_ONLY apps/api/src/nest/production-api-options.ts
- RESTORE_BYTES_EOL_ONLY apps/mini-program-taro/config/index.ts
- RESTORE_BYTES_EOL_ONLY apps/mini-program-taro/src/app.config.ts
- RESTORE_BYTES_EOL_ONLY apps/mini-program-taro/src/auth/invite-session.ts
- RESTORE_BYTES_EOL_ONLY apps/mini-program-taro/src/community/panel.tsx
- RESTORE_BYTES_EOL_ONLY apps/mini-program-taro/src/pages/admin/audit/index.css
- RESTORE_BYTES_EOL_ONLY apps/mini-program-taro/test/staff-monthly-page.test.mjs
- COPY_AUTHORIZED_MEDIA apps/user-web/public/assets/field-poster.jpg
- COPY_AUTHORIZED_MEDIA apps/user-web/public/assets/field.mp4
- RESTORE_BYTES_EOL_ONLY packages/contracts/openapi/v1.json
- RESTORE_BYTES_EOL_ONLY packages/contracts/package.json
- RESTORE_BYTES_EOL_ONLY packages/contracts/src/index.ts
- RESTORE_BYTES_EOL_ONLY packages/contracts/test/schema.test.ts
- RESTORE_BYTES_EOL_ONLY tests/e2e/website-operation-audit.spec.mjs

### A1.652 独立复测WEB-10审计网络提示回修

字节对齐预检：隔离worktree检出时19个未改变行为的文件仅行尾与封存输入不同。为严格复用原API/用户站/Mini而不放宽哈希校验，只恢复下列路径为原baa9d46封存工作树的相同字节；逐文件先断言仅CRLF/LF差异，不改逻辑。管理站在字节对齐后重新构建，原初次通过日志保留。
- RESTORE_BYTES apps/admin-web/src/app/admin/audit-logs/page.page.tsx
- RESTORE_BYTES apps/admin-web/src/app/api/admin/[...path]/handler.ts
- RESTORE_BYTES apps/admin-web/src/app/production-module-status.ts
- RESTORE_BYTES apps/api/package.json
- RESTORE_BYTES apps/api/src/nest/admin-audit.controller.ts
- RESTORE_BYTES apps/api/src/nest/admin-audit.module.ts
- RESTORE_BYTES apps/api/src/nest/api-tokens.ts
- RESTORE_BYTES apps/api/src/nest/api.module.ts
- RESTORE_BYTES apps/api/src/nest/production-api-options.ts
- RESTORE_BYTES apps/mini-program-taro/config/index.ts
- RESTORE_BYTES apps/mini-program-taro/src/app.config.ts
- RESTORE_BYTES apps/mini-program-taro/src/auth/invite-session.ts
- RESTORE_BYTES apps/mini-program-taro/src/community/panel.tsx
- RESTORE_BYTES apps/mini-program-taro/src/pages/admin/audit/index.css
- RESTORE_BYTES apps/mini-program-taro/test/staff-monthly-page.test.mjs
- RESTORE_BYTES packages/contracts/openapi/v1.json
- RESTORE_BYTES packages/contracts/package.json
- RESTORE_BYTES packages/contracts/src/index.ts
- RESTORE_BYTES packages/contracts/test/schema.test.ts

独立QA在baa9d46合成预览复现：审计页点击应用筛选且短时网络中断时直接显示浏览器Failed to fetch，刷新恢复200。原49306预览与数据保留。当前C:/Users/Administrator/AppData/Local/Temp/tongxin-a1652-content/source、codex/a1652-audit-retry仅回修这项，不启动内容模块产品修改。先补同一真实网页用例的单次请求中断、中文提示/清空旧列表/刷新恢复断言，再统一受控中文错误，保留401/403/400及响应异常区分。只重建受影响管理站；其余API、用户站和Mini与原封存源码逐文件一致，复制原产物并保留来源哈希，不冒称重建。新自测56530、独立预览56531；不改旧库、旧预览或远端。

精确MODIFY：apps/admin-web/src/app/admin/audit-logs/persistent-audit-panel.tsx、tests/e2e/website-operation-audit.spec.mjs、PLANS.md、docs/exec-plans/active/project-completion.md。CREATE artifacts/rc-a1652/run/audit-retry/**、artifacts/rc-a1652/run/audit-retry-private/**仅本地回执/工具/受限合成数据库与凭据，排除Git/部署。TEMP 同样40依赖链接仅在本树、apps/api/.dist-a1652-audit/**和user-web/.next-a1652-audit-user/**复用复制，apps/admin-web/.next-a1652-audit-retry-admin/**新构建；next-env和tsbuildinfo排除。主题/字体不变，无依赖或能力/迁移变化。

### A1.652 持久化审计查询续作（证照独立预览保留）

本项本地验证结果：双站/API/Mini均以985c87ef2bf5f9b1ca3273c05f8ce2af25c0601b构建通过；75项契约、264项Mini、443项API相关回归通过，8项既有需要独立数据库的API用例未在普通回归运行，本项PG56528闭环另有实际PASS。HTTP及BFF通过。真实三角色网页翻页/筛选/校区切换/刷新/无权/390px及两项证照补测PASS；公开页面有真实已发布的合成老师卡片，私有证照不在载荷；停用历史保留且直接编辑403。官方DevTools新9437端口实测8项PASS，模拟已移除，未读改真实存储，未调用真实API写入。构建后仅将E2E的业务下拉框改为可访问combobox定位、版本核对定位到历史listitem，不改产品，保留失败日志及同源复用证明。仍需独立QA复验；8项其他管理模块及无历史校区的账号审计尚未接通，整批发布保持PARTIAL。没有远端写入。

阶段记录：契约全量75项、Mini全量264项、双站相关类型检查、HTTP新旧入口权限、BFF2项及真实PG分页测试通过。新增跨来源操作者引用一致性断言先失败后修复：会员事件映射实际用户，再在校区内摘要化，避免同一人出现多个编号。105条微秒/同时间事件跨3页不重不漏，过滤游标变更拒绝、无业务写入；原始失败记录保留。OpenAPI只增加1路径/4模式，旧值不变。测试清单编辑误改月报元组已从HEAD恢复，仅在原精确路由数组追加新路径；无放宽断言。网页、官方Mini实点、构建和API回归仍须后续实际执行，当前不能发布。

独立QA第八轮回执：证照主链/到期提醒不自动停用通过；补充老师账号创建→停用旧会话失效→恢复、资源与指南发布/撤回通过。原预览无停用人员历史和公开教师卡片，两项尚未独立覆盖，本预览加入专用样本。最后集成另需两名不同审核人转班及获授权虚构模型供应商样本；不使用现网账号或儿童数据。

证照7ce6abcfafc397d16b140bba61360ace94c26b92已封存1267项源码输入；构建源46e034939bf3306e4b47d999fbeb6ec754284d4a之后仅测试配置/浏览器用例更正，产品不变。真实数据库/三角色网页/390px/原生Mini7项通过，独立预览http://127.0.0.1:53261及56527库保留运行供复测。统计80d第七轮独立PASS（65522），物资72b第六轮、接送异常e90第五轮PASS及各自原预览/数据不改。当前唯一批次A1.652；本项在C:/Users/Administrator/AppData/Local/Temp/tongxin-a1652-audit/source、codex/a1652-persistent-audit本地续作；无远端操作。

文件引用、活动和发布存在实际内容联动，后续合并处理；本项先补只读共享审计。直接读取已持久化且具备明确校区的14类来源：校区人员、教师资料/家长评价、接送异常、物资、证照、餐食发布、监护绑定、成长记录、老师日报、班级月报、孩子月报、费用、转班、校区机构内容发布。不将健康/通知当前快照冒称不可变事件，不依据当前账号校区反推无校区的历史账号事件；界面列明覆盖来源，未接通模块不伪造日志。今后新增模块必须接入自己的实际追加事件。

仅有效INSTITUTION_ADMIN且memberships:manage在可信所选校区可读；家长、老师和平台无权。新接口/admin/operation-audit；旧/admin/audit-logs及meal-publications在生产配置时也加同一持久角色复核，保留未配置生产操作服务时的冻结内存测试。只读事务、无写入控制；不新增表、能力、迁移或依赖。旧记录无校区的机构级内容发布不混进校区列表。

每次最多31天含首尾，可选固定来源，固定50条分页。游标只含完整微秒UTC时间、排序摘要和当前筛选/范围摘要，始终由可信身份限定SQL范围，不作为授权；改变校区或筛选拒绝旧游标。保存微秒避免JS毫秒截断造成漏页。返回来源、固定动作、版本、时间、操作人标签及按租户/校区摘要化的对象/操作人引用，不返回儿童身份、正文、联系方式、密钥、票据或原请求。平台匿名运营另项处理。

验证：契约非法范围/来源/私有字段与游标外形；真实临时PG56528多来源、微秒同毫秒分页不重不漏、日期/校区/角色/停用拒绝和零业务写入；HTTP/BFF防伪、旧审计入口拒绝；三角色网页和390px；Mini完整会话路径/官方工具；构建与回归。独立预览另用56529并保留已验收旧预览。共享依赖只临时链接本树，工作区包目标必须指向本树，生成next-env排除Git/部署。

精确写集：
- CREATE packages/contracts/src/operation-audit.ts
- CREATE packages/contracts/test/operation-audit.test.ts
- MODIFY packages/contracts/src/index.ts
- MODIFY packages/contracts/package.json
- MODIFY packages/contracts/openapi/v1.json
- MODIFY packages/contracts/test/schema.test.ts
- CREATE apps/api/src/modules/audit/prisma-operation-audit.service.ts
- CREATE apps/api/src/nest/operation-audit.controller.ts
- CREATE apps/api/src/nest/operation-audit.module.ts
- MODIFY apps/api/src/nest/api-tokens.ts
- MODIFY apps/api/src/nest/api.module.ts
- MODIFY apps/api/src/nest/production-api-options.ts
- MODIFY apps/api/src/nest/admin-audit.controller.ts
- MODIFY apps/api/src/nest/admin-audit.module.ts
- CREATE apps/api/test/prisma-operation-audit.integration.test.ts
- CREATE apps/api/test/operation-audit-http.test.ts
- MODIFY apps/api/package.json
- CREATE packages/brand-assets/website-operation-audit-proxy.ts
- MODIFY apps/admin-web/src/app/api/admin/[...path]/handler.ts
- MODIFY apps/admin-web/src/app/admin/audit-logs/page.page.tsx
- CREATE apps/admin-web/src/app/admin/audit-logs/persistent-audit-panel.tsx
- MODIFY apps/admin-web/src/app/production-module-status.ts
- CREATE apps/admin-web/test/operation-audit-proxy.test.mjs
- CREATE tests/e2e/website-operation-audit.spec.mjs
- CREATE apps/mini-program-taro/src/audit/client.ts
- CREATE apps/mini-program-taro/test/operation-audit.test.mjs
- CREATE apps/mini-program-taro/src/pages/admin/audit/index.tsx
- CREATE apps/mini-program-taro/src/pages/admin/audit/index.config.ts
- CREATE apps/mini-program-taro/src/pages/admin/audit/index.css
- MODIFY apps/mini-program-taro/src/auth/invite-session.ts
- MODIFY apps/mini-program-taro/src/app.config.ts
- MODIFY apps/mini-program-taro/src/community/panel.tsx
- MODIFY apps/mini-program-taro/config/index.ts
- MODIFY apps/mini-program-taro/test/staff-monthly-page.test.mjs
- MODIFY PLANS.md
- MODIFY docs/exec-plans/active/project-completion.md
- CREATE artifacts/rc-a1652/run/audit/**、artifacts/rc-a1652/run/audit-private/**（本地工具、受限合成库/凭据与回执，排除Git/部署）
- TEMP apps/api/.dist-a1652-audit/**、apps/{user-web,admin-web}/.next-a1652-audit-*/**、apps/{user-web,admin-web}/next-env.d.ts

### A1.652 老师资格证照本地续作（统计独立预览保留）

阶段证据：契约72项、Mini262项、数据库完整生命周期/四路并发/审计失败回滚、HTTP1项及BFF2项已执行通过。Mini类型检查发现ES2019不支持Array.at，改为等价下标访问，不改目标或安装polyfill；随后复验类型与相关契约。双站与API/Mini构建46e034939bf3306e4b47d999fbeb6ec754284d4a通过；真实数据库网页登记/修改/旧标签409/刷新/校区/390px/老师原任务访问通过，官方Mini7项内存合成实点通过且模拟移除。API相关回归442通过、8项既有数据库用例未运行（本项真实数据库闭环另有通过证据）；不是整批发布门禁。构建后只纠正API测试命令根路径和浏览器夹具路径/按实际可访问角色定位下拉框，不改产品代码，精确差异与输入回执保留。

运营统计80d53af2766ac1a7f84fa64ff8539aaf30d838c3已封存同源输入1250项；网页构建源2100d6f3与最后Mini范围差异逐项核对，原生7项、全部Mini260项和真实数据库/网页通过。独立预览http://127.0.0.1:65522及56525合成库保留运行，由独立三角色继续复验。原接送异常/物资两项独立PASS和所有原预览/历史不改；仍未上线。唯一活动批次保持A1.652，新的实现位于C:/Users/Administrator/AppData/Local/Temp/tongxin-a1652-credentials/source、codex/a1652-staff-credentials。

本项将原型中三类资格材料的新增、日期/责任岗位维护、到期提醒与历史接入正式同源API和持久化；老师/机构管理员均可作为材料所属人员，但只有当前校区的有效机构管理员（memberships:manage并核实持久角色）可管理。家长、普通老师、平台身份不可读写。按可信租户/所选校区、人员成员关系隔离；新增仅允许有效老师/机构管理员账号，停用人员历史仍可读、不能修改。同一人员同类证照维护一条当前记录并保留更新历史，避免重复提交。期限只提醒，不自动核实证书真伪、判断从业资格或改变账号权限。

新增staff_credentials与staff_credential_events两表，复合范围外键、同类唯一、条件版本、Serializable事务和同事务追加审计；不新增正式角色能力，不接外部服务，不上传证件照片或采集证件号码。精确远端SQL/最小表权限另行汇总申请，不继承原C981批准，不执行远端迁移。仅在新回环合成库56526测试，独立预览另用56527，不改旧数据库。网页复用现有主题/字体/CSS；Mini独立管理员页（37页）同步；保留明确本地开发开关下原型。

验证先失败契约/完整Mini会话调用，再真实数据库新增更新/版本冲突/并发/审计失败回滚/校区与角色隔离/停用/到期边界，HTTP/BFF防伪和响应投影，三角色网页与390px，类型/Lint/构建及官方Mini内存合成实点。现有临时依赖按准确映射只用于本树验证，不安装包或改锁文件；生成next-env排除Git/部署。不会自动提交审批、改变人员权限或出具资格判断。

精确写集：
- CREATE packages/contracts/src/staff-credentials.ts
- CREATE packages/contracts/test/staff-credentials.test.ts
- MODIFY packages/contracts/src/index.ts
- MODIFY packages/contracts/package.json
- MODIFY packages/contracts/openapi/v1.json
- MODIFY packages/contracts/test/schema.test.ts
- CREATE apps/api/prisma/migrations/202612010005_staff_credentials/migration.sql
- CREATE apps/api/src/modules/staff-credentials/prisma-staff-credentials.service.ts
- CREATE apps/api/src/nest/staff-credentials.controller.ts
- CREATE apps/api/src/nest/staff-credentials.module.ts
- MODIFY apps/api/src/nest/api-tokens.ts
- MODIFY apps/api/src/nest/api.module.ts
- MODIFY apps/api/src/nest/production-api-options.ts
- CREATE apps/api/test/prisma-staff-credentials.integration.test.ts
- CREATE apps/api/test/staff-credentials-http.test.ts
- MODIFY apps/api/package.json
- CREATE packages/brand-assets/website-staff-credentials-proxy.ts
- MODIFY apps/admin-web/src/app/api/admin/[...path]/handler.ts
- MODIFY apps/admin-web/src/app/admin/staff-credentials/page.page.tsx
- CREATE apps/admin-web/src/app/admin/staff-credentials/persistent-staff-credentials-panel.tsx
- MODIFY apps/admin-web/src/app/production-module-status.ts
- CREATE apps/admin-web/test/staff-credentials-proxy.test.mjs
- CREATE tests/e2e/website-staff-credentials.spec.mjs
- CREATE apps/mini-program-taro/src/staff-credentials/client.ts
- CREATE apps/mini-program-taro/test/staff-credentials.test.mjs
- CREATE apps/mini-program-taro/src/pages/admin/staff-credentials/index.tsx
- CREATE apps/mini-program-taro/src/pages/admin/staff-credentials/index.config.ts
- CREATE apps/mini-program-taro/src/pages/admin/staff-credentials/index.css
- MODIFY apps/mini-program-taro/src/app.config.ts
- MODIFY apps/mini-program-taro/src/community/panel.tsx
- MODIFY apps/mini-program-taro/config/index.ts
- MODIFY apps/mini-program-taro/test/staff-monthly-page.test.mjs
- MODIFY PLANS.md
- MODIFY docs/exec-plans/active/project-completion.md
- CREATE artifacts/rc-a1652/run/staff-credentials/**、artifacts/rc-a1652/run/credentials-private/**（本地工具/受限合成库/凭据与回执，排除Git/部署）
- TEMP apps/api/.dist-a1652-credentials/**、apps/{user-web,admin-web}/.next-a1652-credentials-*/**、apps/{user-web,admin-web}/next-env.d.ts（隔离产物）

### A1.652 运营统计本地续作（物资独立预览保留）

原生工具连接恢复后发现 PRODUCT_ISSUE：Mini现有InviteSession仅允许无查询路径或考勤单日期，拦住新增统计日期筛选，请求未发送。失败证据native-first.log、native/receipt.json保留；停止盲试，按明确原因增加只限GET、固定统计路径、严格日期和编码班级的校验，不放宽其他路径。追加修改 src/auth/invite-session.ts 和现有统计集成测试；网页/API产品不变，只需重建Mini并重新原生复核。开发工具实际运行于F:/微信web开发者工具，插件旧C/D路径不可用，未改变全局配置或工具安装。

跨日验证首次发现新建原生PG继承Windows Asia/Shanghai时区，锁定PrismaPg的时间绑定在该会话中把UTC时间误作本地时间；只将本批新建验证数据库启动参数固定为UTC，再明确按北京时间汇总，并断言实际存储瞬时及跨日结果。原预览与记录保持。目标既有腾讯云合成库已按已核对容器/镜像/卷身份只读查得UTC，回执 artifacts/rc-a1652/run/statistics/cloud-timezone.json；未执行迁移、数据库写入或时区更改。

接送异常第五轮独立PASS；物资72b4932a7032c9979d148184728dd69d9c9bb608第六轮独立复测PASS，http://127.0.0.1:63885与精确输入保留运行，候选本地数据库/网页/Mini验证通过，不继承完整发布门禁。当前唯一活动批次仍A1.652，统计续作在 C:/Users/Administrator/AppData/Local/Temp/tongxin-a1652-statistics/source、codex/a1652-campus-statistics，不改先前预览与核心发布顺序。

运营统计沿用原型四类口径：工作任务、考勤、接送异常、健康异常；按当前授权校区、日期（含首尾最多31天）及班级筛选，分类/日期/班级/状态分组及来源编号/版本可核对。任务按到期日，考勤/接送按业务日，健康按北京时间最近更新时间及当前班级归集，不把健康数据误称为历史班级快照。不读健康文本、手机号或接送凭证，不自动判断学生或老师表现。超过10000源记录明确要求缩小范围，不输出截断后的错误总数。

只读机构管理接口；可信身份须有memberships:manage，并再核实数据库INSTITUTION_ADMIN、有效成员及所选校区。家长、老师、平台身份均不能读取本校区明细。平台匿名运营另项保留，不在本接口开放跨租户。统计事务固定READ ONLY和可重复读，数据来源保持同一快照。新统计不新增能力、表、迁移或权限，不安装依赖或改锁文件。网页同源BFF与Mini管理员独立新页面（36页）同步，去掉正式页的本机角色选择；保留明确开发模式下原型及历史测试。复用原有主题、字体、统计CSS，普通刷新不触发业务写入。

验证：纯契约非法日期/范围/字段、分组总数和来源版本核对；真实临时Prisma四类记录、空态/日期班级过滤、跨校区/机构/角色拒绝及零业务写入；HTTP/BFF伪造范围、响应校验；真实浏览器筛选刷新/角色/390px；Mini读取与官方工具实点；构建和相关回归。共享依赖临时链接限定本树，生成next-env基线不存在，排除Git/包；历史受限数据库与预览不停止。

精确写集：
- CREATE packages/contracts/src/campus-statistics.ts
- CREATE packages/contracts/test/campus-statistics.test.ts
- MODIFY packages/contracts/src/index.ts
- MODIFY packages/contracts/openapi/v1.json
- MODIFY packages/contracts/test/schema.test.ts
- MODIFY packages/contracts/package.json
- CREATE apps/api/src/modules/statistics/prisma-campus-statistics.service.ts
- CREATE apps/api/src/nest/campus-statistics.controller.ts
- CREATE apps/api/src/nest/campus-statistics.module.ts
- MODIFY apps/api/src/nest/api-tokens.ts
- MODIFY apps/api/src/nest/api.module.ts
- MODIFY apps/api/src/nest/production-api-options.ts
- CREATE apps/api/test/prisma-campus-statistics.integration.test.ts
- CREATE apps/api/test/campus-statistics-http.test.ts
- MODIFY apps/api/package.json
- CREATE packages/brand-assets/website-campus-statistics-proxy.ts
- MODIFY apps/admin-web/src/app/api/admin/[...path]/handler.ts
- MODIFY apps/admin-web/src/app/admin/statistics/page.page.tsx
- CREATE apps/admin-web/src/app/admin/statistics/campus-statistics-panel.tsx
- MODIFY apps/admin-web/src/app/production-module-status.ts
- CREATE apps/admin-web/test/campus-statistics-proxy.test.mjs
- CREATE tests/e2e/website-campus-statistics.spec.mjs
- MODIFY apps/mini-program-taro/src/auth/invite-session.ts
- CREATE apps/mini-program-taro/src/statistics/campus-statistics.ts
- CREATE apps/mini-program-taro/src/pages/admin/statistics/index.tsx
- CREATE apps/mini-program-taro/src/pages/admin/statistics/index.config.ts
- CREATE apps/mini-program-taro/src/pages/admin/statistics/index.css
- MODIFY apps/mini-program-taro/src/app.config.ts
- MODIFY apps/mini-program-taro/src/community/panel.tsx
- MODIFY apps/mini-program-taro/config/index.ts
- CREATE apps/mini-program-taro/test/campus-statistics.test.mjs
- MODIFY apps/mini-program-taro/test/staff-monthly-page.test.mjs
- MODIFY PLANS.md
- MODIFY docs/exec-plans/active/project-completion.md
- CREATE artifacts/rc-a1652/run/statistics/**、artifacts/rc-a1652/run/statistics-private/** （本地工具、受限合成数据库/凭据及回执，排除Git和部署）
- TEMP apps/api/.dist-a1652-statistics/**、apps/{user-web,admin-web}/.next-a1652-statistics-*/**、apps/{user-web,admin-web}/next-env.d.ts （本地隔离编译，不覆盖旧产物）


### A1.652 物资持久化续作（接送异常独立预览已保留）

物资本地阶段记录：真实数据库两项（生命周期、归属/班级/校区隔离、四路并发、审计失败回滚）通过，HTTP与同源代理拒绝分支已通过，全部契约65项通过。小程序老师和管理员使用分别授权的独立入口；正式网页构建与官方工具复核仍待执行。默认Turbopack不编译工作区外临时依赖链接，首次构建失败日志保留，改用既有Webpack验证流程；网页组件在网页应用目录内共享，保留网站原有Junction类型解析，不让Next的物理依赖路径引入Mini的React18类型；类型标准不变，不改产品tsconfig/依赖。

接送异常 e90c9e6ab7ad7774fad0889309a7432abda3bccb 的独立回环预览 http://127.0.0.1:63156 保留运行，源码及数据不改。当前仍唯一活动批次 A1.652，接送异常第五轮独立复测已PASS，旧预览和数据继续保留。物资本地实现使用新隔离树 C:/Users/Administrator/AppData/Local/Temp/tongxin-a1652-supply/source，codex/a1652-supply-persistence；原核心发布审批和顺序保持。

复用既有四类物资、三类用途和1至20份规则，不安装依赖、不改锁文件。新增持久化申请及追加审计两表，仅在独立回环合成数据库执行。老师只能在分派且有效班级创建、编辑草稿/退回、提交、取消本人申请；管理员在当前授权校区人工确认为可领取、退回或缺货；仅原申请老师可领取一次。无自动审批、采购付款、库存或外部服务。串行事务、版本条件、活动重复约束、审计同事务和状态检查阻止重放；读写按可信租户/校区、持久角色/班级及归属校验。

为明确物资职责，仅本地增加 supply:read/create/submit/claim 给老师，supply:read/review 给机构管理员；家长和平台无权。远端启用新表和这些角色能力须另列准确SQL及权限影响后获得批准，不能并入现有 C981 校区迁移确认。网页同源代理、真实API、手机宽度和Mini一致验证；老师与管理员使用独立Mini入口，共35页需同一产物官方工具复核。本地能力不继承原十五门禁PASS。

验证顺序：契约拒绝非法字段/数量/状态与不匹配回执的失败用例；真实数据库草稿至领取、退回重提/缺货/取消、四路并发和审计失败回滚、跨机构/校区/班级/用户拒绝；HTTP/BFF角色/同源/范围拒绝；三角色独立浏览器刷新读回及390px；Mini客户端和官方开发工具；相关类型/Lint/构建。复测预览另建数据，不复用开发自测记录。

精确写集（仅此子范围；已有接送异常产品输入保持）：
- CREATE packages/contracts/src/supply-workflow.ts
- CREATE packages/contracts/test/supply-workflow.test.ts
- MODIFY packages/contracts/src/index.ts
- MODIFY packages/contracts/src/identity.ts
- MODIFY packages/contracts/src/website-role.ts
- MODIFY packages/contracts/test/website-access.test.ts
- MODIFY packages/contracts/openapi/v1.json
- MODIFY packages/contracts/test/schema.test.ts
- MODIFY packages/contracts/test/identity.test.ts （追加新物资能力，保留原完整枚举断言）
- MODIFY packages/contracts/package.json
- CREATE apps/api/src/modules/supplies/prisma-supply-request.service.ts
- CREATE apps/api/src/nest/supply-request.controller.ts
- CREATE apps/api/src/nest/supply-request.module.ts
- MODIFY apps/api/src/nest/api-tokens.ts
- MODIFY apps/api/src/nest/api.module.ts
- MODIFY apps/api/src/nest/production-api-options.ts
- MODIFY apps/api/src/nest/invite-account.store.ts
- CREATE apps/api/test/prisma-supply-request.integration.test.ts
- CREATE apps/api/test/supply-request-http.test.ts
- CREATE apps/api/prisma/migrations/202612010004_supply_requests/migration.sql
- MODIFY apps/api/package.json
- MODIFY .gitattributes
- CREATE packages/brand-assets/website-supply-proxy.ts
- CREATE apps/user-web/src/app/web/staff/supplies/supply-panel.tsx
- DELETE packages/brand-assets/website-supply-panel.tsx （仅本续作新建后撤去，组件回到网页应用内）
- CREATE apps/user-web/src/app/web/staff/supplies/supply-panel.module.css
- DELETE packages/brand-assets/website-supply.module.css （仅本续作新建后撤去，组件回到网页应用内）
- MODIFY apps/admin-web/src/app/api/admin/[...path]/handler.ts
- MODIFY apps/user-web/src/app/api-local/[...path]/handler.ts
- MODIFY apps/admin-web/src/app/production-module-status.ts
- MODIFY apps/admin-web/src/app/admin/supply-request-review/page.page.tsx
- CREATE apps/user-web/src/app/web/staff/supplies/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/staff-navigation.tsx
- CREATE apps/admin-web/test/supply-proxy.test.mjs
- CREATE tests/e2e/website-supply-workflow.spec.mjs
- CREATE apps/mini-program-taro/src/supplies/supply-workflow.ts
- CREATE apps/mini-program-taro/src/pages/staff/supplies/index.tsx
- CREATE apps/mini-program-taro/src/pages/staff/supplies/index.config.ts
- CREATE apps/mini-program-taro/src/pages/admin/supplies/index.tsx
- CREATE apps/mini-program-taro/src/pages/admin/supplies/index.config.ts
- CREATE apps/mini-program-taro/src/components/supply-panel.tsx
- CREATE apps/mini-program-taro/src/components/supply-panel.css
- MODIFY apps/mini-program-taro/src/community/panel.tsx
- MODIFY apps/mini-program-taro/src/app.config.ts
- MODIFY apps/mini-program-taro/src/pages/staff/workbench/index.tsx
- MODIFY apps/mini-program-taro/config/index.ts
- CREATE apps/mini-program-taro/test/supply-workflow.test.mjs
- MODIFY apps/mini-program-taro/test/staff-monthly-page.test.mjs （保留所有原路由断言，仅加入两个新物资路由）
- MODIFY PLANS.md
- MODIFY docs/exec-plans/active/project-completion.md
- CREATE artifacts/rc-a1652/run/supplies/** （本地脚本、依赖链接清单、编译配置、日志和回执）
- CREATE artifacts/rc-a1652/run/supplies-private/** （受限本地合成数据库/凭据，排除Git与包）
- TEMP apps/{user-web,admin-web}/next-env.d.ts （基线不存在，仅本地类型/构建生成，排除提交/包）
- TEMP .dist-a1652-supplies/** （首次失败编译因工作目录参数产生的隔离输出，保留且排除，不复用）
- TEMP apps/api/.dist-a1652-supplies/**、apps/{user-web,admin-web}/.next-a1652-supplies-*/**、artifacts/rc-a1652/run/supplies/mini-project/** （隔离产物，不覆盖旧树）


### A1.652 管理模块本地续作（封存候选之后，非新批次）

并发补查定位到锁定 PrismaPg 7.10.0 驱动在事务提交阶段可直接抛 DriverAdapterError(TransactionWriteConflict)，已按该明确类别映射409；权限/缺表等其他错误保持失败。四路并发、审计回滚及原授权/离校保留的真实数据库检查2项通过，非同类错误单测也通过。两站及Mini产品输入未改，保留其2f59467333cc3b284abbd8c3ff52fa5c1c0e5cd6构建和原生检查，API重新编译；同版输入身份由清单逐字节核对。

接送异常本地目标检查已通过：真实 Prisma 提交/跟进/结案、并发及版本冲突、审计失败回滚及原授权/离校保留；网页三角色、390px、跨校区和家长拒绝；Mini 254项和官方开发者工具5项内存合成界面检查。独立复测尚未执行，本分支不继承旧候选的十五项发布 PASS，也未发布；原 ebacfaab 发布候选继续封存等待现有批准。编译、同版预览与独立复测按本地证据继续。

已封存发布候选 ebacfaab264d1ff84af64333efd41771a5ce4cda 保持不变，继续等待已发起的校区迁移批准。当前唯一活动开发仍为 A1.652，独立工作树 C:/Users/Administrator/AppData/Local/Temp/tongxin-a1652-management/source、分支 codex/a1652-management-continuation。13 个未开通模块先按接送异常/物资、统计与文件、授权与公开管理依序补齐。本地实现及明显虚构的合成验证可以直接继续；线上数据、额外权限、新表迁移、付费服务及跨租户能力不包含在普通本地续作授权中。封存发布候选与新增开发真实状态分别记录，不把新开发混进旧构建。

本段首个精确写集用于接送异常：复用既有 pickup_exceptions 表及会员/班级校验，不改旧表或角色模板；仅在本地新增 pickup_exception_events 追加审计表；老师使用既有 attendance:write 报告本人班级异常，管理员使用 attendance:review 在当前授权校区人工跟进/结案。旧接送授权、凭证、离校历史不被改动，异常处理不能替代离校核验。使用版本并发检查和现有操作审计；若审计存储不足，先补充准确写集再做本地迁移。两站同源 BFF 和网页、Mini 随后同步，保留原本机原型的历史测试。

验证：契约非法字段/状态失败 → API 身份、班级和校区隔离 → 真实临时 Prisma 数据库报告/跟进/结案/重复版本拒绝与原离校不变 → 同源代理拒绝伪造 → 三角色独立预览/移动端 → 必要构建。首个可测批次预留未被开发自测消费的同校区不同状态和跨校区对照，不在凭据或短时接送凭证上落盘。物资实现另补精确路径与必要 SQL 后继续，不安装生产依赖，不改变锁文件。验证依赖复用封存候选的已安装包，临时链接仅在此新树，单独列清单且不进入 Git/包。 此新树两站 next-env.d.ts 基线均不存在，仅为类型检查/构建生成并排除于提交与部署输入；分别使用 .next-a1652-management-* 和 apps/api/.dist-a1652-management，不覆盖封存产物。

- CREATE packages/brand-assets/website-pickup-exception-proxy.ts
- CREATE apps/user-web/src/app/web/staff/pickup/pickup-exception-report.tsx
- CREATE apps/mini-program-taro/src/pickup/pickup-exception.ts
- CREATE apps/mini-program-taro/src/pages/staff/pickup/pickup-exception-panel.tsx
- CREATE apps/mini-program-taro/test/pickup-exception.test.mjs
- MODIFY apps/mini-program-taro/test/pickup-pages.test.mjs （只登记新增子组件依赖，原凭证流程断言保持）
- MODIFY apps/mini-program-taro/config/index.ts
- MODIFY apps/mini-program-taro/src/pages/staff/pickup/index.tsx
- MODIFY apps/mini-program-taro/src/pages/staff/pickup/index.css
- MODIFY tests/e2e/helpers/website-role-fixture.mjs
- CREATE packages/contracts/src/pickup-exception.ts
- CREATE packages/contracts/test/pickup-exception.test.ts
- CREATE apps/api/src/modules/pickup/prisma-pickup-exception.service.ts
- CREATE apps/api/src/nest/pickup-exception.controller.ts
- CREATE apps/api/src/nest/pickup-exception.module.ts
- CREATE apps/api/test/prisma-pickup-exception.integration.test.ts
- CREATE apps/api/test/pickup-exception-http.test.ts
- CREATE apps/api/prisma/migrations/202612010003_pickup_exception_audit/migration.sql
- CREATE apps/user-web/src/app/web/staff/pickup/pickup-exception-client.ts
- CREATE apps/admin-web/src/app/admin/pickup-review/pickup-exception-panel.tsx
- CREATE apps/admin-web/test/pickup-exception-proxy.test.mjs
- CREATE tests/e2e/website-pickup-exception.spec.mjs
- MODIFY packages/contracts/src/index.ts
- MODIFY .gitattributes （只固定新增接送异常 SQL 为 LF，不改历史 SQL）
- MODIFY apps/api/package.json （只补测试命令，不改依赖或版本）
- MODIFY packages/contracts/package.json （只补测试命令，不改依赖或版本）
- MODIFY packages/contracts/openapi/v1.json
- MODIFY packages/contracts/test/schema.test.ts
- MODIFY apps/api/src/nest/api-tokens.ts
- MODIFY apps/api/src/nest/api.module.ts
- MODIFY apps/api/src/nest/production-api-options.ts
- MODIFY apps/admin-web/src/app/api/admin/[...path]/handler.ts
- MODIFY apps/admin-web/src/app/production-module-status.ts
- MODIFY apps/admin-web/src/app/admin/pickup-review/page.page.tsx
- MODIFY apps/user-web/src/app/api-local/[...path]/handler.ts
- MODIFY apps/user-web/src/app/web/staff/pickup/staff-pickup-panel.tsx
- MODIFY apps/user-web/src/app/web/staff/pickup/staff-pickup.module.css
- MODIFY apps/admin-web/src/app/admin-shell.css
- MODIFY PLANS.md
- MODIFY docs/exec-plans/active/project-completion.md
- CREATE artifacts/rc-a1652/run/management/** （本地链接、编译、合成验证和回执，不进入产品源码）


本批校区持久化、最高管理员校区范围和加密配置待确认的准确补充见 artifacts/rc-a1652/run/release/campus-release-approval.md，SHA-256 C981B7FB9870C0CED9CE5FE44596700DE7386441BFD63EC1CAA06AED2DE844B3。五项本地目录数据库验证和四项迁移脚本准备检查已通过；外部迁移/权限/私有密钥配置均未执行，网站推送和部署仍等待全部门禁。


A1.651 已推送并部署，十四个公网响应及五档真实浏览器窗口通过，回执 artifacts/rc-a1651/run/release/deployment.json。本批承接负责人追加的十三项角色/导航要求、页尾徽章替换、FAQ 默认展开和登录页新文案，保持既有主题与 OPPO Sans 4.0。

1. 先用最小测试复现共用 care:read 导致家长入口出现在老师登录页、旧管理会话优先造成工作台串位、两个 BFF 会话路径不一致及 403 被显示为登录提示。统一可信身份的网页角色与入口策略；登录成功只显示“进入工作台”和“退出登录”。使用现有后端令牌与安全 Cookie，使两网站按当前所选账号使用同一身份；清理旧路径会话 Cookie，保留 HttpOnly、同源防护、服务端租户/校区/班级校验。各角色页面和对应网页代理同时实施拒绝跨角色访问，禁止仅隐藏按钮代替权限检查。未知或撤销身份关闭访问。老师发布成长记录与家长查看分开，不删除既有核心流程。

负责人明确选择“老师审核自己负责班级的请假”。本批为既有 STAFF 角色补齐 leave:review；同时闭环实测发现 GUARDIAN 缺少 care:read、leave:read，以及 STAFF、INSTITUTION_ADMIN 缺少 feedback:read，与既有已实现页面职责不一致，按负责人“举一反三检查角色及其他界面并处理”要求补齐这些读取项。读取仍分别限定已批准的孩子绑定和负责班级；沿用机构、校区过滤和审计，不修改账号、密码、班级分派或数据库，不增加审核、发布或管理权限。以负责班级成功、同校区其他班级及跨校区/机构拒绝的 API 与网页证据验证。权限是服务端现有角色模板的改正，配套代码验证通过后更新既有 API 模块并检查运行状态，保留逐字节回退。不新增认证服务，不连接生产数据库或真实儿童资料。

2. 所有 LOGO 到 /home；移除右上角黑色按钮及重复返回按钮，把面包屑放在页面内容原返回入口位置，按当前角色指向正确工作台。“我的账号”排列最后。所有按钮文字取消下划线并修正账号页登录按钮居中。删除面向用户的测试/本机/合成资料备注，保留必要的错误提示、授权用途说明和真实服务状态；不改业务记录内容。“老师服务/员工服务”统一为“老师任务”。页尾用负责人徽章原文件，网页中放大显示，不改图片内容。五项常见问题默认展开并移除两种三角标识。登录说明精确替换为“同芯学园智能管理系统，拉近学园与家长的距离，共同呵护孩子的每一个时刻。”。

3. 对统一角色和 Cookie、页级及网页代理拒绝、三种真实本机合成账号跨端登录、角色切换、请假闭环及隔离、正确工作台、面包屑/LOGO/最后账号入口、徽章与 FAQ、五档窗口执行对应测试。完成两站类型检查、Lint、构建、网站回归和十五项发布矩阵；本批 API 角色变更执行相关 API 及全套后端回归。准备同一提交的 Linux 网站包及 API 模块身份，沿用已有 GitHub 分支、腾讯云及发布授权，全部门禁通过后一起推送和部署。Mini 同步本批角色、名单、校区、教师资料与评价流程；同一候选通过本地构建、隔离回归及微信开发者工具复核后，按既有授权上传并提交审核，平台审核通过后发布。

仍使用 C 盘当前隔离候选 codex/a1652-role-navigation；D 盘现场保留。依赖、工具和既有匿名系统代理沿用，不安装新依赖、不改锁文件。新增两个纯网页身份投影/会话约定工具位于现有 contracts 包，复用已有依赖，补充 index 导出，不改已有业务类型、验证或依赖锁。两个网站的角色判断和 Cookie 约定共用这些纯函数。临时配置、脚本、编译、截图、数据库及发布证据归此副本 artifacts/rc-a1652/run、apps/api/.dist-rc-a1652-api、apps/{user-web,admin-web}/.next-rc-a1652-*、apps/user-web/.dist-rc-a1652-legacy 与 C 盘本批新建合成数据库。两个 next-env.d.ts 保存原字节并于验证后恢复。新任务范围内问题直接修复，准确写集如下；补充实际必要路径时先更新这两份同一活动计划，不新增并行治理或重复请求普通实施审批。

- CREATE packages/contracts/src/website-role.ts
- CREATE packages/contracts/src/website-session.ts
- CREATE packages/contracts/test/website-access.test.ts
- CREATE apps/user-web/src/app/website-session.ts
- CREATE apps/user-web/src/app/web/website-session-context.tsx
- CREATE apps/user-web/src/app/web/parent/layout.page.tsx
- CREATE apps/user-web/src/app/web/staff/layout.page.tsx
- CREATE apps/admin-web/src/app/website-session.ts
- CREATE apps/admin-web/src/app/admin-shell-frame.tsx
- CREATE apps/user-web/public/assets/footer-badge.png
- CREATE apps/admin-web/public/assets/footer-badge.png
- CREATE tests/e2e/website-role-navigation.spec.mjs
- MODIFY PLANS.md
- MODIFY apps/admin-web/src/app/admin-shell.css
- MODIFY apps/admin-web/src/app/admin-shell.tsx
- MODIFY apps/admin-web/src/app/admin/[[...segments]]/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/activities/activities-panel.tsx
- MODIFY apps/admin-web/src/app/admin/audit-logs/audit-logs-panel.tsx
- MODIFY apps/admin-web/src/app/admin/binding-review/binding-review-panel.tsx
- MODIFY apps/admin-web/src/app/admin/care-record-review/care-record-client.ts
- MODIFY apps/admin-web/src/app/admin/child-monthly-review/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/consent-review/consent-review-panel.tsx
- MODIFY apps/admin-web/src/app/admin/consent-review/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/fees/fees-client.ts
- MODIFY apps/admin-web/src/app/admin/fees/fees-panel.tsx
- MODIFY apps/admin-web/src/app/admin/files/files-panel.tsx
- MODIFY apps/admin-web/src/app/admin/files/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/guides/guides-panel.tsx
- MODIFY apps/admin-web/src/app/admin/health-incident-review/health-incident-review-panel.tsx
- MODIFY apps/admin-web/src/app/admin/home-content/home-content-panel.tsx
- MODIFY apps/admin-web/src/app/admin/institution/institution-overview-panel.tsx
- MODIFY apps/admin-web/src/app/admin/learning-safety/learning-safety-panel.tsx
- MODIFY apps/admin-web/src/app/admin/learning-safety/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/leave-review/leave-review-panel.tsx
- MODIFY apps/admin-web/src/app/admin/login/login-panel.module.css
- MODIFY apps/admin-web/src/app/admin/login/login-panel.tsx
- MODIFY apps/admin-web/src/app/admin/login/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/meals/meals-panel.tsx
- MODIFY apps/admin-web/src/app/admin/model-providers/provider-panel.tsx
- MODIFY apps/admin-web/src/app/admin/monthly-feedback-review/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/notice-review/notice-invite-client.ts
- MODIFY apps/admin-web/src/app/admin/notice-review/notice-review-panel.tsx
- MODIFY apps/admin-web/src/app/admin/pickup-review/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/pickup-review/pickup-review-panel.tsx
- MODIFY apps/admin-web/src/app/admin/platform-operations/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/platform-operations/platform-operations-panel.tsx
- MODIFY apps/admin-web/src/app/admin/privacy-requests/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/privacy-requests/privacy-requests-panel.tsx
- MODIFY apps/admin-web/src/app/admin/public-teachers/public-teachers-panel.tsx
- MODIFY apps/admin-web/src/app/admin/resources/resources-panel.tsx
- MODIFY apps/admin-web/src/app/admin/staff-credentials/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/staff-credentials/staff-credentials-panel.tsx
- MODIFY apps/admin-web/src/app/admin/staff-daily-review/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/staff-daily-review/staff-daily-review-panel.tsx
- MODIFY apps/admin-web/src/app/admin/staff-operations/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/staff-operations/staff-operations-panel.tsx
- MODIFY apps/admin-web/src/app/admin/staff-tasks/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/staff/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/staff/staff-members-panel.tsx
- MODIFY apps/admin-web/src/app/admin/statistics/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/statistics/statistics-panel.tsx
- MODIFY apps/admin-web/src/app/admin/student-transfers/student-transfers-client.ts
- MODIFY apps/admin-web/src/app/admin/supply-request-review/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/supply-request-review/supply-request-review-panel.tsx
- MODIFY apps/admin-web/src/app/api/admin/[...path]/handler.ts
- MODIFY apps/admin-web/test/admin-auth-route.test.mjs
- MODIFY apps/admin-web/test/admin-leave-review-invite-proxy.test.mjs
- MODIFY apps/admin-web/test/admin-meals-invite-proxy.test.mjs
- MODIFY apps/admin-web/test/binding-review-proxy.test.mjs
- MODIFY apps/admin-web/test/child-monthly-invite-proxy.test.mjs
- MODIFY apps/admin-web/test/fees-api-proxy.test.mjs
- MODIFY apps/admin-web/test/fees-proxy.test.mjs
- MODIFY apps/admin-web/test/identity-account-proxy.test.mjs
- MODIFY apps/admin-web/test/learning-institution-setting-proxy.test.mjs
- MODIFY apps/admin-web/test/monthly-feedback-invite-proxy.test.mjs
- MODIFY apps/admin-web/test/next-admin-audit-logs-browser.mjs
- MODIFY apps/admin-web/test/next-admin-care-record-browser.mjs
- MODIFY apps/admin-web/test/next-admin-consent-review-browser.mjs
- MODIFY apps/admin-web/test/next-admin-file-lifecycle-browser.mjs
- MODIFY apps/admin-web/test/next-admin-health-incident-browser.mjs
- MODIFY apps/admin-web/test/next-admin-learning-safety-browser.mjs
- MODIFY apps/admin-web/test/next-admin-leave-review-browser.mjs
- MODIFY apps/admin-web/test/next-admin-leave-review-invite-browser.mjs
- MODIFY apps/admin-web/test/next-admin-meals-browser.mjs
- MODIFY apps/admin-web/test/next-admin-notice-browser.mjs
- MODIFY apps/admin-web/test/next-admin-pickup-browser.mjs
- MODIFY apps/admin-web/test/next-admin-platform-operations-browser.mjs
- MODIFY apps/admin-web/test/next-admin-resources-browser.mjs
- MODIFY apps/admin-web/test/next-admin-shared-browser.mjs
- MODIFY apps/admin-web/test/next-admin-shell-browser.mjs
- MODIFY apps/admin-web/test/next-admin-statistics-browser.mjs
- MODIFY apps/admin-web/test/next-admin-supply-request-browser.mjs
- MODIFY apps/admin-web/test/staff-daily-invite-proxy.test.mjs
- MODIFY apps/admin-web/test/staff-tasks-invite-proxy.test.mjs
- MODIFY apps/admin-web/test/task-proxy.test.mjs
- MODIFY apps/api/src/modules/leave/prisma-leave.service.ts
- MODIFY apps/api/src/nest/invite-account.store.ts
- MODIFY apps/api/test/invite-credential-policy.test.ts
- MODIFY apps/api/test/invited-trial-startup.test.ts
- MODIFY apps/api/test/local-synthetic-invite-auth.test.ts
- MODIFY apps/api/test/local-synthetic-invite-revocation.integration.test.ts
- MODIFY apps/api/test/local-synthetic-prisma-invite-auth-session.test.ts
- MODIFY apps/api/test/prisma-invite-account.store.test.ts
- MODIFY apps/api/test/prisma-leave.integration.test.ts
- MODIFY apps/user-web/src/app/api-local/[...path]/handler.ts
- MODIFY apps/user-web/src/app/web/account/account-panel.module.css
- MODIFY apps/user-web/src/app/web/account/account-panel.tsx
- MODIFY apps/user-web/src/app/web/account/page.page.tsx
- MODIFY apps/user-web/src/app/web/login/login-panel.tsx
- MODIFY apps/user-web/src/app/web/login/page.page.tsx
- MODIFY apps/user-web/src/app/web/parent/binding/page.page.tsx
- MODIFY apps/user-web/src/app/web/parent/binding/parent-binding-panel.tsx
- MODIFY apps/user-web/src/app/web/parent/fees/page.page.tsx
- MODIFY apps/user-web/src/app/web/parent/fees/parent-fees-panel.tsx
- MODIFY apps/user-web/src/app/web/parent/home/page.page.tsx
- MODIFY apps/user-web/src/app/web/parent/home/parent-notices-panel.tsx
- MODIFY apps/user-web/src/app/web/parent/learning/learning-panel.tsx
- MODIFY apps/user-web/src/app/web/parent/learning/page.page.tsx
- MODIFY apps/user-web/src/app/web/parent/leave/leave-panel.tsx
- MODIFY apps/user-web/src/app/web/parent/leave/page.page.tsx
- MODIFY apps/user-web/src/app/web/parent/monthly/page.page.tsx
- MODIFY apps/user-web/src/app/web/parent/pickup/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/binding/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/care-review/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/care/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/child-monthly/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/daily/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/leave/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/library-panel.tsx
- MODIFY apps/user-web/src/app/web/staff/monthly/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/pickup/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/staff-navigation.tsx
- MODIFY apps/user-web/src/app/web/staff/workbench/page.page.tsx
- MODIFY apps/user-web/src/app/web/visitor/information-pages.tsx
- MODIFY apps/user-web/src/app/web/visitor/public-meals-panel.tsx
- MODIFY apps/user-web/src/app/web/visitor/route-view.tsx
- MODIFY apps/user-web/src/app/web/visitor/site-header.tsx
- MODIFY apps/user-web/src/app/web/workspace/page.page.tsx
- MODIFY apps/user-web/src/local-synthetic/invite-session.test.ts
- MODIFY apps/user-web/src/local-synthetic/invite-session.ts
- MODIFY apps/user-web/src/local-synthetic/leave-client.test.ts
- MODIFY apps/user-web/src/local-synthetic/leave-client.ts
- MODIFY apps/user-web/src/styles/user-web.css
- MODIFY apps/user-web/test/api-local-proxy.test.mjs
- MODIFY apps/user-web/test/child-monthly-invite-proxy.test.mjs
- MODIFY apps/user-web/test/next-user-web-account-browser.mjs
- MODIFY apps/user-web/test/next-user-web-build-command.test.mjs
- MODIFY apps/user-web/test/next-user-web-parent-care-browser.mjs
- MODIFY apps/user-web/test/staff-monthly-invite-proxy.test.mjs
- MODIFY docs/exec-plans/active/project-completion.md
- MODIFY packages/brand-assets/web-interface.css
- MODIFY packages/brand-assets/website-navigation.tsx
- MODIFY tests/e2e/user-web-next-admin-staff-tasks.spec.mjs
- MODIFY tests/e2e/user-web-next-care-review-parent-confirmation.spec.mjs
- MODIFY tests/e2e/user-web-next-invited-tasks-current.spec.mjs
- MODIFY tests/e2e/user-web-next-parent-binding-invite.spec.mjs
- MODIFY tests/e2e/user-web-next-parent-fees-invite.spec.mjs
- MODIFY tests/e2e/user-web-next-parent-fees-monthly.spec.mjs
- MODIFY tests/e2e/user-web-next-parent-learning.spec.mjs
- MODIFY tests/e2e/user-web-next-parent-monthly-invite.spec.mjs
- MODIFY tests/e2e/user-web-next-parent-pickup.spec.mjs
- MODIFY tests/e2e/user-web-next-parent-staff-leave.spec.mjs
- MODIFY tests/e2e/user-web-next-public-institution.spec.mjs
- MODIFY tests/e2e/user-web-next-staff-care-invite.spec.mjs
- MODIFY tests/e2e/user-web-next-staff-care.spec.mjs
- MODIFY tests/e2e/user-web-next-staff-daily-invite.spec.mjs
- MODIFY tests/e2e/user-web-next-staff-daily.spec.mjs
- MODIFY tests/e2e/user-web-next-staff-library.spec.mjs
- MODIFY tests/e2e/user-web-next-staff-monthly-invite.spec.mjs
- MODIFY tests/e2e/user-web-next-staff-pickup.spec.mjs
- MODIFY tests/e2e/user-web-next-staff-workbench.spec.mjs
- MODIFY tests/e2e/user-web-next-startup.spec.mjs
- MODIFY tests/e2e/user-web-next-visitor-public.spec.mjs
- MODIFY tests/e2e/user-web-next-visitor.spec.mjs
- MODIFY tests/e2e/website-contact-inbox.spec.mjs
- MODIFY packages/contracts/src/index.ts
- MODIFY apps/user-web/src/app/web/login/login-panel.module.css
- CREATE tests/e2e/helpers/website-role-fixture.mjs
- MODIFY apps/api/test/support/fetch-safe-port.ts
- CREATE apps/api/test/fetch-safe-port.test.ts

Windows 保留端口与既有测试端口选择冲突：只修正 test/support/fetch-safe-port.ts，对 Windows EACCES 和占用端口选择下一个候选端口；保留其他错误失败与重试上限，补回归，不修改系统保留范围或产品网络设置。
- MODIFY tests/e2e/helpers/user-web-next-browser.mjs

验证分开记录：现有管理端广泛 UI 样例走原有开发/4319 面板分支，独立 .next-rc-a1652-admin-web-ui-dev 输出；不把它称为正式接口验收。新增网站角色闭环使用两站正式构建、验证证书的本机 HTTPS API、真实邀请认证和独立 Prisma 合成数据库，覆盖跨角色拒绝、切换会话、真实请假与校区/班级隔离。二者都必须通过，不能用旧面板样例替代正式接口证据。


### 负责人追加：统一顶部卡片、教师团队及家长评价（2026-12-01）

与前面未完项目同批整合后一起推送和部署，不提前发布半成品；小程序按后续负责人追加的同步范围和条件式上传授权执行。负责人授权在需要普通方案选择时采用推荐方案继续执行。保持主题色、OPPO Sans 4.0 和三角形方向图标。
1. 先完成既有角色/会话回归，使用统一自适应顶部标题卡片，四个公开页面使用本轮四张横幅原图；首页移除可见叠加文案但保留可访问标题和原按钮，按钮改用 LOGO 绿色。导航“机构介绍”更名为“学园介绍”，教师团队从首页及学园介绍进入，保留既有五项顶部主导航。
2. 用统一 PostgreSQL 后端实现教师资料与家长评价。教师姓名、学历、职位、专长及照片由机构管理员编辑，可发布、撤下。只初始化负责人明确提供的成人资料“杨老师 / 大学本科 / 校区管理员 / 英语、数学”及照片，来源仅本轮附件，不能补造其他人员。照片按二进制在后端保存，限制格式、体积及尺寸，仅已发布名片可公开读取。
   家长使用自己的账号提交文字评价、评分、匿名公开署名和明确的公开同意；默认匿名，不采集孩子信息或联系方式。管理员审核、退回，并可单独决定首页展示。未审核、撤回及不同机构/校区的内容不得公开。作者修改后重新审核，版本冲突拒绝覆盖，保留审核操作记录。管理员不能冒充家长生成评价。无真实评价时显示整理中。
3. 本地新建三张隔离表（教师资料、评价、操作记录）并完成真实 Prisma/邀请认证及浏览器闭环、越权与版本冲突测试；覆盖照片上传、撤下、家长提交、管理员审核及首页选择。SQL 只新增表与索引，不改旧数据、账号、密码或班级。线上执行迁移前，先形成准确 SQL、哈希、必要表级运行权限与一次性身份回收方案，按既有数据库规则记录并取得对应执行授权；不把普通设计选择授权擅自扩大为未核准的数据库特权变更。其余实现与检查持续推进。
四张插画为负责人指定公开素材，直接使用原文件；成人照片为本轮明确允许创建公开教师名片的输入，不进入代码仓库和测试数据，只作为部署初始化输入；无真实儿童资料。本批照片及输入/种子回执仅在 artifacts/rc-a1652/run/seed 下，临时证书私钥、数据库和凭据均不进入提交、截图或发布包。

准确补充写集：
- CREATE packages/contracts/src/website-community.ts
- CREATE apps/api/src/nest/website-community.module.ts
- CREATE apps/api/prisma/migrations/202612010001_website_community/migration.sql
- CREATE apps/api/test/website-community.test.ts
- CREATE apps/api/test/website-community.integration.test.ts
- CREATE apps/user-web/src/app/web/visitor/public-community.ts
- CREATE apps/user-web/src/app/web/visitor/institution/teachers/page.page.tsx
- CREATE apps/user-web/src/app/web/parent/reviews/page.page.tsx
- CREATE apps/user-web/src/app/web/parent/reviews/review-panel.tsx
- CREATE apps/admin-web/src/app/admin/public-teachers/team-editor.tsx
- CREATE apps/admin-web/src/app/admin/parent-reviews/page.page.tsx
- CREATE apps/admin-web/src/app/admin/parent-reviews/reviews-panel.tsx
- CREATE tests/e2e/website-community.spec.mjs
- CREATE apps/user-web/public/assets/banner-home.png
- CREATE apps/user-web/public/assets/banner-institution.png
- CREATE apps/user-web/public/assets/banner-day-flow.png
- CREATE apps/user-web/public/assets/banner-contact.png
- MODIFY packages/contracts/src/website-role.ts
- MODIFY apps/api/src/nest/api-tokens.ts
- MODIFY apps/api/src/nest/api.module.ts
- MODIFY apps/api/src/nest/production-api-options.ts
- MODIFY apps/admin-web/src/app/admin/public-teachers/page.page.tsx
- MODIFY apps/admin-web/src/app/admin-routes.ts


### 移动端和小程序同步及后续设计样板

负责人追加小程序和移动网页同步。覆盖已授权教师团队、评价提交审核、角色入口、学园介绍称呼、校园动态轮播和窄屏顶部图片；同一后端和审批状态，不机械复制桌面导航。不增加微信能力、外部服务或依赖。已有条件式 Mini 上传审核授权继续适用，必须先同一候选构建、微信开发者工具实测、核对既有应用标识；不把网站部署等同小程序已发布。当前所有远端写入保持关闭。

先完成现有功能、必要验证和获授权的发布动作，再用 Impeccable、Emil Design Engineering 及经许可核对的 React Bits 资料制作三个可交互教育 UI 样板供负责人选择。主题色及 OPPO Sans 保留，新视觉在选择前不替换正式页面；全站方案包含桌面、移动与小程序的适配示例。动效尊重减少动态偏好、前后台可见性，轮播可手动切换和暂停、不编造活动照片。

准确补充写集：
- CREATE packages/contracts/test/website-community.test.ts
- CREATE packages/brand-assets/website-community-proxy.ts
- CREATE apps/user-web/src/app/web/visitor/campus-carousel.tsx
- CREATE apps/user-web/test/website-community-proxy.test.mjs
- CREATE apps/mini-program-taro/src/community/client.ts
- CREATE apps/mini-program-taro/src/community/panel.tsx
- CREATE apps/mini-program-taro/src/pages/visitor/teachers/index.tsx
- CREATE apps/mini-program-taro/src/pages/visitor/teachers/index.config.ts
- CREATE apps/mini-program-taro/src/pages/visitor/contact/index.tsx
- CREATE apps/mini-program-taro/src/pages/visitor/contact/index.config.ts
- CREATE apps/mini-program-taro/src/pages/parent/reviews/index.tsx
- CREATE apps/mini-program-taro/src/pages/parent/reviews/index.config.ts
- CREATE apps/mini-program-taro/src/pages/admin/community/index.tsx
- CREATE apps/mini-program-taro/src/pages/admin/community/index.config.ts
- MODIFY apps/mini-program-taro/src/app.config.ts
- MODIFY apps/mini-program-taro/src/app.css
- MODIFY apps/mini-program-taro/src/pages/visitor/home/index.tsx
- MODIFY apps/mini-program-taro/src/pages/visitor/home/index.css
- MODIFY apps/mini-program-taro/src/pages/visitor/institution/index.tsx
- MODIFY apps/mini-program-taro/src/pages/visitor/day-flow/index.tsx
- MODIFY apps/mini-program-taro/src/pages/parent/home/index.tsx
- MODIFY apps/mini-program-taro/src/pages/auth/login/index.tsx
- MODIFY apps/mini-program-taro/src/auth/role-gate.ts

- CREATE apps/user-web/src/app/web/community-panel.tsx

- MODIFY apps/user-web/next.tsconfig.json

React 表单复用现有 user-web 应用内模块，由两站薄封装调用；两应用锁定同一 React 19.3.0，避免建立额外包或依赖。用户站 Next 无输出类型配置同步启用 allowImportingTsExtensions，与管理站既有配置一致，支持原生 Node 代理回归。


数据库执行授权：负责人已明确“允许这次迁移及新表必要权限”，批准 SQL SHA-256 4D440CC788131273BAED001FDBDD89C3370C81BD2B6130210415A593DDD4AEA8。仅全批验证后执行，保留一次性身份撤销回执。
- MODIFY apps/mini-program-taro/src/auth/invite-session.ts
- MODIFY apps/mini-program-taro/test/invite-session.test.mjs
- MODIFY apps/mini-program-taro/test/role-gate.test.mjs
- MODIFY apps/mini-program-taro/tsconfig.json
- MODIFY apps/mini-program-taro/src/pages/account/index.tsx
- MODIFY apps/mini-program-taro/src/navigation.ts


顶部尺寸使用一个响应式高度变量，所有标题卡片同高、充满本页内容区；保留管理侧栏空间与视频开场的全屏设计。图片按完整画面适配，不裁掉原图文案；小屏首页按钮移至横幅紧下方以免遮住图中文字。标题和有意义文字保留可访问语义。
- MODIFY apps/admin-web/src/app/admin/accounts/managed-accounts-panel.tsx
- MODIFY apps/admin-web/src/app/admin/account/account-panel.tsx
- MODIFY apps/admin-web/src/app/admin/care-record-review/care-record-review-panel.tsx
- MODIFY apps/admin-web/src/app/admin/staff-library-panel.tsx
- MODIFY apps/admin-web/src/app/admin/student-transfers/student-transfers-panel.tsx


Mini 临时依赖：仅在当前隔离候选 apps/mini-program-taro/node_modules 创建 Junction，目标为已存在 D:\Users\HU\Documents\student-care-saas-platform\apps\mini-program-taro\node_modules；已核对 Taro 4.3.0、React 18.3.1，与候选锁定一致。记录包元数据哈希；不安装依赖或修改目标、清单、锁。类型/本地测试/构建和同产物开发者工具验证后，仅移除链接并复核原目标。依赖链接沿用负责人已批准的隔离候选临时补依赖授权。


共享资料校验使用 ES2017 可用的自有属性检查，避免 Mini JavaScript 引擎缺少 Object.hasOwn/fromEntries。字段规则与旧联系方式接口行为保持一致。Mini 页面仅把显示用员工称呼改为老师，技术枚举 STAFF 不变。
- MODIFY packages/contracts/src/web-contact.ts
- MODIFY apps/mini-program-taro/src/pages/parent/binding/index.tsx
- MODIFY apps/mini-program-taro/src/pages/parent/care-record/index.tsx
- MODIFY apps/mini-program-taro/src/pages/parent/health-notices/index.tsx
- MODIFY apps/mini-program-taro/src/pages/parent/leave/index.tsx
- MODIFY apps/mini-program-taro/src/pages/parent/pickup/index.tsx
- MODIFY apps/mini-program-taro/src/pages/staff/care-record/index.tsx
- MODIFY apps/mini-program-taro/src/pages/staff/child-monthly/index.tsx
- MODIFY apps/mini-program-taro/src/pages/staff/daily-report/index.tsx
- MODIFY apps/mini-program-taro/src/pages/staff/health-report/index.tsx
- MODIFY apps/mini-program-taro/src/pages/staff/leave/index.tsx
- MODIFY apps/mini-program-taro/src/pages/staff/monthly/index.tsx
- MODIFY apps/mini-program-taro/src/pages/staff/pickup/index.tsx
- MODIFY apps/mini-program-taro/src/pages/staff/workbench/index.tsx


原 Mini 回归适配：字段保护/会话隔离断言不变；只更新老师称呼、学园介绍、明确新增路由清单和轮播/新服务入口位置，食谱功能保留于服务方向，不再要求首页显示。静态源码断言补充同产物开发者工具真实点击证据，不能仅靠源码字符串宣称可用。
- MODIFY apps/mini-program-taro/test/parent-binding-page.test.mjs
- MODIFY apps/mini-program-taro/test/pickup-pages.test.mjs
- MODIFY apps/mini-program-taro/test/staff-monthly-page.test.mjs
- MODIFY apps/mini-program-taro/test/visitor-activities.test.mjs
- MODIFY apps/mini-program-taro/test/visitor-day-flow.test.mjs
- MODIFY apps/mini-program-taro/test/visitor-home-images.test.mjs
- MODIFY apps/mini-program-taro/test/visitor-meals.test.mjs
- MODIFY apps/mini-program-taro/test/visitor-public-info.test.mjs
- MODIFY apps/mini-program-taro/test/navigation.test.mjs
- MODIFY apps/mini-program-taro/src/pages/visitor/institution/index.config.ts


任务领取交互复现：真实双击时，BUSY 分支清空任务列表导致页面高度骤减，浏览器滚动锚定使第二次点击落到 LOGO，跳至首页；claim-diagnosis.json 记录了首页导航资源、无接口错误和已消失的工作台状态。按 PRODUCT_ISSUE 修正为同一身份请求期间保留任务行和控件位置、禁用操作，成功后刷新；错误/身份失效仍清除不可见数据。保留原双击只发一次领取及完整状态链 E2E 断言，不改变业务状态机。
- MODIFY apps/user-web/src/app/web/staff/workbench/staff-workbench-panel.tsx


Mini 构建修正：Taro 4.3.0 默认仅转译应用目录，新增共享三份纯 TypeScript 资料/角色校验文件因此解析失败。核对本机锁定 MiniWebpackModule 后，在 mini.compile.include 中仅补充 website-role.ts、website-community.ts、web-contact.ts 的三个精确绝对文件路径（按官方 monorepo include 方式，不使用校验器拒绝的 RegExp）；不增加包、升级编译器或扩大到整个仓库。继续同产物类型/测试/构建及开发者工具验证。
- MODIFY apps/mini-program-taro/config/index.ts


### 三角色报告 WEB-01～WEB-06 纳入本批

首轮报告 SHA-256 E4F9B2BD01F520DA8924ADE58554552D86D6C9DE586A06C343F6D097CDCB798E；报告使用 a005c055.../A1.644 历史候选，当前已部署回执为 A1.651/533e3adf...，证据分开。WEB-01/02 按本批角色、会话和请假/成长读取修复复测；WEB-04 使用专用本地合成三角色/班级/孩子/待审记录，不注入真实资料，不据此宣称线上真实家庭闭环。WEB-05 区分反馈读取缺项与最高权限账号独占模型配置的预期拒绝。

WEB-03/06 模块交付核对：教师团队本批改为新增持久化接口；老师账号页在线上复用已交付的真实账号创建、停用和恢复接口，仅列老师角色。其余早期纯本地原型，生产页面显示清楚的“功能尚未开通”，不能加载虚构角色选择或访问访客电脑回环地址；开发样例分支保留既有回归。本次只关闭误连本机和正式/原型混淆，不把尚缺持久化后端的原型模块记作开发完成，也不自动扩大到新的业务表或权限。后续实施范围仍在这份计划的未完事项中逐项记录，不启动第二个活动任务。验收需全新生产构建浏览器逐页证明无本机请求，并回执剩余功能，不以演示通过冒充正式闭环。

准确补充写集：
- CREATE apps/admin-web/src/app/production-module-status.ts
- CREATE apps/admin-web/test/production-module-status.test.mjs


### 负责人追加：五校区隔离、人员名单及账号联动（2026-12-01）
负责人明确将新增需求与前面未完任务一同完成后再推送部署，故本批不提前远端写入。保持唯一活动 A1.652，不建立第二个活动任务；UI 新样板继续排在本批发布之后。
1. 校区元数据统一为“四小校区、滨海校区、八小校区、五小校区、后港校区”。创建任何角色账号明确选择校区；老师还需分配负责班级，家长选择同校区学生。最高管理员可以切换其获授权校区，其他账号只可访问已分配范围。服务器在每个请求按可信成员关系验证校区选择，选中值本身不授予权限；列表、读写、审批、收件、文件、学习、统计等都使用单一已授权校区，退出或切换账号清除旧选择，切换校区清除页面缓存和待处理界面。保留跨校区拒绝，不信任前端 tenant_id/campus_id 作为授权。
2. 老师班级学生名单和管理员校区人员名册共用后端。学生包括姓名、年龄、性别、学校、年级、家庭联系人（关系自定义、姓名、电话）、住宿/午托/午晚托、紧急联系人等；绑定家长姓名/电话从已批准账号关系及资料回读，不能由老师冒填。家长只读已批准绑定孩子的基本资料及自己的联系方式，不读取其他家庭账号信息。老师仅能增加或编辑自己负责班级；班级变更沿用既有转班审批，不能通过普通编辑绕过；移出名单/恢复保留成长、费用等历史，请假/正常从已批准请假记录按日期计算，不另设矛盾手工状态。
   管理员维护老师姓名、学历、联系方式、紧急联系人、正常/休假等岗位状态；岗位状态与账号停用操作明确区分。公开教师介绍保持独立的发布确认，私人联系方式不能进入公开接口或发布图片。需要时从老师档案生成公开介绍草稿，发布仍由管理员确认。
3. 新增班级、学生档案、老师档案、家长联系方式及操作审计五张表；原账号、学生、班级归属、监护关系通过同一事务联动。新增家长账号的绑定由管理员明确确认监护关系后生效，留审核记录，不自动开启 AI 或代替监护人作敏感决定。电话/私人联系人字段服务端加密保存，专用密钥在服务器私有目录生成，不显示或进入 Git/日志；本地仅使用随机临时测试密钥和明显虚构的资料，不收集实际儿童资料。新迁移不得修改已批准的 202612010001_website_community SQL 和哈希。新增 SQL、五校区初始化、仅最高管理员的校区范围扩展、私有密钥及必要的新表权限在本地验证后形成一次具体执行确认，并撤销一次性迁移身份。
   网页窄屏和小程序同步老师名单、管理员人员管理、创建家长绑定及校区选择。采用最小必要字段，不增加身份证、家庭住址、头像采集、批量导出或外部服务。覆盖重复姓名的两个校区、老师跨班、家长跨孩子、切换账号/校区、版本冲突、归档/恢复、联系方式投影和加密记录。

准确补充写集：
- CREATE packages/contracts/src/campus-directory.ts
- CREATE packages/contracts/test/campus-directory.test.ts
- CREATE packages/contracts/src/website-campus.ts
- CREATE packages/contracts/test/website-campus.test.ts
- CREATE packages/brand-assets/website-campus-proxy.ts
- CREATE apps/api/src/nest/campus-scope.ts
- CREATE apps/api/src/nest/campus-directory.module.ts
- CREATE apps/api/src/modules/directory/private-directory.ts
- CREATE apps/api/src/modules/directory/prisma-campus-directory.ts
- CREATE apps/api/prisma/migrations/202612010002_campus_directory/migration.sql
- CREATE apps/api/test/campus-scope.test.ts
- CREATE apps/api/test/campus-directory.test.ts
- CREATE apps/api/test/campus-directory.integration.test.ts
- CREATE apps/user-web/src/app/web/campus-selector.tsx
- CREATE apps/user-web/src/app/web/directory-panel.tsx
- CREATE apps/user-web/src/app/web/staff/students/page.page.tsx
- CREATE apps/user-web/src/app/web/staff/students/students-panel.tsx
- CREATE apps/admin-web/src/app/admin/campus-people/page.page.tsx
- CREATE apps/admin-web/src/app/admin/campus-people/people-panel.tsx
- CREATE apps/user-web/src/app/web/parent/home/child-profiles-panel.tsx
- CREATE apps/mini-program-taro/src/campus/current-campus.ts
- CREATE apps/mini-program-taro/src/components/campus-selector.tsx
- CREATE apps/mini-program-taro/src/directory/panel.tsx
- CREATE apps/mini-program-taro/src/pages/staff/students/index.tsx
- CREATE apps/mini-program-taro/src/pages/staff/students/index.config.ts
- CREATE apps/mini-program-taro/src/pages/admin/campus-people/index.tsx
- CREATE apps/mini-program-taro/src/pages/admin/campus-people/index.config.ts
- CREATE tests/e2e/campus-directory.spec.mjs
- MODIFY apps/api/src/nest/identity.controller.ts
- MODIFY apps/api/src/nest/invite-auth.service.ts
- MODIFY apps/api/src/nest/prisma-invite-account.store.ts
- MODIFY apps/user-web/src/app/web/visitor/visitor-editorial.tsx
- MODIFY apps/mini-program-taro/src/auth/runtime-session.ts
- MODIFY apps/mini-program-taro/src/public/institution-profile.ts

- CREATE apps/user-web/test/campus-directory-proxy.test.mjs

- MODIFY apps/mini-program-taro/test/staff-workbench-pages.test.mjs

A1.652 校区名单联动补充：机构管理员可在老师名单调整同校区负责班级，供既有老师账号补分派。变更仅修改当前校区的 MembershipClass 关联，不更改账号角色或其他校区；老师重新读取后即按新分派范围访问。目录审计记录变更前后班级名称，不记录电话等私密字段。新迁移的目录审计表增加受限 JSON 对象 details；新迁移尚未请求远端执行。执行批准时明确包含既有 membership_classes 的最小 INSERT/DELETE 权限，不能把它算作旧三表迁移的授权。

- MODIFY apps/api/src/nest/identity.module.ts

- MODIFY apps/mini-program-taro/test/child-monthly-pages.test.mjs

- CREATE scripts/bootstrap-tongxin-campuses.sql

- CREATE scripts/grant-tongxin-community-directory.sql


### A1.652 第二轮 WEB-05 / WEB-07 范围修正

独立合成预览复现：五校区机构管理员没有老师班级分派，旧月报/成长/日报/派发服务按班级过滤而漏掉其校区审核数据；健康/通知还把多校区成员整体拒绝。按负责人已要求的管理员选择校区、全角色业务联动，在现有 API 内统一从数据库有效成员角色和当前授权校区确定班级范围：明确 INSTITUTION_ADMIN 可审核所选校区全部班级，STAFF/旧未标角色仍限定实际班级分派，能力检查、自审禁止、租户/校区边界和状态冲突不放宽。不补造管理员教师班级分派，不改持久账号/权限或迁移 SQL。任务可派发人改为实时读取当前校区有效老师账号和班级，不仅依赖启动时静态配置。先新增能复现这六类缺陷及跨校区/外班拒绝的数据库/API 测试，再修复、重跑 API 和相关网站回归，重建并封存 API 后提供同版预览；旧源码封存不再当作当前候选。

- CREATE apps/api/src/modules/access/campus-class-access.ts
- CREATE apps/api/test/campus-business-scope.integration.test.ts
- MODIFY apps/api/src/modules/monthly-feedback/prisma-monthly-feedback.service.ts
- MODIFY apps/api/src/modules/monthly-feedback/prisma-child-monthly.service.ts
- MODIFY apps/api/src/modules/health-incidents/prisma-health-incident-review.service.ts
- MODIFY apps/api/src/modules/notices/prisma-notice.service.ts
- MODIFY apps/api/src/modules/staff-daily/prisma-staff-daily.service.ts
- MODIFY apps/api/src/modules/care-records/prisma-care-record.service.ts
- MODIFY apps/api/src/modules/tasks/prisma-staff-task-workbench.service.ts


WEB-08 补充同批回修：接送凭证生成缺少授权 ID/版本，需在既有真实 Prisma 生成接口返回当前授权 ID 与版本，使既有共享网页契约可校对；凭证仍只在内存响应、不进入日志/磁盘，保持过期、换发失效、一次性消费、负责班级核验。先扩充既有真实数据库测试断言精确 ID/版本，再跑家长生成到老师核验、确认离校、重复拒绝与家长读回；不改数据库、权限或收件范围。
- MODIFY apps/api/src/modules/pickup/prisma-parent-pickup.service.ts
- MODIFY apps/api/test/prisma-parent-pickup.integration.test.ts


- MODIFY apps/api/test/prisma-staff-task-production-wiring.test.ts — 既有单元夹具补齐数据库现在实际选择的 membership.role=null，保留所有查询范围、顺序和动作断言。


老师账号页面复核：原页面在开发模式仍显示早期成员原型，生产模式换成真实账号面板但 H1 仍为泛化“账号管理”。本批统一两种运行模式为现有真实账号管理（STAFF 固定筛选），标题为“老师账号”，保留真实后端权限和停用/恢复行为，旧原型模块不删除。由现有账号浏览器用例和生产预览验证。
- MODIFY apps/admin-web/src/app/admin/staff/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/accounts/managed-accounts-panel.tsx


第三轮复测入口已封存：artifacts/rc-a1652/run/qa-handoff-round3.md，产品输入 5d905727d5ed2626dd319303b16bbe811dcc7f4b90b9697c4072334a4641556c，回环 http://127.0.0.1:61760。WEB-05/07/08 已完成对应数据库及真实 UI 回修验证，独立第三轮待回执；全量管理回归仍核对夹具，完整矩阵尚未闭合。13 项未接模块保持 NOT_ENABLED。数据库/权限确认待答，外部发布未执行。


### A1.652 补齐到校登记入口及收尾文案

A1.652 当前本地收尾回执：第四轮独立 b5ecce350 的到校到离校闭环、36个管理入口/10队列/8访客页复验通过。网页65项中64项首轮通过、凭证输入完整用例定向复验通过；管理站13项中12项首轮通过，完整主用例在修正合成UUID、角色和真实dev模式后的复验通过。开发模式只接受同一访问中有后续完整200读回的精确GET effect重放取消，每访问最多一次、总数最多4；生产模式、写入、任意中止仍拒绝。后端417项主回归、接送2项、统一契约57项、代理68项、Mini252项及同一33页产物的原生10项通过。原失败日志保留，不把旧夹具问题当作产品已通过。

Linux两站独立构建及部署包接收方验证通过。API运行包含完整44条迁移目录，接收器在6项本地检查中验证了篡改拒绝、迁移未完成拒绝、元数据切换失败保留原服务、启动失败回退代码并保留新目录；远端接收器及迁移未执行。当前校区新增五表、最高管理员五校区范围和私有加密配置仍等待 C981B7FB9870C0CED9CE5FE44596700DE7386441BFD63EC1CAA06AED2DE844B3 的已发起批准。临时 Mini Junction 的删除预演被工具自动审批以 blocked by policy 拒绝，未执行、未改用其他删除方式，链接保留且排除提交/部署包。13个未接通管理模块仍为 NOT_ENABLED，不用去除本机误连替代业务完成。推送、部署、小程序上传审核均为 NOT_RUN，尚未声明发布就绪。


旧管理站单应用浏览器套件的审核员只有 binding:review，按当前规则属于老师，因此不会进入管理站。只给该合成机构管理员夹具补上角色能力；家长登录改验正确回到家长路径且零管理队列请求，保留全部审批及隔离断言。实际双应用家长页面由同版真实API三角色套件与第四轮独立验收验证，不以单应用目的地桩证明业务可用。
- MODIFY apps/admin-web/test/next-admin-shell-browser.mjs


网页65项回归64项通过，接送旧CDP用例在输入凭证后未启用核对按钮。定向补充不含凭证内容的焦点/输入长度诊断，并用真实鼠标点击聚焦、前置标签页后再键入，保留凭证长度、服务端单次消费和所有拒绝断言。正式接送产品源码未改；验证用例不再只依赖 JS focus。
- MODIFY tests/e2e/user-web-next-staff-pickup.spec.mjs


原生实点定位到通用客户端禁止所有查询字符串；只补充 GET /staff/attendance-records?service_date=有效日期，其他查询、重复键、跨角色和写操作继续拒绝。全量契约测试另外揭示两项原有测试入口问题：编译后 OpenAPI 读取路径错误、已存在的公开咨询/管理员收件路径未列入精确清单。按实际接口补全测试清单及到校日期查询文档，保留精确断言。
- MODIFY apps/mini-program-taro/src/auth/invite-session.ts
- MODIFY apps/mini-program-taro/test/invite-session.test.mjs
- MODIFY packages/contracts/openapi/v1.json
- MODIFY packages/contracts/test/schema.test.ts
- MODIFY packages/contracts/test/care-record.test.ts


Mini 首次构建证明新增统一考勤契约位于应用外，须在既有 Taro compile.include 精确追加 attendance.ts，沿用已有 TypeScript loader，不加依赖。发布 API 地址继续为既有 https://api.enhe-tongxin.com。
- MODIFY apps/mini-program-taro/config/index.ts


到校读回使用现有统一考勤契约增加列表校验，两端共用，避免无效响应误显示可登记状态。验证辅助脚本只接受空值或 final 候选后缀，原封存预览路径保持不变。
- MODIFY packages/contracts/src/attendance.ts
- MODIFY tests/e2e/helpers/release-browser-paths.mjs
- MODIFY tests/e2e/helpers/release-browser-paths.test.mjs
- CREATE packages/contracts/test/attendance-projection.test.ts


第三轮接送核验前置暴露网站/小程序老师名单没有到校登记入口。按负责人“涉及角色联动的必要新增需求直接开发”的授权，复用既有 attendance:write，老师只可为当前校区负责班级的在读学生确认今天到校。名单显示当天到校/离校状态，操作需要再次确认；只有 NOT_ARRIVED 可变 ARRIVED，不覆盖既有离校、未决考勤或历史，错误/冲突后刷新状态。到校接口增加单一 service_date 日期过滤（严格日期/键校验），避免为名单读取全量历史；沿用租户/校区/班级、版本及审计。网站 BFF 和原生传输分别接入，同步 33 页 Mini 的现有名单页面，不新增路由、岗位能力、表/迁移或服务。

同时移除首页内容编辑器不论记录状态都显示的“仅使用合成示例资料”测试徽标，保留真正的未保存草稿/示例内容状态。先做接口日期和网页代理拒绝测试、真实数据库名单到校验证，再实施；复跑相关后端/两站/小程序及发布矩阵。原独立 QA v2/v3 继续使用封存 a47fa756ab9cc7c1e10099a44be1db899b60b191 和旧构建，不覆盖运行目录；新验证输出使用 .dist-rc-a1652-api-final、.next-rc-a1652-*-final 与 run/mini-project-a1652-final-v2（保留先前产物与失败回执，新增客户端日期查询后重新构建同版验证），最终封存单独记录，不把旧预览冒充新产物。

- MODIFY apps/api/src/nest/attendance.controller.ts
- MODIFY apps/api/src/modules/attendance/prisma-attendance.service.ts
- CREATE apps/api/test/attendance-day-filter.test.ts
- MODIFY apps/api/test/prisma-attendance.integration.test.ts
- MODIFY apps/user-web/src/app/api-local/[...path]/handler.ts
- CREATE apps/user-web/test/invite-attendance-proxy.test.mjs
- MODIFY apps/user-web/src/app/web/directory-panel.tsx
- MODIFY apps/mini-program-taro/src/directory/panel.tsx
- MODIFY tests/e2e/campus-directory.spec.mjs
- MODIFY apps/admin-web/src/app/admin/home-content/home-content-panel.tsx

HISTORICAL_BATCH=A1.651;STATUS=DEPLOYED_AND_VERIFIED;BASE=c5c37f8382719f068ea6dad0818c480f12e660ec

## A1.651 网站导航、咨询与老师称谓（2026-11-30）

A1.650 的七项咨询方向已上线，数据库扩充及临时角色清理完成，接口运行目录的迁移文件遗漏已修复，最终接口与公网验证通过，收据为本副本 artifacts/rc-a1650/run/release/deployment.json。本批执行负责人追加的九项界面调整及全网站“员工”改称“老师”，保持既有主题和 OPPO Sans 4.0。

用户登录页使用完整五项公开导航，移除指定说明和返回按钮；全站移除指定机构资料说明及公开页“了解更多”按钮，选中导航使用浅绿。页脚右侧设置“帮助与服务”“合规条款”，字体署名放入合规页面。新建独立咨询页 /web/visitor/contact，保留七项方向和真实收件流程，依据机构介绍.xlsx 的 C3、C4、C5 整理五个 FAQ。首页原咨询位置改为 ENHE 风格的家长评价卡片；负责人已明确选择先显示“家长评价整理中”。机构介绍移除指定固定文案说明。一日流程更名为“同芯学园的一日陪伴”，标题单行，指定模拟说明统一为“每一步都有老师的呵护陪伴”，显示各校区时间差异说明，移除家长常问与末尾卡片。旧咨询锚点继续导向新页面。

本批仅修改网站可见文案和页面，共用品牌网页组件。角色标识、数据隔离、后台业务字段及登录协议沿用。全站称谓修改仅在所列网站源文件及对应测试内完成。新咨询页的五项 FAQ、空评价状态和整体页面按既有样片确认要求先展示，再执行既有网站发布授权。临时编译、配置、截图、浏览器、源码快照和两站 Linux 包仅归此副本 artifacts/rc-a1651/run 与 apps/{user-web,admin-web}/.next-rc-a1651-*，next-env.d.ts 核对后恢复。依赖链接和工具沿用。按相关类型、Lint、构建、完整网站 E2E、五档屏宽及十五项矩阵记录执行结果，未变的 API 和 Mini 证据经输入核对后复用。本批继续沿用已配置 GitHub 分支和腾讯云目标。

准确产品及测试写集如下，路径按 CREATE/MODIFY 列明。
- CREATE apps/user-web/src/app/web/visitor/contact/page.page.tsx
- CREATE apps/user-web/src/app/web/visitor/terms/page.page.tsx
- CREATE apps/user-web/src/app/web/visitor/information-pages.tsx
- MODIFY PLANS.md
- MODIFY apps/admin-web/src/app/admin-routes.ts
- MODIFY apps/admin-web/src/app/admin-shell.css
- MODIFY apps/admin-web/src/app/admin-shell.tsx
- MODIFY apps/admin-web/src/app/admin/accounts/managed-accounts-panel.tsx
- MODIFY apps/admin-web/src/app/admin/guides/guides-panel.tsx
- MODIFY apps/admin-web/src/app/admin/health-incident-review/health-incident-review-panel.tsx
- MODIFY apps/admin-web/src/app/admin/leave-review/leave-review-panel.tsx
- MODIFY apps/admin-web/src/app/admin/login/login-panel.module.css
- MODIFY apps/admin-web/src/app/admin/login/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/monthly-feedback-review/monthly-feedback-review-client.ts
- MODIFY apps/admin-web/src/app/admin/monthly-feedback-review/monthly-feedback-review-panel.tsx
- MODIFY apps/admin-web/src/app/admin/monthly-feedback-review/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/notice-review/notice-invite-client.ts
- MODIFY apps/admin-web/src/app/admin/pickup-review/pickup-review-panel.tsx
- MODIFY apps/admin-web/src/app/admin/platform-operations/platform-operations-panel.tsx
- MODIFY apps/admin-web/src/app/admin/staff-credentials/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/staff-credentials/staff-credentials-panel.tsx
- MODIFY apps/admin-web/src/app/admin/staff-daily-review/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/staff-daily-review/staff-daily-review-client.ts
- MODIFY apps/admin-web/src/app/admin/staff-daily-review/staff-daily-review-panel.tsx
- MODIFY apps/admin-web/src/app/admin/staff-library-panel.tsx
- MODIFY apps/admin-web/src/app/admin/staff-operations/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/staff-operations/staff-operations-panel.tsx
- MODIFY apps/admin-web/src/app/admin/staff-tasks/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/staff-tasks/staff-tasks-client.ts
- MODIFY apps/admin-web/src/app/admin/staff-tasks/staff-tasks-panel.tsx
- MODIFY apps/admin-web/src/app/admin/staff/page.page.tsx
- MODIFY apps/admin-web/src/app/admin/staff/staff-members-panel.tsx
- MODIFY apps/admin-web/src/app/admin/student-transfers/student-transfers-panel.tsx
- MODIFY apps/admin-web/src/local-review/care-record-client.ts
- MODIFY apps/admin-web/src/local-review/health-incident-shared.ts
- MODIFY apps/admin-web/src/local-review/membership-management.ts
- MODIFY apps/admin-web/src/local-review/monthly-feedback.ts
- MODIFY apps/admin-web/src/local-review/pickup-review.ts
- MODIFY apps/admin-web/src/local-review/resource-library.ts
- MODIFY apps/admin-web/src/local-review/staff-credentials-review.ts
- MODIFY apps/admin-web/src/local-review/staff-daily.ts
- MODIFY apps/admin-web/src/local-review/task-assignment.ts
- MODIFY apps/admin-web/src/local-synthetic/staff-credentials.ts
- MODIFY apps/admin-web/src/local-synthetic/staff-operations.ts
- MODIFY apps/admin-web/src/main.ts
- MODIFY apps/admin-web/src/pages/platform-operations.ts
- MODIFY apps/admin-web/src/pages/staff-credentials.ts
- MODIFY apps/admin-web/src/pages/staff-operations.ts
- MODIFY apps/admin-web/test/admin-auth-route.test.mjs
- MODIFY apps/admin-web/test/identity-account-proxy.test.mjs
- MODIFY apps/admin-web/test/next-admin-platform-operations-browser.mjs
- MODIFY apps/admin-web/test/next-admin-shell-browser.mjs
- MODIFY apps/admin-web/test/notice-shared.test.mjs
- MODIFY apps/admin-web/test/staff-performance.test.mjs
- MODIFY apps/user-web/public/sitemap.xml
- MODIFY apps/user-web/src/app/web/login/login-panel.module.css
- MODIFY apps/user-web/src/app/web/login/page.page.tsx
- MODIFY apps/user-web/src/app/web/parent/binding/page.page.tsx
- MODIFY apps/user-web/src/app/web/parent/binding/parent-binding-panel.tsx
- MODIFY apps/user-web/src/app/web/parent/leave/leave-panel.tsx
- MODIFY apps/user-web/src/app/web/parent/pickup/page.page.tsx
- MODIFY apps/user-web/src/app/web/site-inbox.tsx
- MODIFY apps/user-web/src/app/web/staff/binding/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/binding/staff-binding-panel.tsx
- MODIFY apps/user-web/src/app/web/staff/care-review/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/care-review/staff-care-review-panel.tsx
- MODIFY apps/user-web/src/app/web/staff/care/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/care/staff-care-panel.tsx
- MODIFY apps/user-web/src/app/web/staff/child-monthly/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/daily/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/daily/staff-daily-panel.tsx
- MODIFY apps/user-web/src/app/web/staff/guides/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/leave/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/library-panel.tsx
- MODIFY apps/user-web/src/app/web/staff/monthly/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/monthly/staff-monthly-panel.tsx
- MODIFY apps/user-web/src/app/web/staff/pickup/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/staff-navigation.tsx
- MODIFY apps/user-web/src/app/web/staff/workbench/page.page.tsx
- MODIFY apps/user-web/src/app/web/staff/workbench/staff-workbench-panel.tsx
- MODIFY apps/user-web/src/app/web/visitor/day-flow/page.page.tsx
- MODIFY apps/user-web/src/app/web/visitor/route-view.tsx
- MODIFY apps/user-web/src/app/web/visitor/site-header.tsx
- MODIFY apps/user-web/src/app/web/visitor/visitor-editorial.tsx
- MODIFY apps/user-web/src/app/web/visitor/welcome-film.tsx
- MODIFY apps/user-web/src/local-synthetic/invite-session.ts
- MODIFY apps/user-web/src/local-synthetic/invite-staff-care-client.ts
- MODIFY apps/user-web/src/local-synthetic/invite-staff-daily-client.ts
- MODIFY apps/user-web/src/local-synthetic/invite-staff-monthly-client.ts
- MODIFY apps/user-web/src/local-synthetic/invite-staff-task-client.ts
- MODIFY apps/user-web/src/local-synthetic/monthly-feedback.ts
- MODIFY apps/user-web/src/local-synthetic/parent-pickup.ts
- MODIFY apps/user-web/src/local-synthetic/resource-library.ts
- MODIFY apps/user-web/src/local-synthetic/staff-binding-client.ts
- MODIFY apps/user-web/src/local-synthetic/staff-daily.ts
- MODIFY apps/user-web/src/local-synthetic/supply-request.ts
- MODIFY apps/user-web/src/main.ts
- MODIFY apps/user-web/src/pages/care-record-workflow.ts
- MODIFY apps/user-web/src/pages/parent-consent.ts
- MODIFY apps/user-web/src/pages/parent-learning.ts
- MODIFY apps/user-web/src/pages/partner-link.tsx
- MODIFY apps/user-web/src/pages/resources.tsx
- MODIFY apps/user-web/src/pages/staff-guides.tsx
- MODIFY apps/user-web/src/pages/staff-leave-review.tsx
- MODIFY apps/user-web/src/pages/staff-workbench.tsx
- MODIFY apps/user-web/src/styles/user-web.css
- MODIFY apps/user-web/test/monthly-feedback-browser.mjs
- MODIFY apps/user-web/test/next-user-web-account-browser.mjs
- MODIFY apps/user-web/test/seo-metadata.test.mjs
- MODIFY apps/user-web/test/supply-request-browser.mjs
- MODIFY apps/user-web/test/visitor-privacy-notice.test.mjs
- MODIFY docs/exec-plans/active/project-completion.md
- MODIFY packages/brand-assets/web-interface.css
- MODIFY packages/brand-assets/website-navigation.tsx
- MODIFY tests/e2e/admin-learning-institution-setting.spec.mjs
- MODIFY tests/e2e/taro-staff-monthly-invite.spec.mjs
- MODIFY tests/e2e/user-web-next-admin-staff-tasks.spec.mjs
- MODIFY tests/e2e/user-web-next-care-review-parent-confirmation.spec.mjs
- MODIFY tests/e2e/user-web-next-invited-tasks-current.spec.mjs
- MODIFY tests/e2e/user-web-next-parent-fees-monthly.spec.mjs
- MODIFY tests/e2e/user-web-next-parent-staff-leave.spec.mjs
- MODIFY tests/e2e/user-web-next-public-institution.spec.mjs
- MODIFY tests/e2e/user-web-next-staff-care-invite.spec.mjs
- MODIFY tests/e2e/user-web-next-staff-care.spec.mjs
- MODIFY tests/e2e/user-web-next-staff-daily-invite.spec.mjs
- MODIFY tests/e2e/user-web-next-staff-daily.spec.mjs
- MODIFY tests/e2e/user-web-next-staff-library.spec.mjs
- MODIFY tests/e2e/user-web-next-staff-monthly-invite.spec.mjs
- MODIFY tests/e2e/user-web-next-staff-pickup.spec.mjs
- MODIFY tests/e2e/user-web-next-staff-workbench.spec.mjs
- MODIFY tests/e2e/user-web-next-startup.spec.mjs
- MODIFY tests/e2e/user-web-next-visitor-public.spec.mjs
- MODIFY tests/e2e/user-web-next-visitor.spec.mjs
- MODIFY tests/e2e/website-contact-inbox.spec.mjs

- MODIFY apps/user-web/src/local-synthetic/invite-session.test.ts
- MODIFY apps/user-web/src/local-synthetic/leave-client.test.ts
- MODIFY apps/user-web/src/local-synthetic/staff-daily.test.ts
- MODIFY apps/user-web/src/local-synthetic/supply-request.test.ts
- MODIFY apps/user-web/src/pages/parent-consent.test.ts
- MODIFY apps/user-web/src/pages/staff-content.test.tsx
- MODIFY apps/user-web/src/pages/staff.test.tsx

追加登录欢迎语，基于可信身份中当前有效权限自动选择老师、家长或管理员称谓，显示“姓名角色，你好！”。多服务身份按管理员、老师、家长优先，已有称谓不重复追加；身份数据和服务授权校验沿用原规则。
- MODIFY apps/user-web/src/app/web/login/login-panel.tsx

补充本地编译输出 apps/user-web/.dist-rc-a1651-legacy，运行同一候选的受邀会话与称谓单元测试。

负责人已审阅本批实际运行样片，并确认“样式通过，验证通过后上线”。确认记录为 artifacts/rc-a1651/run/owner-visual-approval.json。完整网站验证、未变 API/Mini 输入证明、两站 Linux 构建身份及推送部署结果统一记录在 artifacts/rc-a1651/run/release/。本批不修改数据库、不更新 API、不上传小程序。

HISTORICAL_BATCH=A1.650;STATUS=CONTACT_TOPICS_EXPANSION;BASE=a005c0557d3142d06b3ecad0f3a726658ea1e9a7

## A1.650 咨询方向补充（2026-11-30）

负责人要求在“想了解的方向（选填）”中增加“费用咨询、管理形式、教育形式、其他”，保留原有三个选项。网页表单、管理员收件和 Nest 接口复用 packages/contracts/src/web-contact.ts 的统一选项表。新增短键 fees、manage、educate、other，兼容原先 varchar(7)。数据库当前校验只接受 care、team、routine，须新建追加迁移扩展该校验，保留已有消息、表、权限和校区范围。

准确写集为 MODIFY packages/contracts/src/web-contact.ts、apps/api/test/web-contact-inbox.test.ts、tests/e2e/website-contact-inbox.spec.mjs、PLANS.md、docs/exec-plans/active/project-completion.md；CREATE apps/api/prisma/migrations/202611300002_web_contact_topics/migration.sql。仅沿用当前 C 盘隔离候选，临时脚本、编译、构建、合成数据库和收据归本副本 artifacts/rc-a1650/run、apps/api/.dist-rc-a1650-api 及 apps/{user-web,admin-web}/.next-rc-a1650-*。next-env.d.ts 核对原哈希后恢复。依赖和旧产物沿用，原 D 盘工作区保留。

先用已有 API 测试复现新增方向被拒绝，再扩展统一选项和校验；本机临时 PostgreSQL 验证旧消息保留、新增四方向逐个成功提交并在授权管理员收件中显示、非法值被拒绝及角色/校区隔离。复核十五项发布矩阵，变化的共享包覆盖 API 和两站，Mini 相同产物依据输入影响复用之前通过的证据。两站构建及浏览器验证通过后执行既有原分支推送和网站部署。负责人本轮已明确批准这次迁移及配套接口更新、验证后上线。SQL SHA-256 为 899DC5EC464DA5850B83BCDAA75815A40BAB94879A3A7D762DBCDC2B6A530288；执行后移除一次性身份，现有接口仅更新对应编译清单并重启。迁移、回退及发布实际结果记录在本批回执。

HISTORICAL_BATCH=A1.649;STATUS=WEBSITE_RESTORATION_AND_SEPARATE_WELCOME;BASE=4a4167bbf27b45939664fe89c15fbd7f4ee01ced

## A1.649 独立开场和原版网站（2026-11-30）

负责人要求开场和首页分成两个页面，播放控件只显示图标，两个等大入口并排，恢复 A1.648 之前的网站界面。正式参照为已上线的 A1.646 提交 e453ac6249171682164c836c6909c640a9a4a1fe。根路径展示视频，新的 /home 承载原版首页，避免旧 308 被浏览器缓存造成导航循环。咨询直接进入 /home#contact-intent。保留现有表单、管理员收件、权限隔离及原有账号功能。本批仅涉及两个网站。修订样片按负责人的既有要求先交付预览，记录网站实际验收和发布状态。
- 新建 apps/user-web/src/app/home/page.page.tsx、apps/user-web/src/app/web/visitor/welcome-film.module.css、apps/user-web/public/assets/welcome-logo.png。
- 修改 apps/user-web/src/app/page.page.tsx、layout.page.tsx、visitor/page.page.tsx、web/visitor/home/page.page.tsx、web/visitor/welcome-film.tsx、web/visitor/route-view.tsx、web/visitor/site-header.tsx、web/login/page.page.tsx、web/workspace/page.page.tsx、web/login/login-panel.module.css、web/account/account-panel.module.css、web/parent/binding/parent-binding-panel.module.css、web/parent/home/parent-home.module.css、web/parent/leave/leave-panel.module.css、web/staff/workbench/staff-workbench.module.css，以及 apps/user-web/public/assets/tongxin-logo.png、apps/user-web/public/sitemap.xml、apps/user-web/src/styles/user-web.css（仅保留关闭 JavaScript 时的表单提示）。修改 apps/user-web/src/app/web/visitor/visitor-editorial.tsx，以原版组件展示五个校区、服务及家长常问。移除上版专用 apps/user-web/src/styles/approved-site.css，并从 scripts/stage-website-media.mjs 移除已停用的封面图打包项。
- 修改 apps/admin-web/src/app/admin-shell.tsx、admin-shell.css、admin/login/page.page.tsx、admin/login/login-panel.module.css。删除上批新增且恢复后无引用的 apps/admin-web/public/assets/tongxin-logo.png。恢复原排版，同时保留管理员入口及键盘焦点。
- 测试和记录为 apps/user-web/test/seo-metadata.test.mjs、apps/user-web/test/next-user-web-account-browser.mjs、tests/e2e/user-web-next-startup.spec.mjs、tests/e2e/user-web-next-visitor-public.spec.mjs、tests/e2e/user-web-next-public-institution.spec.mjs、tests/e2e/website-contact-inbox.spec.mjs、PLANS.md、docs/exec-plans/active/project-completion.md。核对真实跳转、旧入口、手机与桌面按钮几何、仅图标与读屏名称、浏览器返回、外观参照及咨询收件。测试仅在隔离候选及本机合成库执行。
- 该副本的 artifacts/rc-a1649/run 内放本地构建配置、预览图与验证回执。两个 Next 构建目录使用 .next-rc-a1649-user-web 和 .next-rc-a1649-admin-web，本地测试用 apps/api/.dist-rc-a1649-api、.next-rc-a1649-admin-web-contact-dev 和本次新建的回环临时数据库。临时 next-env.d.ts 核对后恢复。网站发布仍以已授权目标、同一候选的十五项矩阵与素材身份为准。

HISTORICAL_BATCH=A1.648;STATUS=OWNER_PREVIEW_ACCEPTED_WEB_IMPLEMENTATION;BASE=e453ac6249171682164c836c6909c640a9a4a1fe

## A1.648 已确认样片转正式网站（2026-11-30）

负责人确认 A1.647 第二稿。田野视频已由负责人确认可用于同芯学园官网。按既有授权完成网站推送与腾讯云上线。家长评价待收到可公开的原文后添加。沿用正式 API、表单授权、原身份和角色隔离。本批只交付网站。
产品写集为 .gitignore，scripts/stage-website-media.mjs，apps/user-web/public/assets/tongxin-logo.png，apps/user-web/src/app/page.page.tsx、layout.page.tsx、web/visitor/route-view.tsx、web/visitor/site-header.tsx、web/visitor/contact-intent.tsx、web/visitor/welcome-film.tsx、web/visitor/visitor-editorial.tsx、web/login/page.page.tsx、web/login/login-panel.module.css、web/account/account-panel.module.css、web/parent/binding/parent-binding-panel.module.css、web/parent/home/parent-home.module.css、web/parent/leave/leave-panel.module.css、web/staff/workbench/staff-workbench.module.css，apps/user-web/src/styles/approved-site.css，apps/admin-web/src/app/admin-shell.tsx、admin-shell.css、admin/login/page.page.tsx、admin/login/login-panel.module.css，apps/admin-web/public/assets/tongxin-logo.png。仅部署侧用 apps/user-web/public/assets/{field.mp4,field-poster.jpg,cover-team.webp}，从样片复核大小和 SHA 后随官网构建包交付；公开 GitHub 仓库仅提交素材准备脚本及摘要。
验证写集为 tests/e2e/website-contact-inbox.spec.mjs、apps/user-web/test/next-user-web-account-browser.mjs、tests/e2e/user-web-next-startup.spec.mjs、tests/e2e/user-web-next-visitor-public.spec.mjs、tests/e2e/user-web-next-public-institution.spec.mjs、apps/user-web/test/seo-metadata.test.mjs、apps/user-web/test/visitor-privacy-notice.test.mjs、PLANS.md 以及 docs/exec-plans/active/project-completion.md。临时门禁收据、脚本、快照、两个隔离 Next 配置、日志、渲染与 Linux 归档仅在此副本 artifacts/rc-a1648/run、apps/{user-web,admin-web}/.next-rc-a1648-* 和 apps/api/.dist-rc-a1648-api 中；构建器临时 next-env.d.ts 按原态恢复。
验收涵盖首次开场与返回主页、减少动效、显式播放与暂停、锚点直达、五校区、FAQ、机构和服务内容、三角色登录/导航/收件、真实联系链路的本地合成回归、桌面和手机宽度。发布前逐项验证 15 项矩阵、复核两站 Linux 包/素材身份；候选相同后仅向原分支快进，复用既有腾讯云站点，失败时回切 A1.646。生产品牌配色与 OPPO Sans 4.0 沿用已确认版。既有 A1.646 测试留言已验收并清理完毕。

HISTORICAL_BATCH=A1.647;STATUS=OWNER_APPROVED;LIVE_SITE_COMMIT=e453ac6249171682164c836c6909c640a9a4a1fe

负责人要求修订本地样片的横版标识和中文标语，随后明确标语字体格式保持原样。仅在 artifacts/rc-a1647-ui-preview 内新增 assets/tongxin-logo.png；更新 validation/build_preview.py、validation/check-preview.cjs、site.css、tokens.css、现有八个 HTML、production-notes/样片说明.md、手机样张.jpg、同芯学园网站设计样片.mp4 和原有渲染/验证回执。本轮临时引入的 assets/ma-shan-zheng.woff2 及其许可随字体方案取消。重用 validation/screens/、validation/capture/ 和 .hallmark/shots/ 临时渲染。以原图 SHA、标语精确文本、OPPO Sans 4.0 实际字形、字号字重行高与五档屏宽为验收点。实际产品及发布范围沿用上一稿。

**A1.646 线上验收通过（2026-11-30）。** 公网实际访客提交返回 201，按编号核对入库 1 条。负责人登录管理端，在「站内信息」中看到了同一条合成留言。依本次明确指示按编号、合成标记、测试号码和咨询类别精确清理，删除 1 条，另一次只读核对剩余 0 条。迁移临时身份已撤销，GitHub 与腾讯云提交一致，桌面和手机导航已通过。回执在 artifacts/rc-a1646/run/live-release-result.json。

**A1.647 第二稿已可审阅（2026-11-30）。** 主项目 artifacts/rc-a1647-ui-preview/ 提供 index.html、28.88 秒录屏和手机样张。横版标识与本次附件的字节一致。开场标语为「做有温度的教育 温暖孩子成长路」；浏览器实测两行中文、英文和按钮都使用 OPPO Sans 4.0，字号、字重、行高和对齐方式与第一稿一致。8 页在 320、390、768、1440、1920 像素窗口中通过检查，208 个 HTML 引用和 2 个 CSS 资源引用有效。入场与返回、视频、常见问题、本地咨询及角色收件窗口均复测通过。Hallmark 基础渲染检查两组均为零项发现。回执在 validation/preview-result.json。家长评价待负责人提供原文；正式替换待样片确认与官网视频授权核实。本次仅修订本地样片；上次上线验收回执在 artifacts/rc-a1646-owner-acceptance/。


### A1.646 访客首页、返回导航和站内信息（2026-11-30）

负责人明确要求合并首页三处说明删除和六项新增优化，全部验证通过后推送现有 GitHub 分支并部署腾讯云。基线是已部署 8878e4bbff3eee476458b09fa5f7aa25f3b8b1d8，继续在 C 盘同一隔离副本 codex/a1646-visitor-copy 工作。以附件徽章制作站点图标，参考 ENHE 下方悬浮面板及截图的面包屑，延续同芯主题配色和角色主页。

1. 用现有页面及测试锁定首页标识、导航列表、旧链接和角色返回行为。使 / 为可索引正式首页并支持旧链接跳转。用 /web/workspace 保留登录后的工作区分流。
2. 联系表单收集联系人、手机号与联系方向，并要求知悉用途。复用现有账号、校区范围和后台代理。新增独立的联系收件表，只有授权机构管理员可以读本校区的提交，家长和员工按各自现有账号范围读取通知或任务。公网写入不返回联系人数据，使用幂等与限流。测试使用本机合成账号和信息。
3. 验证网站和后端流程、隔离、构建、本地发布矩阵与 Linux 归档，之后推送既有分支并部署既有腾讯云。实际数据库迁移如必要，提交已审阅 SQL、身份和回退证据，按负责人对该项的授权执行。小程序无产品改动或发布动作。

准确产品写集
- MODIFY apps/user-web/src/app/page.page.tsx、apps/user-web/src/app/visitor/page.page.tsx、apps/user-web/src/app/layout.page.tsx、apps/user-web/src/app/web/visitor/home/page.page.tsx、apps/user-web/src/app/web/visitor/route-view.tsx、apps/user-web/src/app/web/visitor/site-header.tsx、apps/user-web/src/app/web/visitor/contact-intent.tsx、apps/user-web/src/app/web/staff/staff-navigation.tsx、apps/user-web/src/app/web/parent/home/parent-notices-panel.tsx、apps/user-web/src/app/api-local/[...path]/handler.ts、apps/user-web/src/styles/user-web.css、apps/user-web/public/sitemap.xml。
- CREATE apps/user-web/src/app/web/workspace/page.page.tsx、apps/user-web/src/app/web/site-inbox.tsx、apps/user-web/public/icon.png。
- MODIFY apps/admin-web/src/app/admin-shell.tsx、apps/admin-web/src/app/icon.png、apps/admin-web/src/app/api/admin/[...path]/handler.ts。CREATE apps/admin-web/src/app/admin-site-inbox.tsx。
- MODIFY packages/brand-assets/web-interface.css、packages/contracts/src/index.ts、packages/contracts/openapi/v1.json。CREATE packages/brand-assets/website-navigation.tsx、packages/contracts/src/web-contact.ts。
- MODIFY apps/api/src/nest/api-tokens.ts、apps/api/src/nest/api.module.ts、apps/api/src/nest/production-api-options.ts。CREATE apps/api/src/nest/web-contact.module.ts、apps/api/prisma/migrations/202611300001_web_contact_inbox/migration.sql、apps/api/test/web-contact-inbox.test.ts。
- MODIFY tests/e2e/user-web-next-visitor-public.spec.mjs、tests/e2e/user-web-next-public-institution.spec.mjs、tests/e2e/user-web-next-startup.spec.mjs、apps/user-web/test/next-user-web-account-browser.mjs、apps/user-web/test/seo-metadata.test.mjs、apps/user-web/test/visitor-privacy-notice.test.mjs、apps/admin-web/test/next-admin-shell-browser.mjs。CREATE tests/e2e/website-contact-inbox.spec.mjs。
- 更新 PLANS.md 和 docs/exec-plans/active/project-completion.md，不暂存它们。验证输出位于 artifacts/rc-a1646/run、各应用的本批次独立 .next 或 .dist 路径、现有生成文件与隔离合成库。暂时只读远端身份与状态，实际远端写入须满足全部发布门禁，使用同一候选。

合同 SHA-256 9D6244ED1690709780B36AA99CDACC754B068E7C32B20980BC9AE92665F7CCC2。

**本地收尾。** 提交 e453ac6249171682164c836c6909c640a9a4a1fe。访客首页、三种窗口宽度、两条旧地址 308、面包屑、图标和实际联系收件演练通过。用户站 65 项回归完成，管理站 13 项通过。Windows 检查与 Linux 双站独立产物通过，数据库及浏览器测试隔离清理已核对。汇总见 artifacts/rc-a1646/run/result.json。

**上线前核对。** 腾讯云合成库身份已匹配，收件表尚未建立。待负责人同意执行已审阅 SQL（SHA-256 1E172D85391F20EB8B8839AE066C3EFF95076E418F66AA2EAD9B7FCB6F9DD777）并授予现有 API 身份该表 SELECT/INSERT。现网 API 的启动会精确核对迁移账本；部署前须在候选及回退 API 中同步准备同一份迁移文件，并在数据库迁移后校验两条既有 API 网关。候选包封存 715E282630A2259C899356E8388A73383FBBFCA3D1D75E6E5C50F8F79AC101D0，API 打包来源及回退端口只读检查通过。收到此次授权后，先准备两个 API 产物，执行迁移并验证回退与新 API，然后快进推送、切换网站和公网复查。

CURRENT_ACTIVE_BATCH=A1.645;STATUS=WEBSITE_GITHUB_PUSH_TENCENT_DEPLOY_PUBLIC_PASS;LIVE_SITE_COMMIT=8878e4bbff3eee476458b09fa5f7aa25f3b8b1d8

### A1.645 访客首页图片与内容调整（2026-11-30）

负责人按三张截图指定范围，并明确授权优化后推送到已有 GitHub 分支并部署腾讯云。C 盘同项目隔离副本以已上线提交 9671e631df4daf3904aa9e11dd68568b5d36b6a8 为基线。保留 D 盘原工作区。

1. 在既有线上首页复现标题、照片尺寸、食谱和三项快捷入口的差异。
2. 按右侧校区合影 1210:804 固定两张教师照片的显示比例，活动照覆盖照片网格的全宽，按用户指定调整文字和首页模块。保留三个分区的深链接，食谱接口的权限和发布条件照旧。
3. 跑变化所及的本地验证，以可核对的提交、输入及回执确认其余发布检查，校验 Linux 归档，完成快进推送、网站切换与公网复测。

准确产品写集只含 apps/user-web/src/app/web/visitor/route-view.tsx、apps/user-web/src/styles/user-web.css、tests/e2e/user-web-next-visitor-public.spec.mjs。工作记录写入 PLANS.md、docs/exec-plans/active/project-completion.md 与本副本内 artifacts/rc-a1645/run。临时 Windows 依赖与运行输出位于本 C 盘隔离副本内，Linux 构建位于已配置的 Ubuntu /var/tmp/tongxin-a1645-build。云端复用既有网站目标，只新增本批双站发布目录、回环 18291/18292 网站服务、站点配置及回执，原 A1.644 网站作为回退。API、数据库和小程序不属于外部发布范围。

**发布结果。** 提交 8878e4bbff3eee476458b09fa5f7aa25f3b8b1d8 已推送至既有 GitHub 分支，于 2026-11-30 00:35（UTC+8）部署到腾讯云 a1645-sites。本批重新执行用户站构建、类型检查、Lint 和 65 项浏览器回归，核对复用的无变更阶段后，15 项发布检查齐全。公网 1365、390、320 像素的首页照片布局、颜色、指定文案和入口检查通过，/web/visitor/home 回读通过。发布回执 artifacts/rc-a1645/run/release/release-result.json，SHA-256 C70B31496A2F9D2A2DE1089C7214E1015F31DE8976C8B8FEB29405AF7D28FB4F。

CURRENT_ACTIVE_BATCH=A1.644;STATUS=WEBSITE_GITHUB_PUSH_TENCENT_DEPLOY_PUBLIC_PASS;LIVE_SITE_COMMIT=9671e631df4daf3904aa9e11dd68568b5d36b6a8;BASE=0f5db674e8e2d5f98ac3a32244bf5521d572e3f6;A1.643=PARENT_HOME_SAMPLE_OWNER_ACCEPTED;A1.642_WEBSITE=GITHUB_PUSH_TENCENT_DEPLOY_PUBLIC_PASS;A1.642_MINI=1.0.5_UPLOAD_PASS_REVIEW_PENDING;A1.640_MINI=1.0.4_OWNER_REPORTED_REVIEWED_AND_FORMALLY_RELEASED;A1.640_AI_PROVIDER_CONFIGURATION=IMPLEMENTED_AND_DEPLOYED;LIVE_MODEL_CALL=NOT_CONFIGURED;WEBSITE_RELEASE_CADENCE=FEATURE_ACCEPTANCE_THEN_PUSH_DEPLOY_OWNER_2026-11-21

### A1.644 全网站界面优化（2026-11-29）

负责人验收 A1.643 家长首页样板并要求优化网站所有界面。本批在独立候选内覆盖访客、家长、员工、账号入口及管理后台。延续既有品牌颜色、OPPO Sans 4.0、角色路由、文案事实、业务权限和管理后台左栏右内容。应用实心三角规则，向左返回，向右进入，向下指向本页内容或展开。发布仍依项目的验收和门禁；本批使用本机合成数据验证。

1. 核对两站所有浏览器路由、技术基线和已有交互。用已构建的 A1.643 原版复现访客方向形状不一致。
2. 提取双站共用控件样式，沿用本机 Impeccable、UI/UX Pro Max、Emil、Vercel 界面规范和 Lucide。优化公共导航、员工工作台、家长各页的返回入口和管理工作台，按实际页面验证过渡、按钮与方向可识别。
3. 两站构建、类型、Lint、定向源码审查，逐页验证桌面与手机断点，执行已有业务回归并提供代表界面实测截图。真实业务和上线检查沿用后续发布门禁。

**准确写集。**

- MODIFY `apps/user-web/src/app/layout.page.tsx`、`apps/admin-web/src/app/layout.page.tsx`；CREATE `packages/brand-assets/web-interface.css`，供两站共用控件尺寸、焦点和微动效，并保留现有样式色值。
- CREATE `apps/user-web/src/app/web/direction-icon.tsx`；MODIFY `apps/user-web/src/app/web/visitor/site-header.tsx`、`apps/user-web/src/app/web/visitor/route-view.tsx`、`apps/user-web/src/app/web/login/page.page.tsx`、`apps/user-web/src/app/web/login/login-panel.tsx`、`apps/user-web/src/styles/user-web.css`，统一按键和方向标识，访客首页加常用内容入口。
- MODIFY `apps/user-web/src/app/web/parent/binding/parent-binding-panel.module.css`、`apps/user-web/src/app/web/parent/learning/learning-panel.module.css`、`apps/user-web/src/app/web/parent/leave/leave-panel.module.css`、`apps/user-web/src/app/web/staff/staff-navigation.tsx`、`apps/user-web/src/app/web/staff/workbench/page.page.tsx`、`apps/user-web/src/app/web/staff/workbench/staff-workbench-panel.tsx`、`apps/user-web/src/app/web/staff/workbench/staff-workbench.module.css`，重用角色返回样式并打磨员工工作台与功能导航。
- MODIFY `apps/admin-web/src/app/admin-shell.tsx`、`apps/admin-web/src/app/admin-shell.css`、`apps/admin-web/src/app/admin/institution/institution-overview-panel.tsx`、`apps/admin-web/src/app/admin/student-transfers/student-transfers-panel.tsx`、`apps/admin-web/src/app/admin/staff/staff-members-panel.tsx`、`apps/admin-web/src/app/admin/login/page.page.tsx`，统一共享导航和入口、数据方向展示及手机菜单焦点。
- MODIFY `apps/admin-web/package.json` 和 `pnpm-lock.yaml`。管理站采用样板已验证、锁内存在的精确 `lucide-react@1.80.0`（React 19，与用户站同一解析）。本次只增加管理站依赖引用。回退可撤销本批提交。
- MODIFY `apps/user-web/next.tsconfig.json`、`apps/admin-web/next.tsconfig.json`。两站的 Next 类型检查沿用各自已锁定的 React 19 解析入口，解决共享依赖目录同时存在 Taro 的 React 18 类型时 Next 类型误用低版本的问题。
- MODIFY `tests/e2e/user-web-next-visitor-public.spec.mjs`、`apps/admin-web/test/next-admin-shell-browser.mjs`，覆盖新控件并保留原路由、业务断言。前后对照、完整路由矩阵和回执使用 `artifacts/rc-a1644/run/**`。旧测试原有输出路径如需重定向，使用候选内本批证据目录。临时依赖、本机合成 API 的编译输出（含规范的 `apps/api/.dist-rc-a1644-api`）、两站的 `.next-a1644-user`、`.next-a1644-admin` 初验输出及发布验证使用的 `.next-rc-a1644-user-web`、`.next-rc-a1644-admin-web`，以及两站自动生成的类型缓存只在候选内。
- MODIFY `PLANS.md`、`docs/exec-plans/active/project-completion.md`。小程序 1.0.5 正式提审沿用上批待处理记录。
- 合成数据库浏览器回归沿用 D 盘已安装的 PostgreSQL 18.6。本批临时数据目录仅为候选父目录的 `artifacts/rc-a1644/db`，绑定 `127.0.0.1:56444`，测试结束停止实例并核对清理。验证回执保留在本批 `run` 目录。

**本地验收结果。** 两站生产构建、独立类型检查和 Lint 均通过。实测 26 个用户网站入口、37 个管理站入口，分别检查 1365、390 和 320 像素宽度，共 189 次，页面加载、OPPO Sans 字体、共用样式及整页宽度均通过。用户站回归 65/65，管理站回归 13/13，含家长与员工业务交接、员工日报、登录返回、管理员账号、菜单焦点和样式对比度。复测使用 CSS 三角，浏览器同源检查通过。合成数据库已停止并清理。精确提交包含 28 项产品、配置和测试改动。

本地验收阶段的预览、候选身份和验证证据位于 `artifacts/rc-a1644/run/result.json`。发布结果见下文。

**网站发布续做。** 负责人于 2026-11-29 确认“验收通过”，按已授权节奏发布本次验收提交 `9671e631df4daf3904aa9e11dd68568b5d36b6a8`。目标为既有 GitHub 分支 `feature/phase-1b-task-19-final-delivery-acceptance` 和腾讯云网站 `www.enhe-tongxin.com`。以 A1.642 线上版本为回退，发布包为 `a1644-sites`。候选进程使用回环端口 18281/18282。保持 API、模型凭据、数据库、DNS、账号及小程序发布流程的边界。

1. 核对同一验收提交的八项网页验证回执和产物，补齐 API、Mini 本地矩阵。Mini 只可用与既有微信实测包逐文件一致的本地验证产物。核对 GitHub 远端分支和腾讯云上线身份。
2. 从验收提交在既有 Ubuntu 工具环境构建两个网站，完成归档校验和本地独立启动。通过验收和门禁后做 Git 快进推送，并按旧版可回退机制部署网站。
3. 从公网检查两个网站和角色入口，验证三角导航、字体、静态文件和 API 匿名边界，保存本批证据。

发布续做写入 `PLANS.md`、`docs/exec-plans/active/project-completion.md`、候选下 `artifacts/rc-a1644/run/release/**`、`apps/api/.dist-rc-a1644-api`、本地固定 Mini 输出 `apps/mini-program-taro/dist-rc-a1644-mini` 和候选依赖。若 Prisma 生成器改动自己的已跟踪文件，只恢复本次生成器写入的精确文件。Linux 构建临时路径为既有 Ubuntu 的 `/var/tmp/tongxin-a1644-build`。云端仅新增本次双站发布目录、双站 systemd 单元、Nginx 站点配置、对应状态与发布锁，并切换既有网站入口链接。以新旧产物 SHA、精确分支回读、HTTP 检查及回执判断结果。

**发布结果。** 15 项本地发布检查及两个 Linux 独立包的校验通过。同一提交已在 GitHub 指定分支回读，并于 2026-11-29 23:30（UTC+8）部署到腾讯云 `a1644-sites`，线上切换回执为 `ACTIVE_VERIFIED`。公网浏览器 16 项检查通过，包括访客三角跳转、一日流程返回、用户与管理登录入口、家长和员工页面、手机管理菜单和匿名 API。小程序此次仅做本地构建一致性核对。Linux 临时目录已经清理。发布回执 `artifacts/rc-a1644/run/release/release-result.json`，SHA-256 `D2893B417E72BC33AD4308E5A790E60815CA33A06A83B25D7DB21915DB5EE561`。

### A1.643 家长工作台 UI 样板（2026-11-29）

负责人要求采用上一轮选定的本机技能和 GitHub 工具开始优化。以部署后的 A1.642 提交 `8386a45873203ec221a98303e5fa4ba95773c666` 建立隔离候选。先优化 `/web/parent/home`，提供桌面与手机的改前改后对照供负责人验收。延续现有主题配色、OPPO Sans 4.0、六个服务路由、登录、权限及成长记录、通知、健康摘要三个业务区块。后续员工站、管理站、访客首页复用样板的交互规范，随各自批次验证。A1.642 小程序 1.0.5 的正式提审仍待处理。

1. 用同一份合成场景记录基线。核对首屏、六个服务链接、三个区块的直达导航、键盘操作和小屏宽度。用现有业务浏览器测试复现缺少区块直达入口。
2. 使用 Impeccable、UI/UX Pro Max、Emil 动效指导和 Vercel Web Design Guidelines，整理服务入口、状态及操作。按负责人反馈，改用 Lucide 实心三角指示方向，向右进入服务，向下跳至本页区块。CSS 处理可降低的微动效。
3. 验证生产构建、类型、Lint 与成长记录端到端回归。用浏览器检查 320、390、1365 像素视口、键盘焦点及减少动效设置。用同一合成场景截图对照并记录结果。该批先交付本地样板验收。

**准确写集。**

- MODIFY `apps/user-web/src/app/web/parent/home/page.page.tsx`、`apps/user-web/src/app/web/parent/home/parent-home.module.css`、`apps/user-web/src/app/web/parent/home/parent-home-panel.tsx`、`apps/user-web/src/app/web/parent/home/parent-notices-panel.tsx`、`apps/user-web/src/app/web/parent/home/parent-health-panel.tsx`。已被其他家长页共享的样式保持原行为，新样式按首页作用域应用。
- CREATE `apps/user-web/src/app/web/parent/home/parent-home-action.tsx`。复用既有按钮主次样式，统一图标、加载与禁用反馈。
- MODIFY `apps/user-web/src/app/web/visitor/site-header.tsx`，仅对家长首页将手机导航的加号改为菜单图标，打开后显示关闭图标。桌面主按钮保留角色首页入口并使用向右实心三角。原角色导航路由、开关及焦点行为保留。
- MODIFY `tests/e2e/user-web-next-care-review-parent-confirmation.spec.mjs`。补充导航目标、可见键盘焦点、按钮及减少动效的浏览器断言，保留登录、授权和发布回执检查。
- MODIFY `apps/user-web/package.json`、`pnpm-lock.yaml`。仅新增精确版本 `lucide-react@1.80.0`， npm 官方来源，无普通传递依赖，兼容 React 19 和现有 React 类型。选用已发布数日的版本，沿用 pnpm 供应链策略。按名称导入所需图标并核对构建产物。回退可撤销本批提交。
- MODIFY `PLANS.md`、`docs/exec-plans/active/project-completion.md`。验证、截图和临时验证脚本使用本候选内 `artifacts/rc-a1643/run/**`。本地验证生成的包目录、`node_modules`、应用 `dist`、用户站 `.next-a1643-parent`、`next-env.d.ts`、增量类型检查信息以及 pnpm 缓存为临时输出，均不暂存。
- 本机技能安装写集为两个新目录 `C:/Users/Administrator/.codex/skills/emil-design-eng`（`emilkowalski/skills@64eb3deb9a5fbfa041faf783e0bc3fd635872e9c`）和 `C:/Users/Administrator/.codex/skills/web-design-guidelines`（`vercel-labs/agent-skills@5a37a6329fbad3666c3207392a6a7c0110e92efb`）。已有技能与应用配置信息保持原样。

基线验证抵达合成家长页面，三项直达导航断言按预期失败，已保存改前截图。编译合成服务时，命令附带执行了 Prisma 现有生成脚本，产生的两份跟踪输出 `apps/api/src/generated/prisma/browser.ts` 和 `apps/api/src/generated/prisma/client.ts` 已恢复到基线。

**样板本地验证完成。** 精确暂存并提交 10 个产品与验证文件，候选分支 `codex/a1643-parent-home-ui`，提交 `0f5db674e8e2d5f98ac3a32244bf5521d572e3f6`。常用服务更紧凑，接送与请假优先。三个内容区块增加键盘可达的直达入口。桌面页头保留角色工作区入口。进入服务及页头主按钮用向右实心三角，跳到本页区块用向下三角。CSS 复用已有色值，字体资源沿用 OPPO Sans 4.0。

用户站生产构建、类型检查和 Lint 均退出 0。Impeccable 定向源码检测结果为空。浏览器 4/4 通过，覆盖成长记录发布到家长确认、关系绑定、请假往返和访客导航回归。家长首页专项核查 320、390 和 1365 像素、移动菜单和 Esc 焦点恢复、三角方向、键盘直达、减少动效设置及接送页往返。合成回归同时展示了通知和健康摘要读取失败时的界面。截图、哈希和命令回执见 `artifacts/rc-a1643/run/result.json`。本轮交付为本地样板，员工端、管理端和访客首页仍待后续应用。

### A1.642 当前续做授权与顺序（2026-11-29）

负责人授权在同一隔离候选补齐锁定依赖，完成实际构建、浏览器与微信返回验证，直接修复复现的问题。通过后推送既有 GitHub 分支、部署既有腾讯云网站、上传并提审既有微信小程序。阶段三详细写集和顺序见 `artifacts/rc-a1642/contract.md`，当前 SHA-256 `1A01E24AA8646AEEAD8A811660CE8796B21075E13B042B8572CA2653FF775E4E`。

- **本地发布检查通过。** 15 项命令全部退出 0，用户端浏览器 65/65、管理端浏览器 13/13、网站定向浏览器 11/11、小程序测试 247/247。微信开发者工具对同一编译包实际点击返回 16/16，角色通过模拟响应建立，覆盖访客、家长与员工。小程序两次独立构建及模拟器副本的 127 个文件清单一致。CSS、锁文件和 API 源与基线一致。
- **网站上线。** 提交 `8386a45873203ec221a98303e5fa4ba95773c666` 已快进推送到已配置 GitHub 分支。双站切换到腾讯云 `a1642-sites`，回读 `ACTIVE_VERIFIED`，公网浏览器 11/11。核对 `robots.txt`、`sitemap.xml`、公开页 canonical 和管理端 noindex 及登录回首页；已有 API 与字体政策通过部署检查。新 sitemap 与 robots 使用现有网站 Nginx 通道。
- **小程序已上传。** 官方微信开发者工具为 `恩禾ENHE AI` 上传 `1.0.5` 成功。正式提审仍待公众平台版本管理页面可操作。Edge 最小化导致已打开的后台无法读取，另开入口也超时，已请求恢复窗口。上传版未操作正式发布。
- **证据。** `artifacts/rc-a1642/result.json`，验证和发布回执位于同批 `run/verify/` 与 `run/release/`。临时合成 PostgreSQL 已关停，四个专用目录检查清除，端口 56442 无监听。Windows 候选临时依赖和 WSL 专用构建目录清理通过。下方阶段一与阶段二记录保留为历史。

## A1.642 网站与小程序架构、交互、SEO/GEO 审计及问题优化（本地定向修复完成，验证部分，2026-11-29）

- **负责人授权：** 2026-11-29 本对话明确要求使用本机技能，安装 `ai-code-skills` 与 `weapp-agent-mcp`，审计并直接优化网站和小程序；网站主题配色不得改变。授权仅涵盖本地审计与经证据确认的问题修复，不含推送、部署、微信上传/提审/发布、生产数据或真实儿童数据。
- **基线：** 固定为已部署 A1.641 提交 `47900f14eaa4f60f23d228485f0d12b11ebc2ea7`。旧根工作树现场隔离保留；本批使用独立 worktree `artifacts/rc-a1642/source`。
- **合同：** `artifacts/rc-a1642/contract.md`，最终 SHA-256 `7F0028EC59CAB881CE056E7925B08BEC566E6FC070B1B690B5A2B85E81B20204`。
- **安装：** 在 `C:\Users\Administrator\.codex\skills` 安装 `ai-code-skills` commit `0dcc96f9083a184ef0ed8e3eff3cbe21dbdd62c3` 中的 `technical-seo-geo-audit` 与 `code-architecture-drawer`；全局安装 `@chaixueyuan/weapp-agent-mcp@0.4.8`，Codex MCP 固定 `WEAPP_AUTOLAUNCH=false`、`WEAPP_WS_ENDPOINT=ws://localhost:9420`。未启用微信开发者工具设置，未自动打开项目。
- **阶段一写集（审计）：** MODIFY `PLANS.md`、`docs/exec-plans/active/project-completion.md`；CREATE `artifacts/rc-a1642/{contract.md,result.json}`、`artifacts/rc-a1642/audit/{SEO-GEO-AUDIT.md,ARCHITECTURE.md,IMPECCABLE-AUDIT.md,MINI-PROGRAM-AUDIT.md}`、`artifacts/rc-a1642/run/{technical-seo,architecture,impeccable}/**`。产品代码保持不变。
- **阶段二精确写集（修复）：** 用户站 metadata、robots/sitemap、公开照片隐私说明及对应两项新测试；管理站 noindex/正式标题及对应测试；Mini 直接进入时返回角色首页的导航 helper、测试及七个使用此回退的页面。逐路径清单见合同 `artifacts/rc-a1642/contract.md`“阶段二精确写集”。先红测再改代码。配色与颜色 token 完全不变；不顺手重构未确认的架构扫描信号。
- **范围：** 用户网站、管理网站及 Taro 小程序的架构/信息层级/导航返回/交互状态/响应式/无障碍检查；公开网站技术 SEO、SSR、metadata、structured data、robots/sitemap、内部链接和 GEO 可读性；Mini 只用静态代码/合成数据，运行时复核仅在本机服务端口已开放且工程身份可只读确认时执行。
- **发布边界：** 不做 GitHub push、腾讯云部署、微信上传、提审或正式发布。本批公开网站只读抓取；不登录线上账号、不提交线上业务表单、不访问线上家长/员工数据、不使用付费 PSI 或真实模型服务。小程序自动化工具已安装但微信开发者工具未运行、端口未监听，故仅做静态检查，运行时状态标 `NOT_RUN`。
- **完成回执：** TDD 先红后绿；用户站 SEO/隐私 3/3、管理端 1/1、小程序导航 3/3 PASS；`git diff --check` exit 0，CSS 文件差异为空。记录见 `artifacts/rc-a1642/result.json` 与 `audit/`。由于隔离候选没有 `node_modules`，且合同禁止安装依赖，三端 TypeScript/Build 为 `NOT_RUN`；无浏览器 CDP 会话、微信工具未运行，视觉与 Mini 运行时复核为 `NOT_RUN`。本批不推送、不部署、不上传。

### 2026-11-29 部署身份判断纠正与同批执行范围

负责人再次要求网站推送部署，并明确执行环境没有变动。实际核对原传输模块：显式使用既有身份文件且 IdentityAgent=none，没有 Windows 用户名条件；该身份文件当前所有者和只读 ACL 均为 Administrator。沿用固定主机指纹与原 SSH 参数执行远端 true，退出 0、stderr 0。先前把 HU 目录旧 SID、没有 HU 用户、SSH Agent 停止当作部署阻塞是助手误判，不能据此推断环境变更。HALLMARK-2 原文件及 SHA 保留；其 HU 身份条款的错误事实前提在此纠正，继续负责人已有部署授权，不更换密钥、ACL、通道或服务器。

- 本批发布辅助写集：CREATE `artifacts/rc-a1641/run/deploy-a1641/pack.py`、`site_cutover.py`、`test_cutover.py`、`deploy.mjs`、`release-spec.json`、`user.tar.gz`、`admin.tar.gz` 和该目录内脱敏 JSON/日志回执；MODIFY 本计划、活动计划与 `run/hallmark-result.json`。无产品源码改动，不重建已通过门禁的 Linux 包。
- 固定产品提交 `830f5f4acd49547d10d0af01bc197d92a8f48160`，已推送分支头 `3925f9207d23391280cf9924e73f0aceb1440470` 包含该提交。仅使用 `run/hallmark-review/linux-build/packages/{user-web,admin-web}`；此前 deployment.packageIdentity 误记 Windows 包，此次以 linuxPackages 两份已验证 Linux manifest/tree 身份为准，重新逐文件校验。
- 同一腾讯云目标 121.4.253.51：仅新增 `/opt/enhe-trial/releases/a1641-sites`、两个 web systemd 单元、`/etc/nginx/enhe-release-a1641-sites/website.conf`、`/var/lib/enhe-a1641-sites-state.json` 与发布锁；仅切换现有网站 Nginx 链接，保留 A1.640 双站回退。新增 web 仅绑定回环 18251/18252，原模板哈希、API 路由与服务必须保持。API/数据库/账号/模型凭据/小程序均不改。
- 执行门禁：复用本批全部既有 PASS；重新核对 Linux 包身份、远端分支与源文件一致性；发布脚本本地回退/路径边界测试 PASS；原通道只读主机检查 PASS；依次 stage、private smoke、activate、公网检查。异常先查持久回执，禁止盲目重复切换；切换失败自动回到 A1.640 网站。
- 实际 stage 已通过；首次 activate 的字体 HTTP 检查失败并自动 ROLLED_BACK。已回读持久状态，旧网站路由和 API 保持，重新私有探测全部字体/许可返回 200 且 hash 正确。补充同批辅助写集 `run/deploy-a1641/recovery.py`、`test_recovery.py`：只允许从该 seal 的 ROLLED_BACK 状态恢复，校验已传包/配置/服务身份不变，使用有界资源就绪等待并记录实际状态；仍使用原 sealed receiver，不重建、不重传、不迁移。

## A1.641 网站导航与 Hallmark 界面修整（GitHub 推送和腾讯云部署完成，2026-11-29）

- **当前结果：** 2026-11-29 网站发布完成：原 SSH 通道可用；本批部署脚本 11/11、本次就绪等待回归 2/2 PASS。相同 Linux 包 stage PASS；首次瞬时字体检查触发回退后，回读确认旧网站/API未变；恢复动作记录公网字体先 404、1秒后完整 bytes/SHA PASS，最终 ACTIVE_VERIFIED。用户站/管理站已切至 a1641-sites，公网12条页面/权限入口、双站 OPPO 字体 bytes/SHA、CSS及许可证 PASS；API和模型配置目录权限保持，旧网站保留供回退。实时浏览器连接超时，未将其记为线上浏览器验收；沿用原本地浏览器2/2与13/13门禁。本批未操作小程序。固定产品提交830f5f4acd49547d10d0af01bc197d92a8f48160；发布seal27082B4C708EB566E0CBD78B19D5379337187919B75E92E134758567131EC78D。回执 artifacts/rc-a1641/run/deploy-a1641/。

- 合同：`artifacts/rc-a1641/contract.md`，SHA-256 `15242F5ADA1EBEAC0649F2671571478A169BAA53FC412D0A3869647D62949CB2`；基线为已部署提交 `7548fc598d09ab401d9733838505a8b0e9ee7e56`。
- 目标：修复用户登录页页头/页脚回绕；改善手机菜单 Escape 关闭、焦点返回和可访问名称。保留同芯绿色品牌、站点内容/路由，以及管理端左栏导航。
- 精确产品写集：`apps/user-web/src/app/web/visitor/site-header.tsx`、`apps/user-web/test/next-user-web-account-browser.mjs`。活动计划与结果回执继续更新本文件、`docs/exec-plans/active/project-completion.md` 和 `artifacts/rc-a1641/**`。
- Hallmark v2.0.0 只在本机作 polish/保留性审查；不调用 Together AI、外部服务或发送项目资料。无依赖和锁文件变更。
- 门禁：先红测；登录页各返回入口、手机 Escape/焦点和家长/员工工作台返回 E2E；用户端类型检查、lint、构建、Hallmark before/kept、diff 写集核对。通过后按既有网站单项授权推送和腾讯云部署；本批不上传小程序。
- 本地生成物：仅允许 `apps/user-web/next-env.d.ts`、`apps/user-web/.next-rc-a1641-user-web/**`、`apps/api/.dist-rc-a1641-api/**`、`packages/auth/dist/**`、`packages/contracts/dist/**`、`packages/tenant/dist/**`、`packages/validation/dist/**` 用于隔离本地检查；不提交、不部署，不清理其他输出。
- 现状分离：A1.640 网站已推送并部署；小程序 1.0.4 只确认上传，审核/正式发布状态须另行复核。AI 供应商配置入口已上线，但没有配置供应商密钥或接通真实学习助手调用。
- 恢复记录（2026-11-28）：负责人通知继续。沿原合同和精确写集执行，不重复安装已准备的依赖；从测试先行开始。
- 字体请求（2026-11-28）：负责人批准 `A1.641-FONT-1`，补充合同 SHA-256 `FC8A4F26C8B109FDD3285D61A0AA45B947881BEDF961D75E4C425817D32CA6AB`。仅含 user-web/admin-web 字体、原授权副本、可见署名、浏览器/构建/打包验证；Mini Program 不在本批范围。官方 TTF 为 22,741,096 bytes，SHA-256 `6C7D5864C661516E1F400D9F21E4297F2E2A0719909691E29607CC4EF484A9F4`；三份许可副本均匹配官方 SHA-256 `B013F80FA2FA6F6DB4A31B793676F787AF78263B568088A2D896E9D9B3E5FDE7`。User-web typecheck/lint/build 与浏览器 2/2 PASS；Admin-web Next typecheck/Next lint PASS，字体浏览器检查 PASS，账号/登录检查 PASS。管理端导航全量子测试先报 1 条模型供应商 GET 被取消；根据组件的 AbortController 和开发模式 effect replay 做了精确分类并要求同页另一次匿名读取确实返回 401，重跑该导航测试 1/1 PASS；随后完整管理端浏览器套件以 pnpm --dir apps/admin-web next:e2e 复跑，13/13 PASS、0 fail/cancel/skip（232526 ms），包含字体、账号管理、邀请登录、费用和导航回归。Admin-web 生产构建编译和 TypeScript 阶段通过，但静态生成在 32 个路由报 React `Invalid hook call` / `useContext` 调度器为空，构建 FAIL；候选 admin 依赖从原工作树解析，user-web 依赖从候选根解析，具体根因待验证。Admin `next:lint` PASS；完整 `admin-web lint` 有 5 个既有 `no-undef`（候选基线同一浏览器测试已有 3 个，另一未修改测试有 2 个）。Standalone 打包器拒绝合同要求的 run 内输出，报 `NESTED_SOURCE_DESTINATION`，尚未生成部署包。经授权创建的临时 Junction 仍留在候选 `apps/admin-web/node_modules`；移除命令遭自动安全审查以 `blocked by policy` 拦截，我没有改用其他删除通道。上述构建、打包门禁未完成；本批未提交、未推送、未部署。

- **A1.641-FONT-2：** 负责人批准 SHA-256 `D8E585D194191C968ED81636B2598F8ACB766D57165F02C4396462CE33233F53`。候选依赖隔离和精确 run 输出白名单已完成；user/admin Next 类型检查、Next lint、生产构建、浏览器套件（2/2、13/13）、打包器回归（21/21）及两个字体网站包清单和相对链接校验 PASS。完整证据见 `artifacts/rc-a1641/run/font2-result.json`。Hallmark 静态样式问题仍存在、渲染检查未运行，故 A1.641 网站发布暂不就绪。
- **A1.641-HALLMARK-1 的样式/运行门禁通过，许可证源码完整性阻止提交：** 负责人批准 SHA-256 18B94E0C59CB85F36D73DB5928D1EC2A7C9CCDC60E7BA9A2429660FF44F17097。三份工作树 OPPO 许可证仍为 3304 bytes、SHA B013F80FA2FA6F6DB4A31B793676F787AF78263B568088A2D896E9D9B3E5FDE7；现有 .gitattributes 的 *.txt text eol=lf 会将暂存 blob 归一化为 3271 bytes、SHA C6E3694ABC6DEF8C69C1A3BF824ABBCF4B6545A8AD91DE102CF73E151D4DC1F7。该错误 blob 已从 index 撤下，原文件未变。剩余暂存路径的 diff-check PASS，但当前发布写集缺少三份必需许可证，因此不提交/推送/部署。建议单独批准只对三条精确许可路径添加 -text whitespace=-blank-at-eol，再按原 SHA 重暂存并完整复查。回执 artifacts/rc-a1641/run/hallmark-result.json。
- **A1.641-HALLMARK-2（负责人批准 SHA-256 B45B623534F2628B54B9FDA25B83DB525AC0EE4C41EC45D06367F6A670C63D6E）：本地许可完整性门禁 PASS。** 合同文件 SHA 与批准值一致。`.gitattributes` 原有 652 字节保留并追加三条精确路径规则；三份原件及各自暂存 blob 均为 3304 字节、SHA-256 `B013F80FA2FA6F6DB4A31B793676F787AF78263B568088A2D896E9D9B3E5FDE7`、Git blob `e4bf297827cce70e50d69e88903fc40c92d3e781`；周边 `.txt` 规则未变。HALLMARK 两组 Linux 包完整性复验 PASS：Hallmark 包 user/admin manifest/tree 分别为 `e9f37e9e1421d8d3e4caaddb462b06f5813f8f428f8641ad2f381e42dbb24daa` / `dfe4327dfdab3fa5af0a97b7520c5e3e52a99cc1161162a89affbf98e6f2e5d5` 与 `d0517b2abbe05a295efe2ac1c6b637cb5ce9a403905df61ef2678d4749162421` / `387fb79e06dc0ca3d21df8c221821926c185420e4063d7d20c99cfe53310a448`；独立 linux-build 包 manifest/tree 与此前回执一致。全暂存差异检查 PASS。本地提交 830f5f4acd49547d10d0af01bc197d92a8f48160 已生成；GitHub 普通快进推送因当前会话无法连接 github.com:443 失败，GitHub API 复核目标分支仍为基线 7548fc598d09ab401d9733838505a8b0e9ee7e56。腾讯云部署未尝试：需在拥有现有 SSH 身份的 HU Windows 账户会话中执行。
- **A1.641 Mini 状态（负责人报告，2026-11-28）：** 1.0.4 已通过审核并正式发布。当前网站 Hallmark 批次没有小程序源码变化，不重复上传已发布包，也不人为提升版本号；后续小程序代码变更另行构建、验收和提审。

## A1.609 网站员工接送核验流程（本地验收通过，单项推送/部署进行中，2026-11-21）

合同 `artifacts/rc-a1609/contract.md` SHA-256 `CB27E1528BDCB551658CF294620CE02F5B9EB1EDAECA80673557B1A4B50E26C5`；单项部署补充合同 `artifacts/rc-a1609/contract-amendment-deploy-1.md` SHA-256 `982EAB00B63C097DC2E4BFE420FEBE2402A8F77C22182C663D9E6A7A499619B2`。固定候选/远端分支基线为已部署提交 `9aacebc109fa210ae8af628d602ddc772dc7b336`。新增员工网页接送核验入口及页面，复用既有预览/确认API；一次性凭证不写入URL、日志或完成态页面。权限投影与服务端契约统一为 `attendance:write`，不增加API源改动。仅用本机虚构账号和合成凭证。

本地验收 PASS：员工接送 E2E 1/1、邀请权限单测20/20、API接送权限单测3/3，`node --check`、Prettier、user-web typecheck、ESLint、生产构建、`git diff --check` 全部通过；E2E覆盖凭证预览/失败恢复、键盘操作、三项核对、确认只消费一次、凭证不落入URL/存储、无权限API拒绝及320/390/1365视口。4张桌面/移动截图已目视检查。没有API源、数据库、依赖清单或锁文件差异。只读云端预检通过：Nginx/旧用户站/管理站健康、候选端口18090空闲、回退配置和旧服务身份精确匹配。预检回执见 `artifacts/rc-a1609/run/predeploy-readonly-result.json` 与 `predeploy-details-2-result.json`。

后续单项发布只涉及 user-web。部署补充合同限定了目标包、18090候选服务、Nginx 4条用户代理切换和失败回退；保留管理端、API和现有已授权机构照片。候选源码不含三张实拍，发布包从上一已部署且已哈希核验的包中带回照片，不回写候选源码。完成本地提交后，核验远端快进、打包清单，再按补充合同推送并部署；部署后公网验证 `/web/staff/pickup` 与静态资源。Mini和生产数据不触碰。

## A1.607 网站员工成长记录与健康协作流程验收（PASS，2026-11-21）

合同 `artifacts/rc-a1607/contract.md` SHA-256 `4775B385414765DEBC414D1F09CA6E99EE8E6F0E320728B8ED5745D831B2BEB2`；补充合同 SHA-256：`0CBF7A3293957E46FED06269B3EE27A8519E904D9FC9D5E3AC1ACE83BB1E8AD6`、`0DD06F38F3B2C25867007C6BAA834D67DCF19BFEA9B94ACE8A383BCBDF5E8BB3`、`D65FF95BC78C7D2A38FE1F7B513B2C40AFA21F47607B3DD6ED65D6AEAEFDCD87`。在已部署提交 `9aacebc109fa210ae8af628d602ddc772dc7b336` 验收员工成长记录草稿/提交、负责人退回/确认/单独发布、家长查看/确认，以及成长记录中的一般状态与需跟进状态。最终E2E 2/2通过、0失败、0跳过；四张桌面/移动截图已目视检查。适配测试让旧未登录用例失效原因可证：它未完成邀请登录，只收到预期401。未修改产品源/测试及清单锁文件；隔离候选仅有按合同生成的Prisma客户端变化。回执 `artifacts/rc-a1607/result.json` SHA-256 `AE0B85389721B007DA4FF9AAFF4E52999E2E09752AF60BB9EC5AA83DFB7818CA`。本批不空推送/部署，因为成长记录已在当前部署提交。

视觉截图另暴露家长通知和健康摘要错误状态。根因已查明是本批旧E2E的Nest API配置没有传入`parentGovernanceOperations`；`ApiModule`因此没有注册这两组父端点，而测试又把404当可选项。公网未登录只读GET `/parent/notices` 与 `/parent/health-incidents` 均返回401 `UNAUTHENTICATED`，证明线上路由存在，但登录后内容未在本批核验。不能把合成测试配置错误说成线上产品故障，也不能接受它为通过。该差距单列在A1.608补齐测试接线并验收已发布通知/健康摘要读与确认。小程序审核状态未复查。

## A1.608 家长通知与健康摘要 E2E 接线及验收（PASS，2026-11-21）

合同 `artifacts/rc-a1608/contract.md` SHA-256 `D28E73A0FD3951A348CFAED1ECF20B08422B95F31FE49044A02AB0F9483AC1FE`；补充合同 `artifacts/rc-a1608/contract-amendment-1.md` SHA-256 `CD8C018ABE7945EF7EA34FF0AE07F8935E1DC47456C21341C783378EACDE4AF5`。固定候选为部署提交 `9aacebc109fa210ae8af628d602ddc772dc7b336`；测试基线为 `tests/e2e/user-web-next-care-review-parent-confirmation.spec.mjs` blob `116c3e105fe1430339436c1c1c07767e36736a2f`。唯一产品仓库测试写集为上述文件；用真实本机合成服务 provider，种入已批准虚构关系及已发布通知/健康摘要，实点家长读取和确认，禁止豁免404或弱化范围断言。验收只用回环/合成数据，不改产品代码。最终1/1通过、0失败、0跳过；无产品代码/依赖/锁文件修改，四张视口截图目视通过，清理检查通过。结果 `artifacts/rc-a1608/result.json` SHA-256 `908CE62C037EF10E6B80468954551C16B5B76D0E505C0B28EF22E81357F7AD5B`。该流程已经包含在部署提交中，本批仅补测试接线，不空推送/部署。

## A1.606 网站员工日报流程验收（PASS，2026-11-21）

负责人本轮明确要求：未完成项按本共享计划继续；网站每项功能开发并验收后即推送、部署，再进入下一项；小程序按阶段完成后发布。本节记录新的分批上线节奏：单项网站功能的合同范围、自动化验收及必要视觉核对通过后，按已配置的GitHub分支和腾讯云网站目标发布该项；不创建远端/PR或付费资源，不使用生产数据库和真实个人资料。全局15项矩阵仍用于宣布整体发布就绪，不再作为已验收网站功能逐项上线的等待条件。小程序按阶段验收后上传，仍须遵守微信审核并在平台通过后发布。此决定不扩展真实账号、生产数据、密钥、未授权服务或新资源边界。

合同 `artifacts/rc-a1606/contract.md` SHA-256 `42E052643C59658D0CAD632B5FE850B507237DC2350D2B892A7D1D6954EFF2CC`。本批在已部署候选 `9aacebc109fa210ae8af628d602ddc772dc7b336` 上验收员工日报草稿、提交、退回、重提、确认、隔离、冲突及故障恢复；只用本机合成数据。产品源文件只读。本批不因候选已部署而进行空推送/部署。最终结果回执 `artifacts/rc-a1606/result.json` SHA-256 `8C234520617EB5F53B9E70C6AC65A7D3FDC1D900D372C7BF82608C8D1133F892`。

环境修订：全工作区离线准备因 Mini/Taro 工具链依赖 `@babel/runtime@7.29.7` 缺少本机tarball而停止，未下载依赖；本批源候选中仅留下部分 `node_modules/.pnpm` 环境。只修订环境准备方式，改为合同补充 `artifacts/rc-a1606/contract-amendment-1.md` SHA-256 `920C5AD83A666F60E7ED654C8188D0CD8D4B9D1A8D60FE94BFCC009A37E810B6` 中的 API/网页限定离线过滤安装，不扩大到小程序，不联网。若该限定集仍缺包，按补充合同停止。

编译修订：限定离线安装通过后，直接调用 tsc 因候选的Prisma生成客户端与schema不匹配而失败（`TS2339`模型delegate）。这是漏跑候选API自身声明的 `db:generate` 构建前置，不是日报功能断言失败。合同补充 `artifacts/rc-a1606/contract-amendment-2.md` SHA-256 `BE6A72464A7AE8223472645962E0B0D9B9BB747FA10822AAE3E8F1D035F0AB2D` 只允许在隔离候选内根据提交schema重新生成 `apps/api/src/generated/prisma/**`，不连接数据库；然后再编译API。主工作树和部署源仍只读。

构建复制修订：A1.605浏览器运行已改写其本地Next缓存，原344项副本缺少一项，不能用作A1.606输入。只读核对原始A1.588构建中清单列出的344项均SHA匹配、BUILD_ID一致、路径无reparse。合同补充 `artifacts/rc-a1606/contract-amendment-3.md` SHA-256 `08AADDDC28D711D158841D3238125063A3457E6CD23FB7DFAB43C14F307741CA` 改为从原始构建仅复制A1.605白名单中的344项，不遍历或跟随其他链接，并且保留两个旧构建副本。

验证输出修订：首次日报E2E断言1/1通过，但测试截图误落入候选工作树的旧默认目录。补充合同 `artifacts/rc-a1606/contract-amendment-4.md` SHA-256 `8802C431C07C24761038C463FBA073B0F515714DB37B409260B0D044A45158A2` 授权只读核对/哈希并保留四张既有图片，禁止移动/删除/覆盖；第二次运行同时设置两项artifact root，正确生成四张本批截图。

最终验收：第二次E2E退出码0，1通过、0失败、0跳过；桌面与移动截图四张均目视PASS，320px和390px视口布局正常。运行后无A1.606匹配Node/Edge/PostgreSQL进程、无所属监听，4319端口关闭，未发现本次新建的临时浏览器profile；保留三个旧profile。产品功能源码与测试未改，唯一跟踪源码差异是隔离候选内按补充合同生成的Prisma客户端；package清单与lockfile无差异。结果回执 `artifacts/rc-a1606/result.json`。此日报流程已存在于部署提交 `9aacebc109fa210ae8af628d602ddc772dc7b336`，本批是验收且没有产品功能变更，因此不做空推送/部署。下一项按计划为员工成长记录与健康协作流程验收。

## A1.605 网站员工工作台流程验收（PASS，2026-11-21）

按共享计划的全项目逐项验收顺序，在家长高频流程后进入员工流程。本批已验收部署提交 `9aacebc109fa210ae8af628d602ddc772dc7b336` 的工作台绑定审核和任务领取/开始/完成流程。家长越权读取员工任务与审核队列返回403；员工批准后家长重登读到已审核关系；浏览器请求同源、无Bearer、未伪造身份范围字段、无页面异常。合同 `artifacts/rc-a1605/contract.md` SHA-256 `642A63FBBCEA75D784089510343B0795520D07BDD723C46AE506BDC533395B33`；结果 `artifacts/rc-a1605/result.json` SHA-256 `09F87B5A0F6C140076BA23BEAF9B4314E3761748DA0FD3F2C50B4A08CE04E86C`。截图 `artifacts/rc-a1605/source/artifacts/rc-a1605/run/browser/staff-workbench-invite-flow.png` SHA-256 `E91A88C964C544EFD003825ECBD98BCE3A122E8C224EA4B61936E1ADAF57EC46` 已目视复核。测试在本机合成API与隔离Edge上1/1通过；浏览器/Next进程、临时profile及监听清理通过。产品源码未变，此流程已在现网，不空推送/部署。此PASS只覆盖工作台流程片段，不代表员工模块全部验收；跨校区API负向和Mini读回留在后续隔离/跨端回归。下一项按计划为网站员工日报流程。

## A1.604 家长通知数据库集成验收收尾（PASS，2026-11-20）

合同 `artifacts/rc-a1604/contract.md` SHA-256 `A70103C3D77AB7C0343941A03F2B585E3AE32742BF207D6A34A56AFB9305DD7D`；结果 `artifacts/rc-a1604/result.json` SHA-256 `B615564CC06D015FDF0A0426A18526ACD4E9487DFF8D378CACC78A4960FE4CE3`。固定候选与部署提交均为 `9aacebc109fa210ae8af628d602ddc772dc7b336`。PostgreSQL 16.14 临时集群只绑定 `127.0.0.1:55437`，37条已提交迁移全部应用成功；家长通知服务集成测试 1/1 通过（通知生命周期、已批准关系可见性和租户/校区/班级隔离）。API 定向 TypeScript 编译在 A1.600 通过。测试后实例已停止，数据目录 `D:\student-care-a1604-postgres-data` 已删除，端口关闭且无 PostgreSQL 进程。产品源码、依赖和lockfile未变；功能已在现网，不空推送或重部署。A1.593 通知功能验收由此闭合。下一步按负责人安排审计剩余计划功能并选定下一项网站实现/验收；小程序 1.0.3 最近观测状态仍为审核中，本批未复查或修改。

## A1.603 家长通知数据库集成验收收尾（PARTIAL，2026-11-20）

合同 `artifacts/rc-a1603/contract.md` SHA-256 `AAAABBE89940A3DA93899B6855E781615775090595E2AB8572B81CC2CC0373B6`；结果 `artifacts/rc-a1603/result.json` SHA-256 `D76DA5A93AE46B90ACD3A19956FDAD4FC9BC7EF3EAC63BAED9B77846F68ABD1F`。临时R:映射创建、验证并在测试失败后恢复；PostgreSQL 16.14 initdb在映射目录`R:\postgres-data`报Permission denied，未创建数据目录/启动服务，55437无监听。A1.604改用D盘根目录专用临时目录。

## A1.602 家长通知数据库集成验收收尾（PARTIAL，2026-11-20）

合同 `artifacts/rc-a1602/contract.md` SHA-256 `7976537405B8A7A1CE75405FEB04DE61D971C1259DA5536959C2873FD29427F1`；结果 `artifacts/rc-a1602/result.json` SHA-256 `2A01C60DA4BEDB3716C4D90278FB777F5582ABAAE2C81F26965866DDCF516993`。PostgreSQL 16.14 initdb从D盘根目录执行后仍无法处理现有祖先`D:\Users\HU`，即使已预建专属空叶目录也报File exists。该空目录经核验是本批精确目标、非reparse、无子项后已删除；服务、迁移、集成测试均未运行，55437无监听。A1.603用临时R:路径映射避免此绝对路径解析问题。

## A1.601 家长通知数据库集成验收收尾（PARTIAL，2026-11-20）

合同 `artifacts/rc-a1601/contract.md` SHA-256 `EB90661851F2C55CD0DA03A8AAB4AC5EDB9B95A86221113A502F7CFCF93EB905`；结果 `artifacts/rc-a1601/result.json` SHA-256 `A6E78570D966EC4DF452F10474C763C82D19E8860FD23D2387D7ED6FE30990ED`。复用已编译集成测试；从D盘根目录启动PostgreSQL 16.14后，initdb在递归准备目标路径时因已有祖先`D:\Users\HU`返回File exists而退出1。未创建目标数据目录、未启动服务、未迁移/测试，55437无监听。A1.602会先建专属空叶目录再初始化。

## A1.600 家长通知数据库集成验收收尾（PARTIAL，2026-11-20）

合同 `artifacts/rc-a1600/contract.md` SHA-256 `84F831280DEDEE9936776949549A91DE1FDEF1B4E6D5236D74C2C57EDC720C91`；结果 `artifacts/rc-a1600/result.json` SHA-256 `39F540174B56FA694C939175B41388B445B474F48E8834C6E120AF0CCC0A7DC0`。固定候选API编译成功，输出只在隔离`.dist-rc-a1600-api`。PostgreSQL 16.14 `initdb`尝试退出码1：在创建数据目录前报告当前目录无效、无法从同目录发现`postgres.exe`；独立版本检查确认两个可执行文件均存在且版本16.14，未启动服务，55437无监听。迁移/通知集成测试NOT_RUN，产品源未改。A1.601改用D盘根目录作为工具工作目录继续。

## A1.599 家长通知集成验证缓存修复（FAIL，2026-11-20）

合同 `artifacts/rc-a1599/contract.md` SHA-256 `754482AB4C30B27A2241C7FEBAED14CDA466951771C9A84366D8765A930CA7DC`；结果 `artifacts/rc-a1599/result.json` SHA-256 `F1E4725D89574197847EA75043B508175D529E8AF18E55BC797A8097CE3AF979`。在既有D盘pnpm缓存仅补入锁定的`@electric-sql/pglite@0.4.3`，随后冻结离线安装417包通过、0下载、lockfile哈希不变；contracts、validation、tenant、auth四个workspace包构建通过，Prisma 7.10.0从提交schema生成通过。API编译器没有启动：本批命令错误地指向不存在的`apps/api/node_modules/.bin/tsc.cmd`，exit code 1。停止条件生效；没有运行迁移或测试、未启动数据库。保留所有隔离产物；A1.600复用已验证工作树并明确实际编译器路径。

## A1.598 家长通知集成验证环境修复（FAIL，2026-11-20）

合同 `artifacts/rc-a1598/contract.md` SHA-256 `268A10AAF99AA3DC3689661D03609B5CF5BF2F3A49D431311D9101BB06809524`；结果 `artifacts/rc-a1598/result.json` SHA-256 `203F46B66FE631E8051475EE9C406A6D58459D435F4035D4A371AE51928EA511`。候选提交 `9aacebc109fa210ae8af628d602ddc772dc7b336`。离线冻结安装退出码1：417个锁定包中本地缓存缺少`@electric-sql/pglite@0.4.3`，414个复用、0个下载；部分依赖链接保留在本批隔离工作树。锁文件哈希保持`86e91e2dc3ddc7a2b69d7b980a06dbe0db78a549`。构建、生成、编译、迁移、测试均NOT_RUN；未启动数据库，55437无监听。按合同停止，未联网补包。A1.599用新合同只修复该锁定缓存项后继续。

## A1.597 家长通知服务数据库集成补验收（FAIL，2026-11-20）

合同 `artifacts/rc-a1597/contract.md` SHA-256 `9C89F04B4189F2A44137B010AA94D0C977A9B3B1D9FD54212EE9E7DCBE2D24F2`；失败结果 `artifacts/rc-a1597/result.json` SHA-256 `4044FA66E07B40AA53C0A9F67F58FED297BD8033D6B726E6E5005534532BE478`。固定候选/部署提交 `9aacebc109fa210ae8af628d602ddc772dc7b336`。API编译退出码1：隔离客户端未暴露schema已有的三个Prisma模型，工作树缺失`@student-care/contracts`、`@student-care/validation`链接及`zod`，并产生级联类型错误。按合同在编译失败处停止；集成测试和迁移均NOT_RUN，未启动数据库，55437无监听，临时库目录不存在。没有产品缺陷证据；未改产品源码。保留该批工作树与部分编译输出，不重跑；改由A1.598使用全新离线冻结依赖和Prisma生成环境处理。

## A1.596 家长学习摘要与监督设置验收（PASS，2026-11-20）

合同 `artifacts/rc-a1596/contract.md` SHA-256 `28933B718FE5EF853FDBECAFD7AEFD2AC7F23E94218313C04B40D22A8D0CAF7A`；结果回执 SHA-256 `234DB47485F4A5F1A37AB5B8C4926C9A5E7EECA76A06D7C14F2D5C366D4D0CBC`。在已部署提交 `9aacebc109fa210ae8af628d602ddc772dc7b336` 上用虚构家长和回环Mock API完成验收。单测3/3、浏览器流程1/1通过：摘要只显示已审核关系内容；页面实点关闭监督并保存10分钟和提示层级2，回读值正确；联系教师只记本机意向；320/390/1365视口无横向溢出；HttpOnly会话、无浏览器存储/页面异常/失败响应/外网请求。桌面截图 `artifacts/rc-a1596/run/screenshots/parent-learning-desktop.png` SHA-256 `4B2F8905C29264F9491F062F516EA7A7F078EE47B5A1AF937AAEBE3093EB313B` 已目视复核。测试源文件动态导入编译后 `.js`，所以复用同提交且源哈希匹配的A1.588已编译单测；直接TS运行、`pnpm exec`因依赖junction的安全拒绝和不可用的编译器路径均留痕，未安装/修改依赖。初次误用A1.595运行后构建副本发现6个新增月报缓存文件，保留未删且未用于验证；本批使用原始A1.588构建复制件。产品源未变，功能已包含在已部署版本中，不重复推送/部署；小程序1.0.3保持审核中且未修改。该本机合成验收不替代全站、线上账号或小程序功能验收。

## A1.595 家长成长月报流程验收（PASS）

按负责人2026-11-20安排，在A1.594公开餐单验收后继续按计划验收家长成长月报。合同 SHA-256 `22500DA47AAB20F3E338D6F5A406866BECB1B8C864C26F2D484C0901388AE0A4`；结果回执 `artifacts/rc-a1595/result.json` SHA-256 `4A9C95E4EB41C8DECD068DBA0C4A02B1CF463426DA16007F17DD14E0AC459A53`。候选与部署均为 `9aacebc109fa210ae8af628d602ddc772dc7b336`，A1.588同提交生产构建PASS，相关源与测试哈希匹配。家长月报客户端单测7/7和邀请浏览器流程1/1通过；确认已审核关系月报、切换孩子清旧数据、知悉后读回、320/390/1365视口、HttpOnly会话、无浏览器Bearer/存储、无页面异常/失败/外网请求。截图 `artifacts/rc-a1595/run/screenshots/parent-monthly-desktop.png` 已目视复核。产品源码未变，功能已在现网，不空推送/部署；Mini 1.0.3审核状态不变。下一项按顺序为家长学习摘要与监督流程验收。

## A1.594 公开餐单页面验收（当前）

按负责人2026-11-20安排，网站功能逐项验收后再处理下一项，小程序按阶段发布。本批只读验收已部署公开餐单页，不创建或修改任何餐单。合同 `artifacts/rc-a1594/contract.md` SHA-256 `8F4D2CAA9B4DA4D731624B2B8C362BC86D4083DDBA9B9E5C244FF16B89E12BEB`；结果回执 `artifacts/rc-a1594/result.json` SHA-256 `749C642EE9C8A3A667F7B38426E3C0F42F3D4654A62CC57251DB0E8C795965B1`。A1.587同提交15项矩阵PASS且源码匹配，网页E2E PASS/exit 0并包含公开访客餐单测试；餐单客户端单测2/2通过。匿名 `/visitor` 返回HTTP 200，餐单区块存在且无测试数据标记。候选与部署提交均为 `9aacebc109fa210ae8af628d602ddc772dc7b336`，餐单相关产品源码无差异，不空推送或重部署。Mini 1.0.3保持审核中且不改。下一项按项目顺序为家长成长记录/成长月报功能验收。

## A1.593 家长通知浏览器流程验收（PASS，后端集成补测未运行）

候选与部署提交均为 `9aacebc109fa210ae8af628d602ddc772dc7b336`，产品源码未变。新建隔离E2E `artifacts/rc-a1588/parent-fees/tests/e2e/user-web-next-parent-notices.spec.mjs` SHA-256 `BD6AD74A98F273F9385BAB81B8B9725A64F0403CA6549AE7B71D721A7342178B`；家长登录、通知阅读后确认、刷新保留回执、320/390/1365视口、HttpOnly会话、不使用浏览器存储或Bearer、无外网/页面异常/通知请求失败，浏览器流程1/1通过。通知UI与客户端单测8/8通过；无Cookie公网 `/web/parent/home` 返回200且不含本批虚构通知ID、正文、标题或登录信息。回执 `artifacts/rc-a1593/result.json` SHA-256 `2B5065AF503932E5E98EA2A1508490E1D45279576A613C9501C76578D63189A6`。合成共享服务集成用例因隔离候选缺 `apps/api/dist` 和API workspace依赖未运行；按合同不生成构建物、不安装依赖。未修改产品代码，不需要重复推送/部署。Mini 1.0.3审核状态不变。

## A1.592 家长与员工请假流程验收（当前）

按负责人2026-11-20安排，逐项验收网站功能；小程序按完成阶段推进。本批验收已部署网页的请假申请、员工退回与审核、家长确认/重提/撤回。合同 `artifacts/rc-a1592/contract.md` SHA-256 `954B3717C23E14148963AE372D298744F2006FBB09E1FFE5692C714484617476`；回执 `artifacts/rc-a1592/result.json` SHA-256 `EBC636F2EC6E150F0FFA9597E6F2FC756876EB372BD56E66D4D223A7CAE9FC96`。相同部署提交的网页E2E含该流程且PASS/exit 0；补跑请假单测15/15通过；匿名公网页面HTTP 200，无合成申请或身份泄露。代码未变，功能已在现网，不需空推送/部署；未产生新截图/构建/Mini产物。

## A1.591 家长接送网页流程验收（当前）

按负责人2026-11-20安排，网站功能逐项验收后再推进；小程序按已完成阶段发布。本批只验收已部署提交中的家长接送网页，不修改源码、不操作线上账号或业务数据。合同 `artifacts/rc-a1591/contract.md` SHA-256 `D1EDF806B0358B1CD128FB635F7A174EB7A83E8A23FBE90DE0678210BED94F66`；写集限本计划、活动计划、合同与最小回执。使用本机合成数据。

开始前已确认候选及部署提交同为 `9aacebc109fa210ae8af628d602ddc772dc7b336`；七个接送页面/API模型/测试相关路径的Git blob与HEAD一致。A1.587相同提交的15阶段回执 `artifacts/rc-a1587r/verified-result.json` 显示 `sourceHashesMatch=true`，`user-web:e2e` 退出码0；包脚本明确包含 `user-web-next-parent-pickup.spec.mjs`。接送单测10/10通过；匿名公网页面HTTP 200，未发现学生、接送人、授权记录、时段或凭证泄露。回执 `artifacts/rc-a1591/result.json` SHA-256 `5D19B6607A1D6E572357AD4BFE80235E4DB03274D4BBCD6851628471448F3208`。无代码差异，功能已在现网，无需空推送/部署。Mini 1.0.3仍处审核中，不修改候选。

## A1.588 家长费用与流水页面验收（功能 PASS；本地临时产物清理受阻）

按负责人本轮明确指令，先逐项验收已部署网站功能，再处理下一项；小程序按阶段发布。当前仅验收家长费用查看：页面只读展示已审核关系内的合成费用单与流水，不接真实收费、支付、退款、协议签署或生产数据。精确初始写集为本计划、`docs/exec-plans/active/project-completion.md`、本批合同及最小结果回执；产品源码与测试文件保持只读。如验收发现产品缺陷，先记录失败证据并在共享计划补充精确源码/测试写集，再执行修复。

验收覆盖：邀请登录和费用资料回读；待审核/无关系及401/403/503时隐藏费用明细并清除旧状态；服务端授权、同源请求、只读无支付写入、账单与流水金额一致、窄屏无横向溢出。仅使用隔离工作树中的虚构数据。原功能已包含于并随 `9aacebc109fa210ae8af628d602ddc772dc7b336` 部署；若本批无源码差异且检查通过，不重复推送/部署，记录已部署版本的验收结果后继续家长端下一项接送流程。小程序1.0.3继续等待微信审核，不改待审候选。

本批合同：`artifacts/rc-a1588/contract.md`，SHA-256 `48446AC0933DE5B87D7390BCE90D12A3850DE906DA009A7F7924A4E6591E85FD`；通过命令、结果和回执哈希写回本节及活动计划。

结果回执 `artifacts/rc-a1588/result.json` SHA-256 `DD3C79057A86B835210DAB96E6609D63552D09285B4AB22AD0821D06FC95DAA1`。锁定依赖安装、定向 TypeScript 编译、费用单测 6/6、隔离 Next 构建、浏览器流程 1/1、公网未登录路由 HTTP 200 且无合成费用数据均 PASS；视觉截图已核对；相关源码哈希与已部署候选一致，清单和 lockfile 未变。功能本身验收 PASS；提交 `9aacebc109fa210ae8af628d602ddc772dc7b336` 已推送并部署，未重复做空推送/部署。API编译和月报混合E2E按合同修订未运行。临时输出清理状态 `BLOCKED_BY_COMMAND_POLICY`：两次本地 `Remove-Item` 调用在执行前被策略拒绝，未删除任何文件；Next构建目录有21个重解析点，均不触碰。准确残留目录见结果回执，仍隔离在 A1.588 工作树且不作为产品或发布产物。

依赖准备：完整离线安装因本机缓存缺少锁定包 `prettier@3.9.6` 失败；限定用户网站、API和管理端后因缺少锁定包 `@nestjs/common@12.0.3` 失败；同一精确锁定范围在线安装下载部分包后，因 `@prisma/studio-core` 与 `@electric-sql/pglite` 请求超时退出码1。锁文件/清单无变化。合同收窄为只离线安装用户网站和其工作区依赖；费用E2E带本机模拟API，API权限沿用A1.587已通过且将核对源码哈希的63项网站回归证据。

2026-11-20 21:27 实际收尾：`9aacebc109fa210ae8af628d602ddc772dc7b336` 已推送到既有发布分支，并在腾讯云切换管理站。线上管理员从用户中心登录后准确回到 `/admin/account`，读取资料成功，注销后原会话返回 401。项目规定的 15 项发布检查通过，其中受影响的 5 项重跑（管理端浏览器 10/10，跨端浏览器 63/63）；另外运行的全仓 lint 仍报告原 API 测试的 2 个未用导入。线上普通试用组实际删除 34 条，3 个试用账号均已失效；保留有防篡改约束的 2 条审计及 11 条依赖。审核组 47 条、共享租户和范围外账号均已核对保留；审核组 3 个角色在公网登录、读取本人资料和退出后旧会话失效均通过。清理后再次打开网站首页、机构介绍及两端账号页，均返回 200 并显示预期内容。发布、数据及浏览器回执分别见 `artifacts/rc-a1587r/verified-result.json`、`artifacts/rc-a1587r/github-readback.json`、`artifacts/rc-a1587-release/admin-hotfix/cutover-result.json`、`artifacts/rc-a1587/deploy/run/trial-group-verify-20261120T132729571Z-result.json`、`artifacts/rc-a1587/deploy/run/trial-group-login-after-1795181260233.json` 和 `artifacts/rc-a1587r/public-after-cleanup.json`。

2026-11-20 微信 1.0.3 提审后，负责人指定先清普通试用组，保留 3 个审核账号和关联演示数据到本次审核结束。线上只读分类识别到两个独立校区，各 47 条合成记录，另有共享租户及 1 个范围外账号。管理站登录修复验证后，从合成试用 API 的启动名单准确移除普通试用组 3 个账号，以免重启时重建。云端只读评估确认普通试用组有 34 条可删除，包括全部 3 条登录凭据；2 条不可更改的监护关系审计及其依赖的 11 条历史记录必须保留。业务数据按锁定后的逐行清单清理，复核审核组登录、已发布机构内容和保留账号。清理脚本和脱敏回执集中在 `artifacts/rc-a1587/deploy/run/`。

2026-11-20 负责人要求“更新线上网站和小程序”。本次同时发布正式机构介绍和已实现的用户中心，替代下方“小程序仅本地”的历史条件。双站安全补丁精确修改 `apps/user-web/package.json`、`apps/admin-web/package.json` 和 `pnpm-lock.yaml`，Next.js 从 16.4.2 升为 16.4.5。只解析必要依赖，旧版本及前批回执保留用于对照。新候选在 `artifacts/rc-a1587-release/` 及对应的四端专属构建输出验证十五项和五个固定端口数据库用例。微信工具复核同一包后上传原 AppID，通过微信审核后发布。网站使用已授权的迁移和部署通道，正式切换之前核实包版本与清单。

## A1.587 用户中心实现、线上合成演示数据清理与网站部署（2026-11-14）

已上线回执：GitHub 远端已读回 `277f1442b2b257d6189825d61e486deda9d4bb6b`。双网站和 API 在既有腾讯云实例已切换，公网机构介绍、账号页面、家长及员工真实合成账号只读查询与注销验证通过。第 37 条迁移成功，一次性迁移角色及临时文件均已移除。微信官方工具已确认上传 1.0.3；正式发布以微信后台结果为准。管理员线上登录及账号页面均能使用，但从账号页发起登录后误落到关系审核页。本次后续修复只修改 `apps/admin-web/src/app/admin/login/login-panel.tsx` 和 `apps/admin-web/test/next-admin-shell-browser.mjs`；为已有的站内安全跳转列表补上准确路径 `/admin/account`，以实际登录复验。只部署受影响的管理网站，不重复迁移和上传小程序。

管理端浏览器补充写集为 `apps/admin-web/test/next-admin-shell-browser.mjs`。同一机构概览在截图前重复导航时会中断已返回 200 的预取脚本，受控慢响应对比确认仅切换视口时脚本能完整读回。截图与网络完整性断言均保留。与用户端启动文案测试共同复验，两端线上产品沿用同一次通过构建的字节。

正式文案回归检查补正：首次完整用户网页 E2E 在当前与固定两种时钟下都看到工作簿正式文案，但 `tests/e2e/user-web-next-startup.spec.mjs` 仍要求显示“访客公开内容暂不可用”。只更新该测试与新内容相冲突的页面断言，保留时钟、合成数据隔离和进程清理断言，重跑受影响的网页端到端套件。微信实点回执已确认同一候选 128 个文件、27 条路由，首页、介绍及返回指纹一致。负责人提供的版本管理截图显示线上 1.0.1、1.0.2 已审核待发布；本批版本号定为 1.0.3。

发布前源文件对齐：本机早期版本遗漏了原远端已发布的多学生选择。为兼顾账号中心和绑定隔离，在当前工作区精确恢复 `apps/user-web/src/app/web/parent/binding/page.page.tsx`、`apps/user-web/src/app/web/parent/binding/parent-binding-panel.tsx`、`apps/user-web/src/pages/parent-consent.ts`、`apps/user-web/src/pages/parent-consent-invite.test.ts` 在已发布提交 `7849eb616e404cb99699246cead42bfa3e6dcc86` 中的内容。四个旧文件原样保存到本批本地工件。工作人员和家长的角色导航按现有端到端断言保留，公开资料仍通过访客访问。旧候选构建在此对齐前已停止；本轮最终提交、证据和状态写回此处。

本次已核实的发布进展（2026-11-20）：最终本地候选 `277f1442b2b257d6189825d61e486deda9d4bb6b` 基于远端 `7849eb616e404cb99699246cead42bfa3e6dcc86`，共29个变更路径。双站冻结锁安装后均读回 Next.js 16.4.5，小程序正式文案4项、恢复的多学生选择及错误处理7项专项测试通过。云端只读检查得到 API 和网关健康 HTTP 200。新编译 API 的236个产品 JS 与原定迁移包逐个匹配。最终矩阵、Linux 包实测及微信同包检查以 `artifacts/rc-a1587-release/` 本轮回执为准。

#### 2026-11-20 用户补充：机构正式文案进入网站

小程序隔离工作树 `artifacts/rc-a1587-gates/mini-copy-wt`。新增 `apps/mini-program-taro/src/public/institution-profile.ts`，修改 `apps/mini-program-taro/src/pages/visitor/home/index.tsx`、`apps/mini-program-taro/src/pages/visitor/institution/index.tsx`、`apps/mini-program-taro/test/visitor-public-info.test.mjs`，通过定向验证并核对改前哈希后同步。

依据负责人提供的 `C:\Users\Administrator\Desktop\同芯学院资料\机构介绍.xlsx`（SHA-256 `DB171F119B27F8C43FDC4787EF2FF1B15FA8D3671E2FC681E240FC9C8A7EEC80`）更新用户网站的首页与机构介绍页。只使用工作簿 C3 的机构介绍、C4 的愿景/理念/使命/价值观；不将员工姓名、个人手机号等联系人资料写入公开页面，不改 API、数据库、Admin Web、Mini、依赖或 lockfile。精确源码/测试写集：MODIFY `apps/user-web/src/app/web/visitor/route-view.tsx`、MODIFY `apps/user-web/src/app/web/visitor/site-header.tsx`、MODIFY `apps/user-web/src/app/layout.page.tsx`、MODIFY `tests/e2e/user-web-next-public-institution.spec.mjs`、MODIFY `tests/e2e/user-web-next-staff-workbench.spec.mjs`（仅将关系审核断言及点击定位限定到 `main` 内实际可见的工作台入口，排除导航栏隐藏的同 href 链接）；计划记录仍仅此文件与 `docs/exec-plans/active/project-completion.md`。首页继续只从接口展示已发布动态；即使动态接口未配置或暂时不可用，仍显示这份经负责人提供的正式机构介绍，不以正式静态文案代替动态发布状态。机构介绍页独立展示正式机构资料，页脚与搜索描述区分机构正式资料和业务演示数据。验收：浏览器实点与断言覆盖首页、机构介绍、企业文化字段和联系人隐私排除；用户网站类型检查、Lint、构建及A1.587最终候选完整矩阵全部PASS后，才沿用既有授权推送/部署。本轮初次续跑矩阵为13/15，API指定数据库集成5/5 PASS；用户网页 E2E 曾因查询到导航栏隐藏的同 href 链接而报关系审核入口不可点击，现已限定到工作台入口并通过定向浏览器回归。构建编译及 TypeScript 阶段通过，但 Next.js 16.4.2 在最终收尾时因官方安全门禁退出 1；官方当前修复版本为 16.4.5。当前 A1.587 写集不含依赖更新，未绕过该门禁；最终完整矩阵尚未重跑。管理网页 Chromium 1223 安装也因下载重定向目标的 TLS 撤销状态无法核验而停止，未禁用证书检查。以上未解决前不部署。新版网站仍需保留错误页/动态数据的隔离规则。

### 当前迁移续做授权与实施（2026-11-14）

负责人明确允许仅为 A1.587 建立或使用一次性迁移身份，执行已审阅迁移后移除。本轮核对原部署脚本并实际读回，确认 PostgreSQL 在既有 Docker 容器 `enhe-trial-pg-a1485` 内，原管理员通道及 `/etc/enhe-trial-a1485/pg/owner.url` 已存在；上一轮只检查宿主机和猜测路径的“没有迁移通道”结论由本轮证据纠正。数据库当前36条成功迁移、0条未完成迁移；容器/卷/集群/system identifier/OID已匹配。

本轮精确新增执行写集限定 `artifacts/rc-a1587/deploy/run/remote-python.mjs`、`container-preflight.py`、`one-shot-migration.py`、`continue-after-migration.py`、对应本地测试与脱敏运行回执，以及两份共享计划。复用固定产品包，不改产品代码、依赖或小程序产物。一次性迁移角色仅继承既有库所有者，在所有者身份下应用准确第37条迁移；补齐三张新表的最小应用DML权限后撤销并删除临时角色和本批临时凭据，长期所有者保留。

本轮证据核查没有找到A1587完整15项矩阵回执，旧“本地门禁通过”摘要不足以替代执行证据，因此在迁移前补跑原矩阵而非放宽标准。新增本地写集：`artifacts/rc-a1587/deploy/run/local-gates.mjs`、`native-postgres.mjs`及其测试/脱敏回执；`artifacts/rc-a1587-gates/run/**`，API `.dist-rc-a1587-gates-api/**`、两网页 `.next-rc-a1587-gates-{user-web,admin-web}/**`、Mini `dist-rc-a1587-gates-mini/**`。复用D盘PostgreSQL16.14新临时库，只监听回环，验证后核对身份并关闭、删除本批专属库目录；不启Docker。Next生成声明结束后恢复原字节，已有产品包及Mini候选不覆盖。GitHub提交身份另从现有远端只读核实。

GitHub只读核对确认现有feature分支HEAD为7849eb616e404cb99699246cead42bfa3e6dcc86；40条原写集中31条逐字节/换行规范化相同，8条Mini差异属于本地only边界，1条网站导航site-header.tsx在远端仍是旧的访客导航。通过当前门禁后仅同步这一条已存在本地的角色导航/账号入口修复，保留固定构建包原清单并记录补充源提交关联；不顺带推送Mini。新增执行验证工具写集仅`verify-online-account.mjs`、其本地测试/脱敏登录读回收据，以及原生Python只读`demo-flow-classify.py`及测试/分类收据。在线验证仅使用既有A1580合成账号登录、读取账号页/API及退出；凭据只在受保护解密管道和内存，日志不包含密码或会话。

原账户浏览器测试截图位置固定为本批`artifacts/rc-a1587/user-web-account/account-parent.png`。本次仅为验证临时允许该精确输出：运行前逐字节备份到`artifacts/rc-a1587-gates/run/prior-account-parent.png`并记SHA；运行后新图另存本轮run/account-parent.png，再恢复原图字节并核对。测试/产品源码不改，旧截图最终保持原样。矩阵首次API测试误给五组固定端口用例注入统一随机库，原失败记录保留；按原矩阵API环境重跑该项并另用五个用例各自指定的回环端口建临时库补测，前三项PASS按输入哈希复用，不降低断言或跳过已发现失败。

2026-11-20继续执行记录：初次续跑在`user-web:e2e`阶段因系统可用内存连续跌破384MiB保护阈值而以`CRITICAL_MEMORY_PRESSURE`停止，退出码125；本地合成数据库已按回执验证关闭，Next声明及原截图均已按原SHA恢复，产品输入未变。根因是本机并发桌面进程导致可用内存不足，不是业务断言失败。门禁runner已按TDD新增断点续跑和回执/日志哈希复用校验（测试9/9通过）；浏览器阶段Node堆上限设为768MiB，其余阶段维持2GiB，384MiB保护阈值不变。仅再允许一次该E2E及后续阶段续跑，旧失败回执保留；新回执为`local-gates-resumed-retry-result.json`。门禁全部PASS前不推送、不执行迁移或部署。

迁移后禁止重启不兼容37条迁移的A1579旧API作为回退。使用独立回环14387端口先验证A1587，成功后切换既有API服务与网站；就绪等待有上限。失败时保留兼容新模式的API并只回退网站，保留明确恢复证据，不伪造36条迁移状态。数据清理沿用已授权范围，但需完成独立行级分类后执行；本轮先完成网站上线。小程序不上传、不发布。

负责人已确认用户中心设计完成，要求实施后推送并部署网站；小程序只改本地，不上传、不提交审核、不发布。负责人另明确授权无需等待微信审核结果即可清理网站与小程序共用的线上演示数据。该授权仅覆盖能够由既有A1.580清单证明为 `SYNTHETIC_ONLY` 的专用试用租户、演示账号与关联记录；先读取并核对在线清单，再按准确对象清理。既有回执列出一个未纳入A1.580合成账号规格的保留账号；该账号及任何身份/数据性质无法证明的记录不得删除。禁止清空数据库或整库重置。

### 本批交付和写集

**API与身份数据**：用户资料由可信 `actor_id` 定位；不接受前端提交 `actor_id`、角色、租户或校区。保留当前邀请账号配置作为首次账号幂等初始化来源，将登录名、归一化登录名、展示名和密码哈希迁入持久账号凭据表；不得覆盖已在持久表中修改的资料/凭据。支持账号资料读取、家长展示名修改、员工/管理员展示名更名申请及管理员同租户审核、用户名修改、密码修改、当前会话退出和本人全部会话撤销。用户名全局忽略大小写唯一。用户名/密码变更须验证当前密码、审计不包含明文密码或会话令牌，并撤销旧会话。角色及成员范围仍只读。

**网站与小程序**：用户网站新增 `/web/account`，管理端在左侧导航增加“我的账号”及 `/admin/account`；小程序增加“我的/账号”页面与家长、员工入口。三端共用服务端账号视图和统一API。小程序只做本地源码、页面测试、类型检查、构建及开发者工具复核，不上传或发布。本批不修改依赖或lockfile。

**本批源码写集（精确路径）**：

- MODIFY `packages/contracts/src/identity.ts`
- MODIFY `apps/api/package.json`
- MODIFY `apps/api/prisma/schema.prisma`
- CREATE `apps/api/prisma/migrations/202611140001_identity_account_center/migration.sql`
- MODIFY `apps/api/src/nest/api-tokens.ts`
- MODIFY `apps/api/src/nest/identity.controller.ts`
- MODIFY `apps/api/src/nest/invite-auth.service.ts`
- CREATE `apps/api/src/nest/invite-account.store.ts`
- MODIFY `apps/api/src/nest/invited-trial-preflight.ts`
- MODIFY `apps/api/src/nest/production-api-options.ts`
- MODIFY `apps/api/src/nest/prisma-invite-session.store.ts`
- CREATE `apps/api/src/nest/prisma-invite-account.store.ts`
- MODIFY `apps/api/test/nest-identity.module.test.ts`
- CREATE `apps/api/test/identity-account-management.test.ts`
- CREATE `apps/api/test/prisma-invite-account.store.test.ts`
- MODIFY `apps/user-web/package.json`
- MODIFY `apps/user-web/src/app/web/visitor/site-header.tsx`
- MODIFY `apps/user-web/src/app/api-local/[...path]/handler.ts`
- MODIFY `apps/user-web/test/api-local-proxy.test.mjs`
- CREATE `apps/user-web/src/app/web/account/page.page.tsx`
- CREATE `apps/user-web/src/app/web/account/account-panel.tsx`
- CREATE `apps/user-web/src/app/web/account/account-panel.module.css`
- CREATE `apps/user-web/test/next-user-web-account-browser.mjs`
- MODIFY `apps/admin-web/src/app/admin-routes.ts`
- MODIFY `apps/admin-web/test/next-admin-shell-browser.mjs` (the actual navigation/browser route matrix must include the account destination)
- MODIFY `apps/admin-web/src/app/api/admin/[...path]/handler.ts`
- MODIFY `apps/admin-web/src/app/api/admin/[...path]/route.js` (pre-existing untracked Next route shim; preserve its prior content and only add PATCH export)
- CREATE `apps/admin-web/src/app/admin/account/page.page.tsx`
- CREATE `apps/admin-web/src/app/admin/account/account-panel.tsx`
- CREATE `apps/admin-web/src/app/admin/account/account-panel.module.css`
- CREATE `apps/admin-web/test/identity-account-proxy.test.mjs`
- MODIFY `apps/mini-program-taro/src/app.config.ts`
- MODIFY `apps/mini-program-taro/src/auth/invite-session.ts`
- MODIFY `apps/mini-program-taro/src/pages/parent/home/index.tsx`
- MODIFY `apps/mini-program-taro/src/pages/staff/workbench/index.tsx`
- MODIFY `apps/mini-program-taro/test/staff-monthly-page.test.mjs` (preserve every existing route assertion and include the new `pages/account/index` route)
- CREATE `apps/mini-program-taro/src/pages/account/index.tsx`
- CREATE `apps/mini-program-taro/src/pages/account/index.css`
- CREATE `apps/mini-program-taro/src/pages/account/index.config.ts`
- CREATE `apps/mini-program-taro/test/account-page.test.mjs`

The only shared plan files are `PLANS.md` and `docs/exec-plans/active/project-completion.md`. Local evidence and one-shot execution helpers will be written only under `artifacts/rc-a1587/`: `baseline.json`, `result.json`, exact verification/cleanup/deploy receipts, `cleanup-online.mjs` with its local safety tests, and the fixed local-only `mini-candidate/` output with manifest/build receipt. Existing modified tracked files in the root worktree are a pre-existing baseline; they are not part of this batch and must not be reverted, staged, or overwritten. Generated Prisma client, builds, and test caches are local outputs, not source write scope. No new dependency, lockfile, public domain, paid resource, production data, or real authentication integration.

### 顺序与门禁

1. Save the current HEAD/branch and targeted existing dirty-path list under `artifacts/rc-a1587/baseline.json`; verify all planned source paths are clean or explicitly preserve the existing content. Add failing account API/proxy/page tests first, then implement the Prisma migration, credential/session service, website account pages and Mini local page. API, both web apps, and Mini must pass the target tests, type checks, lints, production builds and the current-candidate local release matrix. Create the fixed local Mini candidate under `artifacts/rc-a1587/mini-candidate/` with its exact manifest/build receipt; independently verify that same directory in WeChat Developer Tools and do not upload it.
2. Before any online change, use the A1.580 pinned read-only inspection on the current 36-migration API/database and save its result under this batch's receipts. Compare the live synthetic tenant, six listed accounts, four listed students, memberships and all related application/care/notice/meal rows to immutable `artifacts/rc-a1580/accounts-spec.json` (`dataScope=SYNTHETIC_ONLY`, SHA-256 `ED92DAF5DEFAA732D4FFE77E3AA32807360270430450F0B4A670FA45F92F60AA`) and the existing flow receipts. If any target-scoped row is extra or unclassified, preserve it and stop cleanup; preserve the separately documented account. Do not run the A1.580 36-migration verifier after the account-center migration is applied.
3. Deploy prerequisites before cleanup: the new API migration creates persistent account tables and the startup preflight requires every still-configured invite account to have an active user row. Therefore keep the six A1.580 accounts until the API and website candidate has passed local gates, the exact source/target/rollback checks, and deployment health/readback. Deploy only the API and website to the existing Tencent Cloud target, and verify the account page and API against the still-present synthetic accounts. Push only the exact reviewed A1.587 source commit to the existing GitHub branch; never stage or publish the pre-existing dirty worktree baseline.
4. After that readback, clean the exact A1.580 synthetic demo scope using a bounded transaction and a new A1.587 helper pinned to this batch's current migration history: remove only the six listed invite accounts from the configured trial account set, their six users/memberships and four listed students/campuses, plus flow records whose IDs match the A1.580 receipts; preserve the separately documented account, the existing tenant, and unrelated/global data. Require pre-delete row-level inventory to match the allowlist exactly; then record counts and non-secret IDs/hashes, read back zero remaining A1.580 accounts/students/memberships/flow records and verify the website and published Mini no longer expose them. If deployment or row classification fails, retain the demo accounts so the running service remains startable. Do not upload, submit, or release a Mini package; record `MINI_SOURCE=LOCAL_VERIFIED_ONLY`.

### 验收标准

- Parent, staff and institution administrator see the same server-backed account ID, username, display name and current read-only memberships across user web, admin web and Mini.
- Parent display name updates; staff/administrator name changes require an authorized same-tenant review. Historical actor IDs and prior display-name snapshots remain unchanged.
- Case-insensitive duplicate username, invalid username, wrong current password and unauthenticated requests are rejected with no state change. Changed credentials invalidate old sessions, logout-all invalidates sessions across devices, and logout-current clears the local session.
- Forged identity/scope claims cannot edit another user; suspended membership cannot be restored through account center; account audits contain no password/hash/token.
- UI has loading, failure, conflict and success states, accessible labels and usable keyboard/touch controls.
- Online cleanup only passes if the live target exactly matches the synthetic-only allowlist and final readback confirms it empty; otherwise record `BLOCKED` for cleanup and do not broaden deletion.
- API tests, website page/proxy checks, Mini page tests, typecheck/lint/build and the required same-candidate local release matrix pass. The website/API deployment is independently read back as public and healthy. The Mini upload and release state remain unchanged.

### 停止条件

Stop before source edits if the planned clean/dirty baseline or file ownership cannot be reconciled. Stop online deletion if live identities/counts differ from the immutable synthetic allowlist, if the separately preserved account is in the deletion path, or if a transactional scoped cleanup cannot be guaranteed. Stop push/deployment if any applicable local gate fails, the target branch/release identity is ambiguous, or rollback cannot be proven. Two unchanged failures classify as product or infrastructure issue; do not weaken tests or widen scope.

### 2026-11-14 执行回执

GitHub 已推送精确审查提交 `7849eb616e404cb99699246cead42bfa3e6dcc86`。网站/API 本地门禁通过，小程序本地候选已验证但没有上传。A1587 两次远端续跑均以 `ROLLED_BACK / MIGRATION_COMMAND_EXIT` 结束，API 和网站流量开关未切换；当前公网仍为 A1584 网站、A1579 API。数据库只读检查确认目标迁移记录不存在、`invite_auth_accounts`、`identity_security_events`、`user_profile_change_requests` 三表均不存在，没有留下部分结构。数据库版本为 PostgreSQL 16.14；当前应用数据库身份对 `public` 无 `CREATE` 权限，对 `users` 与 `tenants` 无 `REFERENCES` 权限，足以阻止本批建表/外键迁移。迁移命令标准错误曾被丢弃，因此该权限缺失是已确认阻塞项，但不是原始退出的唯一原因证明。证据：`artifacts/rc-a1587/deploy/run/remote-resume-result.json`、`remote-resume-v2-result.json`、`inspect-migration-sql-state-v5-result.json`、`inspect-migration-privileges-v6-result.json`。正在等待负责人决定是否允许仅通过服务器已配置的受保护迁移权限应用这条迁移；未读取或输出凭据。

网站和小程序线上合成演示数据仍保留，未等待或依赖微信审核状态；按本节步骤 4，先完成网站/API部署及健康读回后再按 A1.580 精确清理，失败时保留账号以免影响现有服务。未清空数据库，未改小程序线上版本。

负责人再次明确：网站用户中心需要部署到腾讯云，小程序仅保留本地修改、不上传，线上演示数据清理不依赖微信审核结果。该指令不改变本节“先部署健康读回、后清理”的顺序。应用数据库身份仍缺少迁移所需权限；A1.587迁移执行器只使用现有 `api.env` 并以 `enhe-trial-api` 运行，尚未确认可用的受保护迁移权限。线上流程范围只读探针已执行两次：V1未留下有效结果，V2的持久回执为 `INSPECTION_ERROR / JSONDecodeError`，同时确认远端临时清理无遗留、数据库写入为零；没有得到完整绑定、成长记录、通知和餐单范围读回。依本项目两轮停止规则，不重跑该相同探针。线上演示账号及关联数据未删除、网站/API仍未切换；证据见 `artifacts/rc-a1587/deploy/run/inspect-demo-flow-scope-v1-pending.json`、`inspect-demo-flow-scope-v2-observed.json` 与本批补充状态收据。

2026-11-14 后续复核：A1.580范围计数器成功返回，但发现超出原流程回执ID的额外行：绑定申请4条（仅2条匹配回执ID）、监护关系4条（仅2条链接回执申请）、成长记录4条（仅2条匹配回执ID）；关联修订8条、收据4条、审计12条；通知和餐单计数为0。计数查询限定在A1.580六个合成账号、四个合成学生和指定租户。额外行的账号/学生/创建者级关系尚未完成行级复核，因此不执行线上删除。行级复核脚本两次未取得有效回执；复核发现本地Python包装代码的try/except结构仍不完整，按两轮规则停止重跑并分类为本批只读审计工具缺陷（PRODUCT_ISSUE），不据此推断云端数据损坏。详情见 `artifacts/rc-a1587/deploy/run/inspect-demo-flow-count-scope-v1-observed.json`、`inspect-demo-flow-details-v1-observed.json`、`inspect-demo-flow-details-v2-observed.json` 与 `a1587-final-boundary-2026-11-14.json`（SHA-256 `FAD2AF3CCF2D1B94D4F971F95C4FB8200E02C752C10EF00E57604E06BEB26087`）。只读迁移路径元数据核对未发现受保护迁移配置：服务器只有root拥有的 `api.env`（仅记录元数据、不读内容），没有迁移环境文件、`.pgpass`、本机PostgreSQL OS用户或 `psql`，因此不能安全使用迁移身份；回执 `artifacts/rc-a1587/deploy/run/a1587-migration-path-metadata-2026-11-14.json`（SHA-256 `7E2326AB096FCE33BF26D9543311C9E88388DF2110283754DAAAFF10C2022ABF`）。应用账号中心的迁移仍需通过受保护迁移身份执行；用户已授权部署，但服务器未配置身份，网站/API未切换。小程序仍只在本地。

## A1.586 项目验收续查、用户中心设计与开发产物清理（2026-11-14）

A1.585已完成同账号网站与小程序的关系申请、员工审核、成长记录提交/审核/发布、家长查看/确认跨端闭环；Mini 1.0.2本地门禁15/15、239项测试、类型检查、构建和微信开发者工具实点通过。网站A1584已部署，API为A1579。GitHub普通推送回执记录commit a93e671ddabc9d0b582b2fb5a248fe174e502f4c；推送脚本回执为PASS，随后独立远端读取两次因TLS/远端读取错误未能观测ref，故远端独立复核为PARTIAL。负责人报告1.0.2已提交微信发布审核；本轮没有平台后台回读，审核通过和正式发布均未确认。A1.585结果收据与精简证据索引已补齐：`artifacts/rc-a1585/result.json` SHA-256 `13D869BC7B768C29760BD0590DF10E0EF1D8CA7FDCA08BE37C81FA4BD4C5DF1E`，`artifacts/rc-a1585/evidence-manifest.json` SHA-256 `895A1E2B4BF075A2DC6147ADE1585F57BEC08B9F4F305919FDC2BDEE8C66C54F`。

A1.586管理网页验收第一次运行发现一项过期测试断言：任务分派测试固定要求2026-10，但页面按上海日期生成下一天，当前输出2026-11-15。日期来源逻辑正确且已有注入固定时刻的边界测试；只调整该测试检查日期字段格式，不改产品逻辑。修正断言后管理网页完整测试284/284通过；用户网页测试254/254通过；Mini 239/239为A1.585既有验证。本轮共引用777项已通过测试，其中Mini结果沿用A1.585证据。

本批继续按网页/管理网页/小程序/后端模块逐项核对已有真实流程、页面级测试和发布回执。A1584网页29页仅证明页面可访问、角色入口和导航正确，不能替代每页业务验收；A1585证明绑定、成长记录审核发布与家长确认主闭环通过，不代表费用、接送、请假、通知、餐单、学习、员工任务、管理配置等全部逐条验收。逐项矩阵会标PASS、PARTIAL或NOT_RUN，并引用实际回执，避免把页面打开、单元测试或历史复用说成完整功能验收。

### 用户中心详细设计（设计完成，尚未实现）

目标是在用户网页、机构管理网页及微信小程序提供统一账号入口和统一后端数据，让家长、员工和机构管理员能查看自己的账号、维护允许的资料、安全地退出或修改凭据；三端共用身份ID和API，任何页面不得自行保存一套用户名/角色。建议网页用户端路径为 /web/account，管理端为 /admin/account，小程序新增“我的/账号”入口和账号页面；所有已登录角色可从头像/个人入口直达，访客只看到登录入口。

页面分成四块：
1. 账号资料：展示登录用户名、展示姓名、稳定账号ID、当前角色、机构/校区成员关系与状态。登录名和展示姓名必须使用不同标签；角色、成员关系、tenant/campus范围只读，用户不能在此增删权限或切换租户。
2. 基本资料：家长可编辑个人展示名；员工和机构管理员的机构身份名称由机构维护，用户提交更名申请后由机构管理员确认，避免改名造成操作记录冒名。修改展示名只影响未来新页面及新操作，历史记录保留当时的姓名快照，稳定actor_id不变。
3. 登录与安全：支持修改登录用户名、修改密码、退出当前设备、退出其他设备/全部设备；修改用户名或密码须重新验证当前密码。用户名全局唯一、忽略大小写比较、沿用现有用户名字符规则并明确重复/格式错误；成功后撤销其他会话并要求重新登录，页面显示完成结果。密码输入不回显，接口和日志不保存明文。
4. 账号帮助：当前邀请制没有短信/邮件自助找回能力，因此忘记用户名或密码时提示联系机构管理员重置邀请账号；账号停用/删除不能由用户直接执行，以机构停用或独立隐私请求流程处理，保留法定和审计所需的关联记录。

重要架构现状：当前InviteAuthService将登录用户名、密码哈希和display_name从邀请配置读取；GET /identity/me可读actor_id、display_name和成员关系，POST /identity/logout可退出当前会话，但没有资料修改、用户名修改、密码修改或全部会话撤销API。Prisma User目前没有持久化用户名、展示名和密码凭据字段；InviteAuthSession保存会话哈希和过期时间。因此不能只在前端新增输入框。实施时需先把邀请账号平滑迁移到持久化身份/凭据记录，邀请配置以幂等方式引导初始账号；增加username唯一索引、profile字段、密码重验证、会话批量撤销和身份变更审计。全局登录凭据不接收前端tenant_id；授权继续由服务端trusted actor和membership派生。

建议API：GET /identity/me返回统一账号视图；PATCH /identity/me/profile更新允许的展示名；PATCH /identity/me/username以current_password和new_username改登录名；POST /identity/me/password以current_password和new_password改密码；POST /identity/logout退出当前会话；POST /identity/logout-all撤销本人全部会话。个人账号端点以服务端actor_id定位账号，不允许客户端指定actor_id、role、tenant_id或campus_id；速率限制、统一错误文案、审计事件不得含密码/令牌。

验收至少包括：三端同一账号资料一致；匿名和已退出用户不可读取/修改；修改展示名立即跨端生效但历史记录快照不变；重复用户名（大小写变体）被拒绝且不泄露账户是否存在；错误当前密码不修改任何值；密码修改后旧密码失效、其他会话被撤销；退出当前设备清除本地会话且服务端撤销；退出全部设备在网页和小程序均需重新登录；成员/角色/机构边界不可自助修改；服务中断时不显示虚假成功；键盘/屏幕阅读器可用且小程序布局可点击。实施顺序为API与数据库迁移及安全测试→网页和管理网页用户中心→小程序页面与官方开发者工具验证→同账号三端一致性与完整回归。A1.585的已上传审核候选不可改动；新功能需形成新候选，在当前审核结果明确后再按发布门禁提交新版。

### 清理边界和只读盘点

负责人授权清理开发/验收生成的临时资料。只清理由系统生成、可从源码重建且不承载产品/回退/审核内容的缓存与临时测试副本；保留源码、真实机构照片、许可文件、依赖清单和lockfile、网站/API当前部署回执、Mini 1.0.2待审候选及平台所需的测试账号/最小演示数据。不得删除生产或身份不明的业务记录，不得清空数据库或整个artifacts目录。清理前逐个解析目标绝对路径、核对均在本仓库、确认没有跟踪文件和活动服务；重解析点及其目标一律跳过，普通文件和空目录按精确清单处理。线上用于微信审核的邀请账号及关联演示数据，在审核决定前保留；负责人已选择等待审核结果后再清除，不动任何真实客户数据。

当前盘点确认apps/admin-web、apps/user-web、apps/api、apps/mini-program-taro下172个直系构建/任务输出目录，共149897个普通文件、13349.6 MiB；另有5个独立旧临时/测试目录（合计约11.6 MiB）。这些目录未含Git跟踪文件；根目录和应用目录没有3000—3999监听、没有进程命令行引用候选目录。缓存中发现3237个重解析点，清理器跳过链接本身及其目标，只删除普通文件并移除空目录。A1.585原始临时流程快照、脚本、日志、截图共28个文件已从本地run目录清理；6个简洁的审核/发布/测试收据、候选审计和新建摘要保留。系统临时目录未找到名称精确匹配本项目的临时文件；不会按宽泛`task20`名称批量清理。微信1.0.2待审包、候选审计、网站/API部署记录、推送回执以及线上审核账号和关联合成演示数据保留。

精确本地写集：MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、apps/admin-web/test/task-assignment.test.mjs；CREATE并随后DELETE apps/admin-web/dist/**、apps/user-web/dist/**、apps/user-web/.test-next-unit/**测试输出；CREATE artifacts/rc-a1585/result.json、artifacts/rc-a1585/evidence-manifest.json、artifacts/rc-a1586/cleanup-candidate-manifest.json、artifacts/rc-a1586/cleanup-result.json。DELETE仅限cleanup-candidate-manifest逐条列明的172个应用构建/任务输出目录中的普通文件、5个独立旧临时/测试目录中的普通文件，以及artifacts/rc-a1585/run中明确列出的28个原始临时验证文件；保留列明的发布收据、正式候选及其审计。所有重解析点及链接目标跳过。系统外临时文件、数据库、线上测试账号/合成记录、源码、依赖、lockfile、部署内容、真实照片和微信待审项目不删除不修改。后续账号中心实现需另列精确源码/迁移/测试写集，并按本设计验收。

**A1.586 清理执行回执：** `artifacts/rc-a1586/cleanup-candidate-manifest.json` SHA-256 `5705F8696F2B989C762EFB95AA9B4C45CF4EADFEBBAC371EEF6E18536E3748D5`；执行结果 `artifacts/rc-a1586/cleanup-result.json` SHA-256 `0E368F173CA325DD331A69527BF976EC04F5A57C001E18BB7D2D1A4131046A7B`，状态 `PASS_LOCAL_GENERATED_ARTIFACT_CLEANUP`。按绝对路径清理177个目录及A1.585/run中28个原始临时文件，共删除150810个普通文件、14011272779字节（约13.05 GiB）；D盘可用空间观测从56.94 GiB升至70.24 GiB（增加约13.30 GiB）。清理后清单目录的普通文件残留为0，删除tracked文件数为0；3237个重解析点保留并跳过。已保留待审Mini 1.0.2候选、6份简洁回执、候选审计/索引及线上审核账号/演示数据。A1.585候选目录现为125个文件，而静态审计清单记124；多出的607字节JSON只记录SHA-256 `A4058EEEC387AC71EE5BF480E97620352B880032A072F7096EFC1EF164286909`，未读取内容、未改动候选；审核结束后再核对。三个本机Temp位置没有匹配项目精确前缀的文件，因此未清理系统Temp。A1.586完成本地缓存清理，但全项目功能验收与用户中心实现仍继续。

## A1.585 同账号网站与小程序交叉流程验证（2026-11-14）

交叉实点终态已通过：申请c706dffe-e3fa-45a1-8165-1b2b8095b704已批准；记录7481e1c6-e40d-4ca7-9a2a-be4a071e1d49依次为草稿v1、提交v2、审核v3、发布v4；网页家长打开后Mini显示已查看，Mini确认后网页显示已确认知悉。最终三角色的记录ID、日期、六项内容及发布版本1一致。旧readback家长成长数组使用错误筛选，不能用其空数组证明不可见；已修正并用新回执读回，保留旧证据。发布前不可见证据仅限实际Mini画面未显示学生乙。

修复包在微信官方工具新工程mini-candidate-attempt1实点登录、绑定已通过、刷新、页面返回及同一成长记录已确认均PASS。完整Mini测试239/239、类型检查与生产构建退出0；15项发布矩阵按输入哈希复用12项并本次执行3项，独立证据`run/release-gates.json`为PASS。新包124项最终清单SHA为213E9CE71F69BFC2E4A3A048AD0D91A668AD6189B189004FB698D724C5494205。官方工具生成本机private配置并规范化public config，产品123项未变化，urlCheck=true；未改变全局服务端口。

依既有Owner发布授权，必要修复以1.0.2上传同一AppID并按微信审核后发布；当前正式版状态不由旧回执推断。新增本地精确发布写集：CREATE `artifacts/rc-a1585/publish.git/**`、`artifacts/rc-a1585/publish.index`及`run/publish-source.mjs`、`run/github-prepare.json`、`run/github-push.json`；仅将上述一个产品页和两个测试文件叠加到已实时核实的远端510bd6cf7a8a1282bff7c3a35c865d8ed1794b4b，普通fast-forward推送既有feature分支，不改主树HEAD/index/refs，不创建远端或PR。账号、照片、构建包与内部证据不进入该提交；上传回执和截图只写本批run目录。网页/API未改，不重复部署。

已复现绑定页产品缺陷：页面再次显示不读取状态，成功提交的本地PENDING回执在服务器批准后残留。新增精确修复写集：MODIFY `apps/mini-program-taro/src/pages/parent/binding/index.tsx`；CREATE `apps/mini-program-taro/test/parent-binding-page.test.mjs`、`apps/mini-program-taro/test/helpers/parent-binding-page-harness.mjs`。先运行真实TSX宿主回归红灯，再增加useDidShow与手动刷新、成功读取后清除旧回执、读取/提交互斥；失败保留已知回执。无需API/账号/依赖或配置变更。验证使用交叉操作：小程序家长提交→网页员工审核；网页员工草稿→小程序员工提交→网页独立管理员审核→小程序管理员发布→网页家长查看→小程序家长确认，并读回同一记录和版本。测试草案记录在本批run目录。

修复后18项定向测试PASS，独立审查无阻断；非家长/已退出会话业务GET为0。新增构建写集：CREATE `artifacts/rc-a1585/mini-candidate-attempt1/**`、`artifacts/rc-a1585/run/mini-build-attempt1.log`及现有构建器本批唯一`.mini-trial-*`暂存（构建器按原逻辑清理）。使用现有build-trial.mjs，AppID/HTTPS API/publicReference沿用A1581，不覆盖dist或旧候选。已核对110项旧构建输入，唯一产品差异为绑定页，3张额外素材与A1581一致。

用户明确要求用同一套测试账号验证网站及小程序登录和数据同步，重点家长提交、员工审核、成长记录发布与家长查看，发现问题直接修复。使用既有 `trial.a1580.parent/staff/admin`，仅 A1580 合成试用校区 `a1580000-0000-4000-8000-000000000100`；先只读确认学生乙 `a1580000-0000-4000-8000-000000000122` 的申请/关系以及2026-11-14记录现状，不重置账号、不删除旧数据。学生甲和审核组只读不改。

验证顺序：核对A1584网站和A1581上传候选、账号校区及现状；用实际界面在小程序提交学生乙关系申请、网站员工审核，两端核对同一申请；小程序员工填报并提交2026-11-14成长记录，由独立管理员审核和发布，发布前家长不可见，发布后两端内容一致，家长查看及确认状态两端一致。每次业务写只执行一次，未知结果先只读查询；已有状态则继续而不重复创建。允许由此次测试提交的合成内容经管理员身份显式审核发布，不涉及真实学生。

精确本地写集：MODIFY `PLANS.md`、`docs/exec-plans/active/project-completion.md`；CREATE `artifacts/rc-a1585/{result.json,evidence-manifest.json}` 和 `artifacts/rc-a1585/run/` 中逐项列入evidence-manifest的状态读取、界面验证脚本、脱敏回执、截图。如开发工具需复制工程，仅在 `artifacts/rc-a1585/mini-preview/` 建立逐文件核对的A1581副本并记录工具生成私有配置；旧候选保持不变。业务源码修复须先记录确切文件和失败用例，不改无关源。密码仅由现有DPAPI工具在内存提供，禁止日志/截图包含凭据；不改变工具安全开关、账号权限或公开域名，不安装依赖。读写仅走既有授权的产品UI/API，不直写数据库。本批不因验证自动重发已发布小程序；必要产品修复按已授权发布门禁处理。


## A1.584 部署检查修复与网站上线（2026-11-14）

完成回执：`artifacts/rc-a1584/result.json`。安装器17/17测试、独立复核、本地产品哈希/既有验证证据及12项主机预检PASS；新候选五文件传输哈希一致，部署及持久回执均为DEPLOYED/PUBLIC_VERIFIED。后续只读检查确认网站符号链接指向A1584，新服务、Nginx、原管理端及API均active，A1580仍保留可回退。实际记录公网切换响应为旧307→新200，确认平滑重载期间必须等待已知旧版本消退。

使用现有试用合成账号通过真实Edge浏览器表单分别登录管理员、员工、家长，访问根路径分别到 `/admin/institution`、`/web/staff/workbench`、`/web/parent/home`。29页（管理14、员工8、家长7）访问/角色导航PASS，所有记录到的客户端业务状态READY，页面JS异常0；三张首页截图实际审阅通过。账号仅在受保护解密管道和进程内存中使用，无密码、Cookie或令牌写入回执。未重复业务数据写入、未推送GitHub、未操作小程序上传或发布。匿名访客仍进入访客页，未发布公开内容的真实空状态保持；不把本次导航验证声称为全部业务流程已重跑或负责人已验收。

当前用户明确要求“先确认当前网站状态和部署回执，再解决失败原因，完成这次网站修复上线并验证”。A1583 只读探针已确认公网及符号链接仍为 A1580，A1583 配置、发布目录、服务单元及回执均不存在；安装器在 preflight 的 user-only 18083 端口请求 `/admin/institution` 得404，触发 USER_PAGE_STATUS。管理页在公网443实际为200。A1583未切换，输入及失败证据保持不变。

同一共享计划下准备 A1584：沿用已经完成本地E2E、类型、Lint、生产构建、Linux运行验证的完全相同A1582产品归档。只修部署脚本：用户与管理端探针分开，管理资源检查使用其实际前缀，旧服务核对指向A1580；Nginx reload后仅对已知旧/新版首页过渡状态进行有界等待，保留响应指纹，其他错误仍立即失败。先新增失败测试，再实现和运行全部安装器测试、包哈希/证据自检，确认A1580与新端口后才传输和切换。成功后核验公网页面、资源及三种合成账号的实际首页和导航。

精确本地写集：MODIFY `PLANS.md`、`docs/exec-plans/active/project-completion.md`、A1583 `result.json` 和 `deploy/run-manifest.json`；CREATE `artifacts/rc-a1584/{scope.md,result.json}`、`artifacts/rc-a1584/deploy/{prepare.mjs,install.py,install.test.py,transport.mjs,website.conf,enhe-trial-user-web-a1584.service,manifest.json,build-receipt.json,run-manifest.json,package/user-web-linux-final.tar.gz}`，以及其 `run/` 内逐项登记哈希的测试、只读检查和线上验证脚本/回执。不改产品源码、依赖、lockfile、API、数据库、Mini或Git远端。前一批新增state-probe及回执归入A1583 run清单。

远端写集：全新 `/var/tmp/enhe-web-a1584-input/`、`/opt/enhe-trial/releases/a1584/user-web/`、`/etc/nginx/enhe-release-a1584-user/`、`enhe-trial-user-web-a1584.service`，新上游 `127.0.0.1:18086`，现有网站符号链接与Nginx平滑重载。保留A1580回退；不覆盖A1582/A1583。失败恢复旧站并停止新服务；不改API、数据、认证、证书、DNS或防火墙，不新增资源。既有Owner发布授权和本次明确指令覆盖同范围必要部署，无需重复审批普通修复步骤。


## A1.583 在线根路由差异定点验证与新候选部署（2026-11-13，历史已关闭）

最终状态以 `artifacts/rc-a1583/result.json` 和 `deploy/run/state-probe-result.json` 为准：FAIL_PREFLIGHT_NO_CUTOVER。安装前错误地请求用户服务上的管理页面导致退出，未生成A1583服务/发布目录/回执，也未切换公网；以下“待切换”为当时过程记录。后续修复已由A1.584完成。

### 目标与边界

A1.582 的网站角色首页修复在本地与隔离运行环境通过，但公网切换后的根页面检查未发现两个角色路由标记，已回退至 A1580。只读复核没有确认根因：候选在本机直连及等价代理请求中均带标记；有效检查器请求使用 identity 编码；Nginx 当前仅有一个 www 网站 HTTPS 虚拟主机且无缓存/重写规则。A1582 保持只读、不可覆盖或重试。当前线上仍为 A1580，用户登录后首页问题尚未线上解决。

本批从 A1582 的同一产品代码与构建内容派生全新、不可变 A1583 发布候选，不改业务源码、测试、依赖、lockfile、API、数据库或 Mini。新的安装器在代理检查失败时只记录请求状态、允许的响应头、响应字节数/SHA-256、目标标记布尔值及同刻直连端口结果，不记录 HTML 正文、Cookie、账号或凭据；失败即恢复 A1580 并停止新服务。若本地门禁未全过，不向服务器传输或切换。

### 精确写集

- MODIFY `PLANS.md`
- MODIFY `docs/exec-plans/active/project-completion.md`
- CREATE `artifacts/rc-a1583/contract.md`
- CREATE `artifacts/rc-a1583/baseline.json`
- CREATE `artifacts/rc-a1583/result.json`
- CREATE `artifacts/rc-a1583/deploy/prepare.mjs`
- CREATE `artifacts/rc-a1583/deploy/build-receipt.json`
- CREATE `artifacts/rc-a1583/deploy/manifest.json`
- CREATE `artifacts/rc-a1583/deploy/package/user-web-linux-final.tar.gz`
- CREATE `artifacts/rc-a1583/deploy/install.py`
- CREATE `artifacts/rc-a1583/deploy/install.test.py`
- CREATE `artifacts/rc-a1583/deploy/website.conf`
- CREATE `artifacts/rc-a1583/deploy/enhe-trial-user-web-a1583.service`
- CREATE `artifacts/rc-a1583/deploy/transport.mjs`
- CREATE `artifacts/rc-a1583/deploy/run-manifest.json`
- CREATE all enumerated `artifacts/rc-a1583/deploy/run/**` receipts and logs

### 验证与远端范围

复核 A1582 的五文件业务写集、源快照、归档和构建哈希；新包仅改变候选身份、安装器诊断与运行端口，产品归档字节如无变化则保留同一 SHA，不复制或重建产品源。运行新安装器单元验证、传输自检、Linux 包运行、A1582 页面级 E2E/typecheck/lint/build证据匹配、`git diff --check` 与精确清单复核。只有所有当前发布门禁均 PASS 后，使用既有目标执行一次新候选切换。

远端唯一写入目标为私有输入 `/var/tmp/enhe-web-a1583-input/`、新发布目录 `/opt/enhe-trial/releases/a1583/user-web`、新配置目录 `/etc/nginx/enhe-release-a1583-user`、新服务 `enhe-trial-user-web-a1583.service` 与用户站点上游 `127.0.0.1:18085`。只通过现有站点符号链接将上游从 A1580/18083 切到 A1583/18085，并执行 Nginx 配置检查及 reload。失败自动切回 A1580 并关闭 A1583；不删除任何历史候选，不改 API、数据库、证书、DNS、防火墙或其他站点，不新增付费资源。成功则核验公网根路由标记、访客、登录、绑定页、管理页和全部首屏资源哈希。

### 执行状态

当前状态：A1583候选已建立，产品归档与A1582字节级一致，SHA-256 `1C09D75B2D46D2CF89BA4597ED88A2E580EAAC461584A427230E5EFA2F333B75`。新安装器安全诊断12/12单测、Python语法检查、传输脚本语法/自检、产品包及A1582既有Linux隔离运行、E2E/类型/Lint/构建证据复核均PASS；详见 `artifacts/rc-a1583/deploy/run/local-gates.json`。一次额外本地探针发现A1582构建输出目录的`server.js`哈希与产品归档清单不同，未运行该目录；归档本身与已通过的Linux运行回执哈希完全一致，因此不作为候选归档失败。语法编译生成两个被Git忽略的本机 `__pycache__` 文件，自动文件操作审查拒绝删除；它们仅为本地验证副作用，不在归档或远端传输清单中。线上只读预检12项全部PASS（A1580站点、配置、回执、代码、Nginx/API/管理服务及18085端口）；证据见 `artifacts/rc-a1583/deploy/run/inspect-diagnostic-recheck-result.json`。A1583五个固定文件已传输且哈希全部匹配，证据见 `artifacts/rc-a1583/deploy/run/transfer-result.json`。当前尚未切换；下一步执行一次A1583切换及公网复核，失败自动回退。`WEBSITE_DEPLOY`尚未更新为成功；公网根路由差异仍待A1583回执判定。

## A1.582 已登录角色首页误入访客空状态修复（2026-11-13）

### 问题与范围

负责人反馈：机构管理员、员工和家长登录网站后，首页显示“访客公开内容暂不可用”；机构介绍页也出现相同访客空状态。源码审计确认根路由 `/` 无条件跳转访客首页；家长/员工共用页头、页脚及工作台返回入口也会引向访客路由；多服务登录选择页也沿用访客导航。访客公开 API 没有可公开内容时显示空状态是既有正确行为，不通过伪造内容修饰。管理端为独立应用，默认 `/admin` 进入机构管理，侧栏链接留在 `/admin/*`；管理员会话只随 `/api/admin` 请求发送，故根路由还须通过同源 `/api/admin/me` 识别已登录管理员，再检查员工/家长邀请会话。

本批目标：匿名访客访问根路由仍进入访客首页；已登录管理员、员工和家长访问根路由分别进入管理端机构概览、员工工作台和家长首页；身份服务暂不可用时显示明确状态，不误呈现访客空页面。家长/员工所有服务页面的页头首页、品牌 Logo、页脚 Logo、页头主按钮及服务导航都留在各自角色区域；多服务登录选择页的导航留在账号服务区；家长和员工工作台不再提供“返回访客首页”；访客未发布内容提示与访客导航保持不变。测试覆盖匿名、已登录三种角色及家长/员工各服务页面的共同导航，并保留访客空状态既有断言。

### 精确写集

- MODIFY `apps/user-web/src/app/web/visitor/site-header.tsx`
- MODIFY `apps/user-web/src/app/page.page.tsx`
- MODIFY `apps/user-web/src/app/web/parent/home/page.page.tsx`
- MODIFY `apps/user-web/src/app/web/staff/workbench/page.page.tsx`
- MODIFY `apps/user-web/src/app/web/staff/staff-navigation.tsx`
- MODIFY `tests/e2e/user-web-next-visitor-public.spec.mjs`
- MODIFY `PLANS.md`
- MODIFY `docs/exec-plans/active/project-completion.md`
- CREATE `artifacts/rc-a1582/scope.md`
- CREATE `artifacts/rc-a1582/baseline.json`
- CREATE `artifacts/rc-a1582/result.json`
- CREATE `artifacts/rc-a1582/next.tsconfig.json`
- CREATE `artifacts/rc-a1582/e2e/screenshots/visitor-activity-desktop.png`
- CREATE `artifacts/rc-a1582/e2e/screenshots/visitor-desktop.png`
- CREATE `artifacts/rc-a1582/e2e/screenshots/visitor-mobile.png`
- CREATE ignored build output `apps/user-web/.next-rc-a1582-user-web/`
- CREATE generated `apps/user-web/next-env.d.ts`
- CREATE local typecheck cache `apps/user-web/next.tsconfig.tsbuildinfo`
- CREATE `artifacts/rc-a1582/deploy/source-manifest.json`, `prepare-source.mjs`, `build.mjs`, `pack.py`, `verify-linux.mjs`, `run-linux.sh`, `install.py`, `install.test.py`, `website.conf`, `enhe-trial-user-web-a1582.service`, and `transport.mjs`
- CREATE `artifacts/rc-a1582/deploy/build-receipt.json`, `manifest.json`, `package/user-web-linux-final.tar.gz`, `run-manifest.json`, and the exact source/run paths hashed by these manifests
- Preserve failed pack attempt by renaming only the 20-byte A1.582 file created at `artifacts/rc-a1582/deploy/package/user-web-linux-final.tar.gz` to `artifacts/rc-a1582/deploy/package/pack-failed-attempt-1.tar.gz`; then recreate the exact final archive path after correcting gzip input mode
- Preserve failed pack attempt 2 by renaming only the current incomplete A1.582 archive to `artifacts/rc-a1582/deploy/package/pack-failed-attempt-2.tar.gz`; retry with relative local paths to support Windows long paths
- Preserve failed pack attempt 3 by renaming only the 19,350,311-byte incomplete archive to `artifacts/rc-a1582/deploy/package/pack-failed-attempt-3.tar.gz`; resolve both sides of the portable build-root comparison before retrying
- Preserve failed pack attempt 4 by renaming only the 19,356,074-byte incomplete archive to `artifacts/rc-a1582/deploy/package/pack-failed-attempt-4.tar.gz`; resolve the expected app-root path before comparison
- Preserve failed pack attempt 5 by renaming only the 19,428,737-byte incomplete archive to `artifacts/rc-a1582/deploy/package/pack-failed-attempt-5.tar.gz`; walk deep standalone files from inside their build directory to avoid Windows MAX_PATH
- Preserve failed pack attempt 6 by renaming only the 19,428,737-byte incomplete archive to `artifacts/rc-a1582/deploy/package/pack-failed-attempt-6.tar.gz`; use Windows extended-length paths for deep standalone file metadata and reads
- The first read-only SSH preflight returned UNKNOWN with stderr suppressed and made no remote changes; perform one new read-only diagnostic that emits only per-check PASS/FAIL codes, preserving the UNKNOWN result
- Preserve the first diagnostic with the receipt-check TypeError; the local checker omitted an optional hash argument. Fix that defect and run one separate receipt-preflight readback, keeping both prior results unchanged
- CREATE all candidate source snapshot files and dependency links under `artifacts/rc-a1582/deploy/source/`, exactly enumerated with SHA-256 or target in `source-manifest.json`; only five changed product files overlay A1580
- CREATE all `artifacts/rc-a1582/deploy/run/` files, exactly enumerated with SHA-256 in `run-manifest.json`
- CREATE ignored deployment-candidate build output `artifacts/rc-a1582/deploy/source/apps/user-web/.next-rc-a1582-user-web/`, generated `source/apps/user-web/next-env.d.ts`, and `source/apps/user-web/next.tsconfig.tsbuildinfo`
- CREATE retry-only ignored output `artifacts/rc-a1582/deploy/source/apps/user-web/.next-rc-a1582-user-web-attempt-2/` and `artifacts/rc-a1582/deploy/run/attempt-2/**`; preserve the initial failed build output/log and do not reuse it
- CREATE retry-only ignored output `artifacts/rc-a1582/deploy/source/apps/user-web/.next-rc-a1582-user-web-attempt-3/` and `artifacts/rc-a1582/deploy/run/attempt-3/**`; preserve attempts 1 and 2

Next 的忽略构建缓存仅作为目标测试副作用，不进入交付或 Git 写集；不改 API、账号、数据、依赖、锁文件、Mini 候选或管理端代码，不创建公开访客内容。为修正线上用户网站，按既有 Owner Release Authorization 仅制作本批网页候选并部署到已配置的同一腾讯云目标；候选源必须从已部署A1580快照复制，除以上五个产品文件外不带入工作区差异。沿用旧服务A1580/18083作为回退，不动API、管理端或Mini。新远端范围严格限定为 `/var/tmp/enhe-web-a1582-input/{install.py,manifest.json,website.conf,enhe-trial-user-web-a1582.service,user-web-linux-final.tar.gz}`、新版本 `/opt/enhe-trial/releases/a1582/user-web`、`/etc/nginx/enhe-release-a1582-user/{install.py,manifest.json,website.conf,enhe-trial-user-web-a1582.service,receipt.json,receipt.next.json,website.rollback-link}`、`/etc/systemd/system/enhe-trial-user-web-a1582.service`、其 enable 链接及 `LIVE=/etc/nginx/sites-enabled/enhe-tongxin.com` 原子切换；网站配置只将用户上游从18083切至18084，管理端18082和API保持不变。切换前须做远端身份/链接/端口只读检查、Linux包完整性及隔离运行PASS；失败自动恢复A1580并停止本批新服务。准确输入SHA、回执和回退步骤在首次远端写入前记录并复核。GitHub不推送，Mini包不变；访客未发布内容保持空状态。

验证副作用补记：默认 `.next` 中的旧 Next 类型生成文件引用已不存在的 `route.page.ts`，导致 `next:typecheck` 在应用源检查前失败。为避免覆盖该旧缓存，本批使用独立的 `.next-rc-a1582-user-web` 构建目录并从该目录运行新包回归。先前旧缓存类型检查失败为 `STALE_DEFAULT_NEXT_TYPES`，不是源代码类型错误。

隔离构建第一次仍因项目 `next.tsconfig.json` 同时包含旧 `.next/types` 失败。下一次构建使用本批专用 `artifacts/rc-a1582/next.tsconfig.json`，只纳入源页面与 `.next-rc-a1582-user-web/types`。第一次构建后观测到 Next 生成 `apps/user-web/next-env.d.ts` 指向隔离目录，以及 TypeScript 缓存 `apps/user-web/next.tsconfig.tsbuildinfo`；生成路径写入本批范围，原始文件哈希未在构建前采集，保留现状并记录构建后哈希。

### 执行与验收

先在现有 `tests/e2e/user-web-next-visitor-public.spec.mjs` 增加根路由身份分流与导航回归断言并观察失败，再修导航。匿名访问 `/` 应进入访客首页；已登录家长及员工分别进入自己的首页。至少检查家长首页、学习、绑定、费用、月度、接送、请假页面及员工工作台、关系审核、日报、成长记录、成长审核、请假页面；页头品牌/首页/主按钮与页脚品牌必须分别回到 `/web/parent/home` 或 `/web/staff/workbench`，员工侧栏不得含家长或访客首页。访客 `/visitor`、`/web/visitor/home` 无公开内容时仍显示既有可用性提示。

验证：目标 E2E 在合成本机服务下 PASS；`apps/user-web` typecheck、lint、Next build 与 `git diff --check` PASS。部署候选须在A1580清洁快照叠加上述五文件后重新生产构建、精确差异核对、包审计、Linux隔离运行和只读目标预检全部PASS，才依据已授权的既有目标切换。若任何目标/回退/身份检查不一致，保留当前站点并停止，不新增资源，也不让合成访客数据成为真实公开数据。部署后公网再核对根路径、访客、登录和页面资源；线上账户页面身份行为沿用本批角色E2E证据，不记录账号秘密。

用户报告 Mini 1.0.1 已通过微信审核；本批未访问官方后台复核，故只标记为负责人报告，Mini 正式发布仍未核验。

首次远端写入前复核：只读主机诊断 `PASS_READ_ONLY_PREFLIGHT_DIAGNOSTIC`，身份、A1580活动链接/旧配置/旧服务及回执、Nginx/用户站/管理站/API服务、18083旧用户端口均PASS，18084空闲；诊断无远端写入。Linux隔离验证PASS（5页面、22资源、合成TLS登录/身份/退出）；本地E2E、typecheck、lint、生产构建、包审计均PASS。固定传输清单：`install.py` 18,824 bytes SHA-256 `B4C8808C2177C6874E66AB937A2223304304EB49FFC9B2157D51F7D29DCA6C32`；`website.conf` 2,407 bytes `D190364C5277EDB8784DE59F02D8E55B400ECB93D8C5D3C245FC04FCCCCCCB0E`；`enhe-trial-user-web-a1582.service` 1,055 bytes `F93605EC6FDF1EB542EAF5D7EA765C4234424FDEC41250E55DACDB471F67FA83`；`manifest.json` 1,613,478 bytes `B86544C6906F4C9D5984274A299683D9666FBEA93883884D9C12AD0556034252`；`user-web-linux-final.tar.gz` 20,210,095 bytes `1C09D75B2D46D2CF89BA4597ED88A2E580EAAC461584A427230E5EFA2F333B75`。2026-11-13 已只把这五个文件传至私有 `/var/tmp/enhe-web-a1582-input/`；远端接收器逐文件校验SHA/大小通过，回执 `artifacts/rc-a1582/deploy/run/transfer-result.json` SHA-256 `52501C2DB5656B9409B0D6CD1370F379D2E66F14AF1CA9FE2E3DB637B0B0C4E2`，状态`TRANSFERRED`。切换后安装器公网检查失败`ROLE_HOME_ROUTER_ABSENT`，状态为`RECOVERY_REQUIRED`；独立公网GET也返回HTTP 200且缺少本批根路由标记。随后执行固定安装器的`rollback`，回执 `artifacts/rc-a1582/deploy/run/rollback-result.json` SHA-256 `229CDEB6797F8F4BDE704359E5A879241FADC38A4164398B77094C92DAFD4361`，结果`ROLLED_BACK`；只读读回确认回退状态。A1582服务已停止，A1580/18083已恢复。回退后公网冒烟检查根路径为307→`/visitor`，访客、登录、绑定及管理首页均为200。A1582包保留不覆盖；在定位隔离服务与Nginx公网根页差异前不再部署。

### 当前状态

`ROLE_HOME_ROUTING=LOCAL_PASS`；`GUEST_EMPTY_STATE=EXPECTED_WHEN_UNPUBLISHED`；`ADMIN_NAV_AUDIT=PASS_STATIC_AND_ROOT_ROUTE`；`WEBSITE_FIX_DEPLOY=ROLLED_BACK_PUBLIC_VERIFY_FAILED`；`PUBLIC_PROXY_ROOT_CAUSE=UNCONFIRMED`。

2026-11-13 回退后诊断：检查器源码确认用 Python `http.client` 请求，响应编码为 identity；A1580 线上根路径当前返回307，身份编码，与回退预期一致。候选在本机直连、Nginx转发头直连、等价本机代理及 `Accept-Encoding: identity` 条件下均返回200并包含两个标记；一次显式gzip的早期本机探测因读取原始压缩体误判，已保留并标为无效线索。只读 Nginx 检查确认当前 A1580 活动、候选配置哈希吻合、www 网站 HTTPS 仅一块、无重复主机告警；`nginx -T` 可见全局 gzip 开启，但检查器请求 identity，检查到的指令中无代理缓存或响应重写。Nginx reload 实现为 `nginx -t` 后 `systemctl reload nginx`。这些证据仍未解释曾经的公网200页面为何缺标记；原失败时没有保存响应指纹。完整摘要与各回执 SHA-256 见 `artifacts/rc-a1582/deploy/run/diagnosis-summary.json` 及更新后的 `run-manifest.json`（SHA-256 `A0067592AAC3FF6C78820CAED4268051F943BC0A9BEB9D1E745E2909163103DB`）。本轮只读服务器配置/状态，没有远端写入；未重试或修改 A1582。下一步由全新 A1583 候选在切换失败时同时留存公网响应与直连上游的安全指纹，再自动回滚，解决“问题来源不明”而不牺牲 A1580 服务。
## A1.581 审核账号小程序实点、官方提审与审批后发布（2026-11-13）

最新结果：审核三角色实际登录及完整关系/成长记录流程PASS，独立线上只读9/9 PASS；官方微信开发者工具已从本批固定工程上传1.0.1并显示“代码上传成功”（2026-11-13T11:35:16.9339697Z）。上传前后规范化清单124/124一致，独立审查再次核对PASS，清单SHA为31664633CE66CAEB3C83BF58AFD309AE0F8E4586B97451D41F2F34A9F6342C73。证据artifacts/rc-a1581/upload-result.json及receipts/mini-upload-1.0.1-success.png（SHA 7311A2C8358DA0776735AC3FA0DC2F8889BD1D9C9FB9A04B334E81EA36DAD942）。用户恢复Edge后，电脑操作工具明确拒绝当前微信后台URL，已停止该操作且不绕过；后台版本读回NOT_RUN、审核NOT_SUBMITTED、发布NOT_RELEASED。审核表单草稿及专用账号已准备，仍须在官方后台核对1.0.1、实际隐私声明后提交。以下“将上传”等描述保留为本批执行前记录，以本段和result.json为当前状态。

负责人本轮明确要求继续完成审核账号实际登录和流程验证，通过后提交微信审核，审核通过后正式发布。复用已通过的本地发布矩阵、A1.579 上传及 A1.580 六账号证据，不重新初始化、重置密码或重传未变化的包。Superpowers选择实际UI验证及独立复核；long-horizon-development当前不可读，沿用已批准的等效长期流程和这一套共享计划/证据。

三步：1）核对固定候选与账号，实际登录三个审核角色，验证已发布学生甲及新学生乙的关系/成长记录闭环；2）核对微信目标AppID、版本、账号备注、实际隐私数据流，在官方后台提交一次并回读结果；3）观察平台审批，只有明确审核通过才正式发布并回读线上版本。平台未通过不声称已发布，不绕过安全限制或人工身份验证，不新增付费资源。

当前恢复点：审核家长、员工、管理员三个账号实际Mini登录PASS，学生乙关系申请/批准、成长草稿/提交/独立审核/单独发布/查看/确认全部实际点击PASS（8次合成业务写），学生甲只读保留。独立接口9检查PASS、业务写0，乙终态CONFIRMED/published/ACKNOWLEDGED，甲固定ID及原终态保留。证据ui-flow.json、receipts/mini-parent-acknowledged.png、receipts/readback-2026-11-13T11-29-56.233Z-4eca2976-e440-467c-aee8-2b1535910595.json。返回操作期间窗口AX和前台读取异常，重开同一候选并重置CUA后实际返回工作台PASS，未发现需修正的产品缺陷；未改安全设置、未提审/未发布。

窗口恢复后的身份纠正：实际UI工程路径为artifacts/rc-a1561/run/mini-preview-fixed，仅123/124文件匹配A1.579候选，餐单页JS不同。旧A1.579上传回执虽记成功，却未保存实际工程路径；不能证明已上传1.0.0与固定候选一致，将其“候选身份已确认”结论改为UNKNOWN，保留原始历史回执。必要补救已在当前验证后提审发布授权内：CREATE artifacts/rc-a1581/mini-preview-fixed/**（只从固定清单复制124文件，允许微信工具生成仅该副本的project.private.config.json）、upload-result.json；产品文件不修改。将本批副本实点通过后通过官方UI上传新版本1.0.1，记录实际路径与前后哈希，再仅提审1.0.1，避免误提审旧包。既有主候选及旧测试副本不覆盖；不改全局安全开关。

准确写集：MODIFY PLANS.md、docs/exec-plans/active/project-completion.md；CREATE artifacts/rc-a1581/{scope.md,baseline.json,ui-flow.json,privacy-review.md,review-form.md,platform-status.json,result.json,verify-readback.mjs,verify-readback.test.mjs,receipts/**}。产品源码、已上传包、旧证据、账号配置和加密凭据保持不变。UI业务写仅允许A1.580审核校区a1580000-0000-4000-8000-000000000200、审核三角色、学生乙a1580000-0000-4000-8000-000000000222的新关系申请/审核及2026-11-13成长草稿—提交—独立审核—单独发布—家长阅读确认；学生甲只读。所有数据为合成，未知写结果先独立查询，不重复提交。会话仅在内存/正常客户端受保护存储中，日志不得含密码或令牌。

固定源候选 apps/mini-program-taro/dist-rc-a1562-mini 已由独立只读代理核对124/124文件与A1.579清单一致；源清单 artifacts/rc-a1579/mini/candidate-manifest.json SHA-256 EFB479DB8C5323FBB32ADC8C72D1B278DD10AC94C07AF39E1077ED0AE9920112（不同于A1.562历史清单摘要）。目标wxd504f4d0eba35411「恩禾ENHE AI」，urlCheck=true，26路由；实际上传候选按下方规范化清单固定为1.0.1，旧1.0.0回执只保留历史成功事实。新账号Mini实点及独立线上读回已PASS，尚未提交本批审核或发布。

上传前配置闭合：微信官方工具在本批副本公开project.config.json自动补齐编译/压缩默认字段，SHA从D98D186429805421F7FACF15BA38E6D71FC441CD3DD9EB36C771FD7990F517C2变为76D788015E13ECD490BAF10E145B0A08CE9817856C3E44B7BA55AE1409D7A2BD，旧124/124结论不能直接用于现副本。准确补充本批本地写集仅MODIFY artifacts/rc-a1581/mini-preview-fixed/project.config.json（保留实际实点使用的官方规范化配置，不手工扩大编译或安全设置）；CREATE receipts/candidate-manifest-normalized.json及receipts/config-normalization.json。AppID、根目录、urlCheck=true不变，其余123文件逐一匹配原候选。记录差异及独立复核后固定新清单，上传前后再次核对，任何额外差异停止上传。复用A1.579 release-readiness→A1.562 result/matrix的15/15门禁及本次同副本实点，不为工具元数据重跑未变业务代码全套测试。

规范化清单已落盘并独立审查PASS：receipts/candidate-manifest-normalized.json SHA-256 31664633CE66CAEB3C83BF58AFD309AE0F8E4586B97451D41F2F34A9F6342C73；上传前124项、AppID、目录及urlCheck再次核验PASS。独立复核也确认没有.map/源TS/凭据类意外文件；只允许官方UI从本批明确路径上传1.0.1。

## A1.580 线上合成试用及微信审核账号（2026-11-13）

**当前结果：六账号在线ACTIVE，试用组真实网页9步及独立公网读回11项PASS，审核组完整接口20项PASS。** 本批28行身份与资料、两组各2名学生范围已核对；两组学生甲已有批准关系和已发布、已确认知悉的成长记录，学生乙保留未绑定供试用。实际网页验证含家长提交、员工批准、草稿、提交审核、独立管理员通过、发布前家长不可见、单独发布、家长阅读和确认；非API代替点击。回执 receipts/browser-flow.json SHA 9B2C3D5CE265CE427304F10F702D8EC148DE13BD4E4876A7EA3B1AAAA385DAA7 及 online-trial-audit-2026-11-13T10-45-24.066Z.json。

用户站修复最终部署PASS：web-deploy/run/resume-apply-result.json、resume-readback-* 确认DEPLOYED、switched=true、完整检查连续两次通过；独立公网public-smoke.json的5页面/12资产/6边界PASS。原失败回执是历史，不是当前阻塞。唯一当前本批回退入口为 node artifacts/rc-a1580/web-deploy/run/resume.mjs --rollback，随后 --readback；原站18081保留。Mini产物本轮不变，仍仅上传、未提审/发布；新审核账号Mini界面登录NOT_RUN，接口验证不冒充界面验证。账号使用交付见artifacts/rc-a1580/README.md与show-accounts.cmd，密码只存当前Windows用户DPAPI密文，无明文文档。

GitHub修复同步PASS：精确四文件commit 510bd6cf7a8a1282bff7c3a35c865d8ed1794b4b，父fbfa1a84fe0a8311805a526100e8f9c4b08c4169，tree cbeb7cf6b749af6f7ba3cefda97a3c920ef2a812；普通push至既有yangjing6213-dev/smart-education-platform的feature/phase-1b-task-19-final-delivery-acceptance，独立ls-remote一致。初次过滤环境导致只读前检失败，未调用push；继承已有正常Windows网络/认证上下文并保持私有Git、TLS和固定目标后成功，不重做commit、不force、不新建远端/PR。主树HEAD/index/refs及92个既有tracked差异保持，凭据/本批内部证据/私有照片未上传。证据web-fix.git/{commit-result.json,push-result.json,push-readback-1794567095620.json}。本批账号交付和独立审查PASS，交付不等于负责人已人工验收；后续Mini新账号界面复核和官方审核/发布单独继续，不重复本批账号创建或已验证业务写入。

负责人本轮明确授权：创建机构管理员、员工、虚拟家长测试账号，关联合成数据并验证线上完整流程，同时准备独立小程序审核账号，交付入口及使用方法。该授权覆盖既有合成试用库 enhe_trial_a1485 内本批新增账号/班级/学生/关系/成长记录与必要的邀请配置追加、受控 API 重启及本批业务验证；不接触真实儿童或其他项目数据库，不迁移表结构，不覆盖/删除/重置既有账号或密码，不新增付费资源。网站和API现有A1.579发布结果保留，不重跑已通过矩阵或重上传未变Mini。

Superpowers选择测试驱动与独立审查；本批按跨权限、线上数据及跨会话恢复的长期深度执行。long-horizon-development技能当前不可读，按负责人允许的等效流程继续，沿用本计划及project-completion，不新建治理版本。

三步：1）只读核对现有合成库身份、权限与数据关联，准备幂等追加工具和安全凭据交付；2）本地验证与独立审查后在固定121.4.253.51的既有合成环境开通，配置只追加本批身份，失败恢复原配置；3）网站实际登录、家长申请/员工审核/成长记录草稿—提交—审核—发布—家长查看及微信审核角色验证，交付受限凭据和步骤。所有回执脱敏，不输出密码、会话、数据库连接串或私钥。

本地精确写集：CREATE artifacts/rc-a1580/{scope.md,baseline.json,accounts-spec.json,provision.mjs,provision.test.mjs,provision-local.mjs,transport.mjs,host.py,host.test.py,credentials.ps1,credentials.test.ps1,credentials.dpapi.json,show-accounts.ps1,verify-online.mjs,verify-online.test.mjs,verify-browser.mjs,README.md,receipts/**,local-test/**}；MODIFY PLANS.md、docs/exec-plans/active/project-completion.md。本批账号密码仅存Windows当前用户DPAPI加密的credentials.dpapi.json（匹配既有Git忽略规则），不进入源码、普通文档或日志。云端准确配置及新增数据标识在核对后、本批首次变更前补记。产品源码、依赖和lockfile当前不在写集；若发现必要缺陷，先明确最小写集再修复，不削弱权限或测试。

实施准确补记：既有Windows PowerShell 5.1拒绝.ps1脚本执行，未改执行策略；凭据工具改用已安装Python3.12.14的ctypes DPAPI和tkinter。CREATE credentials.py、credentials.test.py、show-accounts.py、show-accounts.cmd、pins.json（均位于artifacts/rc-a1580）；删除仅本批新建且未成功运行的credentials.test.ps1，不创建其余PS脚本。远端--inspect仅内存读取和脱敏报告；--apply限 /var/lib/enhe-trial-a1485/onboarding-a1580/{host.py,provision.mjs,spec.json,receipt.json,invite.env.before,invite.env.after} 及本批receipt临时文件，目录0700、文件0600；只追加替换既有 /var/lib/enhe-trial-a1485/bootstrap/invite.env，重启同一API unit，失败恢复旧配置。无var/tmp传输目录。新增数据复用A1485合成tenant，A1580固定UUID前缀两校区、六actor/membership、两classRef、四学生（每组一用于完整验证，一保留未绑定），明确范围见accounts-spec.json。

必要网页修复：只读审计发现家长绑定邀请客户端依赖未部署的consent-policies以及固定student-alpha，与当前Prisma UUID候选不兼容，不能用Mini绕行声称网页链路完成。允许在新建隔离 artifacts/rc-a1580/{web-fix.git/**,web-fix/**} 从已发布fbfa1a84fe0a8311805a526100e8f9c4b08c4169检出固定源码（旧对象库仅只读），产品仅MODIFY apps/user-web/src/pages/parent-consent.ts、apps/user-web/src/pages/parent-consent-invite.test.ts、apps/user-web/src/app/web/parent/binding/parent-binding-panel.tsx、apps/user-web/src/app/web/parent/binding/page.page.tsx。采用真实UUID、显式多学生选择；仅独立consent接口404显示不可用，401/403/异常仍失败，不伪造权限、不吞其他错误。允许该隔离副本必要构建输出 .next/**、next-env.d.ts、*.tsbuildinfo 及复用依赖链接；不改主树产品文件或依赖/lockfile。修改后目标测试、类型与构建、线上完整流程验证后按既有授权发布修复；准确打包/云端替换范围在动作前补齐。

原子落盘补记：本批远端允许上述onboarding目录内receipt-NN.json、receipt.json.a1580-pending，以及 /var/lib/enhe-trial-a1485/bootstrap/invite.env.a1580-pending；后者仅在核对旧原文未变化后原子替换到原invite.env，失败恢复既有账号配置。正常运行不删除数据库记录。初始化工具与全包部署脚本不重跑。

只读线上核对已PASS：原邀请账号数1、本批数据EMPTY，固定合成库/低权限app角色/精确cluster/36迁移和六表SELECT+INSERT均已核实，本批远端目录不存在、remoteWrites=0。六个独立随机密码已以CurrentUser DPAPI密文保存并回读PASS、Git忽略生效，未输出明文。尚未apply。追加本地执行器 CREATE artifacts/rc-a1580/run-online.mjs（只消费本机密文、内存传递、输出脱敏业务验证回执）；固定公网origin，不重试状态未知的写操作。

用户网页修复构建/部署准确写集：CREATE artifacts/rc-a1580/web-deploy/{build.mjs,pack.py,verify-linux.mjs,run-linux.sh,install.py,install.test.py,transport.mjs,enhe-trial-user-web-a1580.service,website.conf,manifest.json,build-receipt.json,package/**,run/**}，以及隔离web-fix/apps/user-web/.next-rc-a1580-user-web/**、next-env.d.ts。只构建用户站，复用现有依赖及A1.518固定Linux Node/Sharp/许可证；PG验证完成后串行、一个worker、Node最大堆1024MiB，不开Docker、不要求固定4GiB空闲。远端仅新增 /opt/enhe-trial/releases/a1580/user-web/**、/etc/systemd/system/enhe-trial-user-web-a1580.service、/etc/nginx/enhe-release-a1580-user/{website.conf,install.py,receipt.json,receipt-*.json,*.pending,website.rollback-link}及既有sites-enabled/enhe-tongxin.com的本批原子切换临时链接。先仅监听127.0.0.1:18083核验，网站模板只将原4处18081改18083；admin18082/API4321/HTTPS8443/证书不改。通过本地相关检查后按当前完整流程授权发布；失败恢复A1.579原链接并停止本批18083，原18081一直保留。准确传输输入目录、归档摘要及enable链接在安装器定稿后补记。主树HEAD/index、旧工件和原服务不清理。

本批用户站准确传输与启用路径补记：/var/tmp/enhe-web-a1580-input/{install.py,manifest.json,website.conf,enhe-trial-user-web-a1580.service,user-web-linux-final.tar.gz}（本批专用，0700目录）；systemd enable仅新增 /etc/systemd/system/multi-user.target.wants/enhe-trial-user-web-a1580.service。网站归档SHA-256 5D2945340995A5882F00DF70ADA975C73154504F24D59BF753D7EEF6D2DBD387，20,192,407字节，5893项仅user内容；旧Linux运行依赖、授权照片及许可证保留，账号密文/配置不进入包。receipt.next.json只在已列新配置目录内原子落盘。新包必须本地Linux运行检查及安装器测试、独立审查通过再上传。网站源码23项测试、全app类型/格式/Lint及单worker构建已PASS；在线账号及完整流程仍待执行。

安装器独立审查补记：新配置目录 /etc/nginx/enhe-release-a1580-user 还保存本批 manifest.json 与 enhe-trial-user-web-a1580.service 的只读恢复副本，确保回退无需依赖临时上传目录。/var/tmp仅特认root-owned sticky祖先和精确0700本批目录，不放宽其他路径检查；回退在旧链接已换回时仍重新校验并reload再确认旧站。两项审查问题已修复、8边界测试通过，旧站服务仍保留。线上流程验证器使用真实脱敏审核队列，并在最终独立读回强制家长ACKNOWLEDGED；10项测试通过，拒绝将仅UNREAD/READ视为完整流程。

线上账号已完成：本地PG18.6兼容实库及完整两组流程PASS；线上固定PG16身份/36迁移复核PASS，新增28行和6账号，原1账号保留，6登录及会话关闭PASS；trial/review两组公网只读预检PASS，尚未业务写。证据 receipts/apply.json、readback-*及online-*-preflight-*。网站新包上传固定5文件PASS；首次安装在PUBLIC_VERIFY出现USER_ASSET_HASH，回退确认未闭合，持久回执为RECOVERY_REQUIRED（保留新旧服务），不得重跑apply。按本轮必要修复授权，在已列web-deploy/run新建 diagnose-site.mjs，通过既有SSH通道仅内存执行只读元数据及匿名GET，核对LIVE/SWAP、四服务、443/18081/18083页面marker/资产摘要及恢复失败类别；不读日志、密钥或数据库，不降低hash标准。具体恢复动作须基于该诊断再补记录，无新审批循环。

恢复续记：只读 diagnose-site-detail.mjs 已确认 LIVE=A1579、SWAP=A1580，原站恢复验证PASS，新旧四个服务均健康；新18083的页面与资源摘要正确。首次失败为reload异步切换时过早读取旧资源。按本轮必要修复范围，仅CREATE web-deploy/run/{resume.py,resume.test.py,resume.mjs}，云端仅新增 /etc/nginx/enhe-release-a1580-user/{resume.py,resume-receipt.json,resume-receipt.next.json}；核对5893项固定runtime、单元和链接后复用已运行18083，原子交换既有链接，先等待新页面标记，再要求原完整严格检查连续两次PASS。有限等待不降低TLS或hash标准，失败按旧站标记等待恢复；原安装器与失败回执保留，不重复apply、不重新传包或重启健康服务。审核组完整公网接口流程20项PASS、8业务写及会话关闭PASS；试用组保留给实际网页点击验证。

## A1.579 已完成范围发布收尾（2026-11-13，负责人本轮明确批准）

**当前最终执行结果（下列各轮失败/待执行文字保留为过程记录）：GitHub、合成API、新版网站均已完成，Mini新版本已上传但尚未提审/正式发布。** 网站最终安装及远端独立回读 PASS_DEPLOYED_ORIGIN_VERIFIED；公网19项只读检查 PASS_PUBLIC_READBACK，包含 www 首页、访客页、两端登录页、两端JS/CSS、三张授权照片逐字节SHA、匿名401、内部路径404和既有API。网站地址 https://www.enhe-tongxin.com ，管理入口 /admin/login，用户入口 /web/login。证据 artifacts/rc-a1579/deploy-web/{final-activation-result.json,final-readback.json,public-smoke.json}。两新服务已enable，原8501/旧配置保留。最终回退仅使用 /etc/nginx/enhe-release-a1579/final-install.py rollback，旧install/recovery脚本及回执仅作历史，不作为当前回退入口。未执行健康版本回退。

Mini公开AppID wxd504f4d0eba35411，版本1.0.0已由官方UI确认上传成功。2026-11-13负责人报告已登录并提供1.0.0提审表单截图；截图未显示账号身份或成功提交结果。当前电脑操作工具禁止操作该后台网址，已停止自动操作。下一步补齐可用审核测试账号和实际隐私指引，再提交微信审核；现为NOT_SUBMITTED、NOT_RELEASED，不推定平台审核通过。填写草稿及最新状态见 artifacts/rc-a1579/mini/{review-form-draft.md,platform-review-status.json}。无需重做本地15项矩阵或重复上传同一候选。公网本轮仅做匿名只读验收，未重新执行带登录的写入业务流程；原固定候选的本地完整流程证据继续有效。当前仍为合成测试数据范围。

兼容恢复已通过 nginx 配置检查和 reload，但紧随其后的首次连接遭 ConnectionRefusedError，仍在 BACKEND_RELOAD 阶段，已完整 ROLLED_BACK、未切公网。只读 nginx-reload-inspection.json 证实站点 include 正确且 ExecReload 发送异步信号；下一步只修正就绪检测时序，不再改模板或重打包。新增精确远端文件 /var/tmp/enhe-web-a1579-input/final-install.py 及 /etc/nginx/enhe-release-a1579/{final-install.py,final-receipt.json,final-receipt.next.json}；原两轮回执和全部既有文件保留。最终恢复必须先核对两轮均已回退及固定runtime/模板，有限等待严格HTTPS实际响应，达到原标准后才继续；未就绪仍回退并停止，不放宽状态/证书/权限断言。

兼容恢复的远端精确新增：/var/tmp/enhe-web-a1579-input/{recovery-install.py,backend-recovery.conf}；/etc/nginx/enhe-release-a1579/{recovery-install.py,backend-recovery.conf,recovery-receipt.json,recovery-receipt.next.json}。保留原 install.py/backend.conf/receipt.json；只逐项核对既有 web runtime，不重新解包或改产物。复用原已批准内部启用链接（改指向本批新 backend-recovery.conf）、两 website unit、原站原子交换链接及 enable 链接。兼容默认站使用既有 API 证书引用并返回 HTTP 421，目标 SNI/Host 仍强校验；应用 HTTPS/证书/主机名验证不变，8443仍只监听回环。失败恢复原网站链接并关闭本批监听，旧8501/API保留。

网站安装续记：更正传输已 PASS_FIXED_WEB_INPUT_TRANSFER，9 个固定文件远端回读哈希一致。第一次安装在公网切换前 COMMAND_FAILED，持久回执已确认 ROLLED_BACK，原网站链接恢复、8501/API4321正常，新18081/18082/8443均关闭。只读诊断确认 nginx/1.18.0；单项 nginx -t 证实不支持 ssl_reject_handshake。按本轮“制定方案解决问题并完成部署”授权做最小兼容恢复，不升级 Nginx、不重打网站包、不降低 HTTPS 证书校验；复用已解包但仍须逐项核对的固定文件，使用新的兼容内部网关配置和恢复回执，保留原失败记录。微信浏览器操作本轮因工具无法可靠识别当前网址而停止，不换工具绕过；已上传状态不变。

执行进度：GitHub 推送及回读 PASS；合成 API 已切换 A1.579，远端持久回执与公网 TLS/匿名访问边界 PASS（deploy-api/readback.json、public-smoke.json）；固定 124 文件 Mini 已由微信官方开发者工具上传成功，版本 1.0.0，AppID wxd504f4d0eba35411（mini/upload-result.json）。微信平台审核尚未提交，当前后台需要管理员扫码登录，不把上传等同正式发布。

网站首轮传输未启动成功：本地过滤环境下 ssh -V exit255、继承环境 exit0；只读检查 transfer-inspection.json 确认固定远端输入目录不存在。保留原 UNKNOWN 回执，修正 wrapper 为已验证 API 的环境继承方式；仅在该不存在证据成立后使用单独 recovery 回执执行一次更正传输。网站公网尚未切换，不扩展写集或更改安全设置。

GitHub已推送并回读PASS：commit fbfa1a84fe0a8311805a526100e8f9c4b08c4169，tree 38aac0fa1e4ac51c66abe940208bc77bec61543f，既有origin和指定feature分支；回执 artifacts/rc-a1579/git/push-result.json。无force、新远端、PR或主工作树HEAD/index/ref变更。对外源码包含私有素材准备工具，机构实拍不进入公开仓库，源码构建需先注入获授权照片。

API安装文件已传至固定/root incoming且服务器回读哈希PASS；执行器本地14安全自检、10事务测试、完整归档检查及独立审查PASS。网站持久回退程序允许写 /etc/nginx/enhe-release-a1579/install.py；源输入仅本批 /var/tmp/enhe-web-a1579-input/。

总门禁已实际核对PASS：artifacts/rc-a1579/release-readiness.json，验证器git/verify-gates.mjs核对15项矩阵、A1.539后验、同包Mini实点、D106、防泄露候选、新API包和网站包实际摘要。既有2026-11-02条件式发布授权现可用于这些固定候选。本地PASS不等于线上已验收，公网API/网站切换及Mini上传/平台审批分别取证；不再将已解决的历史UNKNOWN或不在候选的清理遗留作为阻塞。新增API临时drop-in路径 /etc/systemd/system/enhe-trial-api-a1485.service.d/a1579-runtime.conf.pending 仅用于完整落盘后原子启用，失败只移除本批文件。

发布实施续记：线上只读盘点 PASS，API仍为A1.485的118运行JS；网站仍反代8501旧站，18081/18082/8443空闲。新API包独立验证PASS（231运行JS、36原迁移，包SHA C4A2E7AB89416EAADF39908F569D65AA9C0CA602BBD6BC7C9FE546C49B2136A1），无需数据库迁移或重新初始化。执行顺序：固定源码候选完成 → API版本对齐并检查 → 两网站持久运行及公网切换 → 固定Mini上传/官方审核。

执行器补齐的远端精确文件：/root/enhe-trial-a1579-incoming/{deploy-api.py,linux-api-current.tar,manifest.json}；/var/lib/enhe-trial-a1485/release-receipts/a1579-api/{pending.json,receipt.json,rollback.json}；网站输入目录 /var/tmp/enhe-web-a1579-input/；Nginx配置目录增加 proxy.inc、website.rollback-link、回退暂存文件和receipt.json；内部启用链接 /etc/nginx/sites-enabled/zz-enhe-web-backend-a1579；systemctl enable只增加两个已列web unit对应的 multi-user.target.wants 链接。网站使用systemd DynamicUser临时低权限身份，不创建外部账号或永久系统账号；各自BindReadOnlyPaths挂载本批hosts，仅两网站进程把api域名解析到127.0.0.1，不改变全机hosts或降低TLS。API网关17条路由规则与当前Mini一致，本批不改API网关。只对新增本批临时/回退对象执行脚本中限定删除，不删除原站或业务数据。

新增本地精确写集 CREATE artifacts/rc-a1579/{git/**,deploy-api/**,deploy-web/**,mini/**}，上述子目录仅保存候选、安装/回退脚本和脱敏回执。Git候选仅增加精简PLANS.md、docs/exec-plans/active/project-completion.md发布摘要、scripts/prepare-private-photos.mjs与docs/operations/private-photos.md素材准备说明；机构实拍仍不进入公开Git仓库，部署包保留已获对客授权照片。主工作树原文件不替换，使用隔离对象库/private index，不修改主HEAD/分支/索引。

后续已授权远端写集限定：新建 /opt/enhe-trial/releases/a1579/{api,web}/，新建 /etc/systemd/system/enhe-trial-api-a1485.service.d/a1579-runtime.conf 仅覆盖运行路径并保持原环境文件；新建两个网站专用 systemd 单元 /etc/systemd/system/enhe-trial-{user,admin}-web-a1579.service；新建 /etc/nginx/enhe-release-a1579/ 固定网站/内网API配置和回退元数据；仅将 /etc/nginx/sites-enabled/enhe-tongxin.com 原子切至新网站配置，原站配置/8501服务/旧API包保持可回退；如Mini新增已验证路由确需，则新建版本化API网关配置后原子切换原API链接。只复用既有证书引用，不读/生成/复制密钥，不读取业务数据库或env内容，不创建账号/付费资源。执行前必须完成脚本及回退审查、输入哈希核对；API/网站切换失败自动回退本批改动并保留故障回执。与原2026-11-02授权共同执行，不要求对同一范围重复批准。

1. 新批只读 API 模板诊断：普通身份若返回 ACCESS_DENIED，仅用既有 sudo -n 对相同固定文件读取大小和摘要；最多两次、有证据的不同权限读取，不修改权限/主机配置。精确范围见 artifacts/rc-a1579/scope.md。
2. 复用已验证矩阵与实点证据，核对固定候选和源树；A1.538 依 A1.574 是不进入候选的本机清理遗留，发布内容阻塞为 NO，不重试其被拒删除。
3. 所有必要门禁 PASS 后连续执行既有目标的提交/推送、网站部署、小程序上传审核；本轮授权与 2026-11-02 发布授权共同适用，普通准备不再逐步审批。平台审批和凭据仍需实际可用。

写集：CREATE artifacts/rc-a1579/{scope.md,probe.py,read-template.mjs,baseline.json,pending.json,diagnostic.json,validation.log,release-readiness.json}；MODIFY PLANS.md、docs/exec-plans/active/project-completion.md。发布阶段新增准确脚本/候选/远端安装路径在动作前续记，不修改历史证据。
API 模板取证已 PASS：普通读取 ACCESS_DENIED；既有 sudo 非交互读取 MATCH，5863 字节、SHA-256 61BBD808F22B625B732D7F5F129F562A4361606E0FCA3FDEA129D1679C005131。仅2次读取，无主机修改。诊断见 artifacts/rc-a1579/diagnostic.json，旧 UNKNOWN 记录保留。

继续闭合实际发布差距：线上业务运行版本尚需核实；本地344 JS含113个测试文件，真正运行231 JS。A1.503 Linux完整包与A1.539已通过矩阵运行产物仅2个JS差异，可复用既有Linux依赖，制作当前完整运行包。A1.539整体后验已由 postchecks.json PASS闭合，不能把旧汇总误报当持续阻塞。

新增准确写集：CREATE artifacts/rc-a1579/{inventory.py,read-inventory.mjs,inventory.json,inventory-pending.json,package/**}。本轮只读主机盘点只读取固定 API unit 的非秘密服务属性、固定 /opt/enhe-trial/releases/a1485/api/apps/api/dist/**/*.js 文件摘要、/etc/nginx/sites-enabled/enhe-tongxin.com 所指同一 /etc/nginx 内站点文件的大小/摘要与非秘密反代和证书路径字段、回环监听占用；不读环境文件、密钥、数据库或日志，不改服务器。后续安装/切换写集另在动作前补齐。当前 RELEASE_READY=NO，等待完整运行版本及最终候选核对。

A1.571 已通过本地候选树复核：A1.537 树完整解析，A1.562 后仅将 4 个批准的 Taro 源路径同步进隔离树 `b97e30825fb0a63a2a56266e4303c95e5e04e122`；1,564 个 blob 均可读，主 Git 状态不变。首轮脚本在输出创建前因状态字段选错停止，修正后通过，回执如下一节。未创建 commit、未推送。A1.538 精确残留仍受本机删除策略阻止，API 模板仍 UNKNOWN，因此所有发布标志保持 NO。

### A1.576 API 网关模板单次只读元数据合同（已被 A1.577 取代；未执行）

- 合同 `artifacts/rc-a1576/contract.md` SHA-256 `E2BD58529E7351B84A166DDE2BCF04D87367F70CCD747CBA8FEC1B3DD4DD767C`。
- A1.575 在本机 wrapper pin 校验阶段失败，SSH 调用 0 次；同批合同禁止重试。A1.576 草案单独界定最多一次、仅对固定 API 网关模板执行 `lstat`，并要求仓库根路径、固定 known_hosts 和 baseline 均先通过本地预检。
- 原草案仅提出 `lstat`，不能取得负责人后来明确授权的文件大小与 SHA-256；故不执行，保留原文件与哈希作为历史。A1.577 是独立的最小内容摘要读取合同。
- 补充本地 candidate object-store 复核：A1.571 原构建器 SHA-256 `DB6F7B6947715F7280697E66BB5C43781F56A6F98BFBA8DF8FF72940EFBF0676` 明确依赖 A1.537 隔离对象库与主对象库 alternates；按该来源重读后，候选 tree `b97e30825fb0a63a2a56266e4303c95e5e04e122` 可解析且 1,564 路径和 4 个 Mini 源路径均在。先前裸 `--git-dir` 检查漏传 alternates，不能视为候选损坏。该 tree 仍未进入当前主对象库，也不是提交或可推送分支。
- 推送候选还需计划文件对齐：A1.571 tree 中 `PLANS.md` blob 为 `eda7ef586d375f379aa66fe8f120130a65a683a3`，当前 tracked `PLANS.md` 清理 blob 为 `87776c400887eeb0367c0ae2e47d40c5a4da5a0a`，二者不同；`docs/exec-plans/active/project-completion.md` 当前为未跟踪文件且不在候选树中。后续重建 push candidate 时须将当前 tracked `PLANS.md` 纳入并单独审查未跟踪活动计划的归属；不得把旧候选直接提交。
- 其他当前证据：A1.569 候选与 A1.539 15项矩阵、A1.540 网站包对齐报告为 PASS；当前 Git checkout 仍无可推送树。`API_TEMPLATE_METADATA=UNKNOWN`，网站、小程序与总发布旗标保持 `NO`。

### A1.577 API 网关模板单次只读大小与摘要取证（PARTIAL：传输 UNKNOWN）

- 合同 `artifacts/rc-a1577/contract.md` SHA-256 `2DC88E39EF249B3B895C1A347809E0BC0AEF23250D6016802070F41BE8A4C2F1`；负责人明确批准为 A1.557 准备新的单文件只读取证。写集仅 `artifacts/rc-a1577/**` 及本计划、活动计划。
- 根因证据：A1.570 的模板探针把文件状态、稳定性、权限和 I/O 等失败都折叠成 `UNKNOWN`，没有安全原因码，故不能判定其 UNKNOWN 的具体分支。A1.577 使用新的一次性探针，只回传固定 reasonCode 与模板字节数/SHA；不运行 A1.557 或 A1.570 旧探针。
- A1.569 原会话句柄丢失、无最终主机回执。用户授权的新演练已由 A1.570 完成，持久回执 `PASS`，A1.569 残留检查 `NONE`；不重复演练。
- A1.538 精确残留删除仍被本机命令策略在 PowerShell 启动前拒绝；最新一次同样未启动或改变目标。按“两轮后停止”规则不更换工具、不绕过，清理继续阻塞。目标不在候选树，不触碰产品/候选内容。
- 基线 SHA-256 `7E1D2096B0EE3D210D269C2411E944ABC4342D5CA46CA573514138946C4C0A1F`；结果 SHA-256 `3A33D943E5C31B5FF9CED176800F12A7B896A03FF54F35563F7C0E74C6C93B32`；验证日志 SHA-256 `C26C50751C52781491EDD3D841A687D96FEE7033652B49B51A1F82AEBA95554D`。
- `node --check`、本地 wrapper 固定输入/响应 schema 自检、基线捕获均 PASS。唯一一次 SSH 调用生成持久回执 `artifacts/rc-a1577/run/template-0174ff34-6057-41f2-96d5-25a5acc0dc13/receipt.json`，SHA-256 `54B1107838FA04E7427CC12707BE2CEFF1909AFD4A0B2A2C8FF1407930C17845`，结果 `UNKNOWN / TRANSPORT_FAILED`；大小与摘要没有取得，不重试。Windows 上 SSH 程序存在，结束后无该目标的存活 SSH 进程；因 stderr 按合同丢弃，无法细分认证、网络、超时或远端启动原因。
- 本机只有 WindowsApps Python 执行别名，无本地 Python 运行时；未安装环境。远端 loader 的 Python 编译与探针执行均因传输 UNKNOWN 而未能确认。
- 只有 `pending.json` 与 `receipt.json` 留在唯一尝试目录；所有合同、源、host-key 和既有结果输入哈希匹配，计划在调用期间未变。A1.570 的合成网站演练仍为 PASS；A1.538 指定删除两次被本机命令策略在 shell 启动前拒绝，不换工具、不重试。
- 当前 API 元数据仍 `UNKNOWN`，网站、小程序及总发布旗标保持 `NO`。本批未写主机、未 push、未部署、未上传、未发布。

### A1.578 API 网关模板单次复核与脱敏传输分类（已执行；UNKNOWN 后按合同停止）

- 本合同 `artifacts/rc-a1578/contract.md` SHA-256 `BD61EC98DBF0D3D3B8FDCAC72C345DBB4543D18C8CA5F9259DD77E9F0BA8B24F`，负责人于 2026-11-13 按 SHA 批准。A1.577 的一次 SSH 调用仍为 `UNKNOWN/TRANSPORT_FAILED`，未重跑。
- 本地复核确认 A1.570 已验证传输脚本使用显式身份选项，而 A1.577 wrapper 未传该选项；这支持“认证配置可能导致传输失败”的假设，但不能证明它是 A1.577 的实际原因。A1.578 按批准合同只在内存解析该身份配置，不保存路径或密钥内容。
- 本地 `node --check` 与 wrapper 离线 pin/schema 自检均 `PASS`。基线 `artifacts/rc-a1578/baseline.json` SHA-256 `B7E2E1A822E8E162E02BA5167C84BFE7783B2F304F99F391672AA31CF766EE01`，修正版基线保留并指向首次离线基线 SHA `D855FD221BB91DA1056C571517524C9AECC9AFE90095E26CE20F4F809221EE14`；修正原因是离线自检发现 loader 顺序断言错误，发生在任何主机调用之前。
- 唯一 SSH 调用回执为 `UNKNOWN/REMOTE_UNKNOWN`，`sshCalls=1`；远端返回了合法 schema，但安全读取探针捕获未细分异常，模板大小和 SHA 均未取得。结果 `artifacts/rc-a1578/result.json` SHA-256 `ECB62459C1D51E885052E174949AE7EED5B7AAFE0D509233F76FEB8E7B8202A9`；验证记录 `artifacts/rc-a1578/validation.log` SHA-256 `8B1190E9DF5E5171E67E0BEBA547FDD15434DB9118BD4659B7B8C6A0566FEC9F`；耐久回执 SHA-256 `1A1F9520BDBE0B5FAE31A0D9E3C453EBC4ECAE4DD2D8E9907FF91D1778EDF4CB`。
- A1.578 的单次调用额度已用完，不重试、不改主机。本批未写主机配置、未 push、未部署、未上传、未发布；`API_TEMPLATE_METADATA=UNKNOWN` 且网站、小程序和总发布旗标继续 `NO`。若要进一步区分远端读取异常，须先制定并批准新的精确只读合同；A1.538 精确目录删除仍保持既有停止状态。

### A1.575 API 网关模板单次只读文件元数据诊断（PARTIAL：本机预检失败，远端未执行）

- 合同 `artifacts/rc-a1575/contract.md` SHA-256 `B2AE0B8BFCB1E6EFED12196CB951EFB9AF51ED7B942815A490BC408E7F79FEF5`；基线 `artifacts/rc-a1575/baseline.json` SHA-256 `DE57341E3ABD268B592625074C143F694BFAD64CD045D81951C3E9ACE1E9EE3F`。
- 封装脚本首次把 `artifacts/rc-a1575/run` 的两级父目录误当成仓库根，固定路径校验在 SSH 启动前失败。待执行回执未生成，确认 SSH 调用 `0` 次，远端 `lstat` 未运行；按合同停止，不重试。
- 仅修正本地脚本根路径并扩展离线自检。`node --check` 与 `--self-check` 通过；本机 Python 解释器不可用，因此 Python 源码未单独在本机编译，远端 loader 未执行。A1.570 旧探针未重跑。
- 探针 `artifacts/rc-a1575/run/stat-probe.py` SHA-256 `CAF3B2DF226F20B739F20129A502E0D36C54D8612317819B7A9EA376B2B1635F`；修正后的 wrapper SHA-256 `F792FD2747ECE4D69BCC7758F6490C661775BE72A4A4AE2EDD9171F2642A988D`；中止记录 `artifacts/rc-a1575/run/pending.json` SHA-256 `DC82650B860B12F2919BB3109E216CDBFF40FB24E6E88221E0BF5518568C7567`；回执 `artifacts/rc-a1575/run/receipt.json` SHA-256 `BF4A7EE27BCB354F5F775D2756A11F0DA238D14648F81C2242B661CCF816A88D`；结果 `artifacts/rc-a1575/result.json` SHA-256 `E6AF86CEB14100EAA64911E37F3D2D5828F1981F6002B0B8E1606C8C629D6759`；验证日志 SHA-256 `EF24040B039F1C865CF722B2EE1060725B7378131214A10A3FDEF163998B9360`。
- A1.538 仍为本机清理遗留、非 A1.571 候选内容；API 模板状态仍 UNKNOWN。分支 `feature/phase-1b-task-19-final-delivery-acceptance`、HEAD `bd0001faa8e2fd7bbabe86e3d778ba24431107e8` 未变，索引干净；本批未触碰产品源码，工作树原有 92 个跟踪修改保留，无 commit。网站、小程序与总发布状态均为 `NO`；无 SSH、推送、部署、上传或发布。下一步需要单独批准一个新的一次性元数据读取批次。

### A1.574 A1.538 残留与固定候选边界核对（PASS：残留不在候选中）

- 合同 `artifacts/rc-a1574/contract.md` SHA-256 `78DF96ABD2A8694997EB04B978332B7BEB9DCB9E402C2E94C76DB5A694930929`；基线 SHA-256 `8B2053E144A46876AB6C5B4370454495A1A694B2FDCB372754B8735292D62CC6`。
- 结果 `artifacts/rc-a1574/result.json` SHA-256 `20C40D5E0C4A90E397C28CF4E940549DED7F413E250E5D163715284B35CB7B47`；验证日志 SHA-256 `9C9564BDBCDF847240829264FFA537D181CAFC7EAFFC605839E04B4FE70E24C7`。
- A1.571 固定树 `b97e30825fb0a63a2a56266e4303c95e5e04e122` 与 manifest `D824B57D86E4138FB28A7C1ADC60CBF856B358B70AD608B21F1BD978F5607244` 核对一致，共 1,564 路径；28 个历史 artifact 仅含 7 个既有审查包 ZIP 与 21 张历史截图。A1.538 精确残留路径在候选中为 0 项，候选根也不存在该目录。
- A1.538 本机临时目录仍存在；没有读取或枚举其内容，也没有再次删除/移动。控制面改为 `A1538_LOCAL_CLEANUP=UNRESOLVED`、`A1538_CANDIDATE_CONTENT_BLOCKER=NO`：它仍是本机清理遗留，但不进入这棵固定候选，因此不构成候选内容泄露或推送内容阻塞。
- 本批无 commit、暂存、网络请求或远端写入。A1.570 API 模板仍 UNKNOWN；这项分类不更改其他门禁，网站、小程序和整体发布仍为 `NO`。

### A1.573 本地 API 生产启动与健康路由映射审计（PASS_LOCAL）

- 合同 `artifacts/rc-a1573/contract.md` SHA-256 `215E09523A37CBA0753AE4AAC502D53FFEA697529347742E4012E308F7BBCD70`；基线 `artifacts/rc-a1573/baseline.json` SHA-256 `DFDA4EAAA4E58CA6FF6CC0BD7A8C5271989DD48118D4820707139A7E826552A0`。
- 结果 `artifacts/rc-a1573/result.json` SHA-256 `F8306E53B1701BBEF73DCFF6916508DDE2E6757573DBBFC3A405C7EA531D3CEF`；验证日志 SHA-256 `F8917C6371F197174367EF362C0F752E6A173E8B590B90F310D6888CF9E16C25`；17 项精确读集 SHA-256 全部与基线一致。
- Nest 生产启动命令为 `start:nest-api -> dist/src/nest/api-main.js`。生产 `ApiModule` 包含 `HealthModule`，控制器映射内部 `GET /health`，启动入口没有设置全局路由前缀；独立 health-only 进程只绑定 `127.0.0.1:4320`。Fastify `server.ts` 是另一条本地/测试入口。
- 决定性证据：`scripts/verify-trial-mini-api.mjs` 对精确公网源 `https://api.enhe-tongxin.com` 明确要求 `/health` 返回 404，并拒绝 `Set-Cookie`、`Authorization` 响应头。故 A1.572 的公网 404 符合项目预期的公开隐藏策略；A1.572 仍按其合同中错误设定的“应返回 200/JSON”记为 PARTIAL，但它没有发现线上故障。本批没有再访问公网。
- 只读审计，无构建、测试、SSH、服务器文件或配置访问；分支、HEAD、索引和产品源文件未改。API 模板元数据仍 UNKNOWN，A1.538 精确残留仍受本机命令策略阻止；发布旗标继续为 `NO`。

### A1.572 公开 API HTTPS 健康页单次只读取证（PARTIAL：合同预期写错，实际 404 符合公开策略）

- 合同 `artifacts/rc-a1572/contract.md` SHA-256 `3FA5CF06ED992293A3346532E888FBF3CDE8D8EE63B3069E3E9DC9DA68456D1B`；基线 `artifacts/rc-a1572/baseline.json` SHA-256 `86BAF15ED59D9A6A6BCF9A48AF1F15BDC18B21CC91546A43137E32114DAF0075`。
- `https://api.enhe-tongxin.com/health` 只请求一次：系统默认 TLS 证书校验通过、未跟随重定向、未发送凭据；HTTP `404`，响应 162 字节，SHA-256 `340c8464c2007ce3f80682e15dfafa4180b641d53c14201b929906b7b0284d87`。响应正文未保存、未输出；没有重试。
- 回执 `artifacts/rc-a1572/run/health-check.json` SHA-256 `606A6974010B0919D6788A7D6341D62E21310BB90E97FB04941693010F5AEAAD`；一次性脚本 `artifacts/rc-a1572/run/health-check.mjs` SHA-256 `3691EB015E134CDBEC5B21C7703933AE181A4FE52C4B3168CBB13022C9BEEAB3`；结果 SHA-256 `AE3733389D0F131BBEEC89EF56EE9E9318B569511C9A8EE4674246A5FCBE9425`；验证日志 SHA-256 `2431FAA1D52C0B50A8BB93CED2D22127B9D03EB27322F59DC7B46F7086955B27`。
- A1.573 后续审计确认：虽然本地 Fastify/Nest 应用内部定义 `/health`，项目试用 API 验证器明确要求公网 `/health` 返回 404 并拒绝认证类响应头。故本次 404 符合预期公开隐藏策略；A1.572 之所以仍记 PARTIAL，是它的合同把 200/JSON 错写为通过条件。没有证据表明线上路由故障。
- 本批无 SSH、服务器文件、日志、数据库或密钥访问，无远端写入。A1.538 精确残留目录删除继续受本机命令策略阻止，未换工具绕过。网站、小程序与总体发布标志继续为 `NO`。A1.573 已完成离线路由策略核对，不再重复此 URL；仍按独立发布门禁继续。
## A1.570（上一批）

## A1.570 发布门禁补证与一次私有主机复核（部分完成，发布仍未就绪）

- 合同 SHA-256 `CFAB89D2F5BC22E8E758BD978E0A9E4D7BD047F7135CB7AC48BA706D8088BE72`；基线 SHA-256 `A13F241FDB113C2D08BEF10C2C1399575685C8F3F60540E8C7D857BDA2FBFF62`。仅写 `artifacts/rc-a1570/**` 与本计划、`docs/exec-plans/active/project-completion.md`；精确 A1.538 删除因本机命令策略在 shell 启动前拒绝而没有执行。
- **精确目录清理：** `artifacts/rc-a1538/run/attempt-c18deb64-d535-4126-8bb2-ebcb9236c4a9/` 预检仍为普通目录（40个文件、37个子目录、0 reparse、254,037字节、0关联进程）。负责人虽已批准该精确目录删除，调用仍在 shell 执行前被本机命令策略拒绝；未删文件、未换工具绕过。回执 `artifacts/rc-a1570/run/a1538-target-delete-attempt.json` SHA-256 `9FE7C790947A393FC5EF7331580E9AA514E45D0ED20CD86C9EF2E76CC96EA460`；该清理门禁未闭合。
- **网关模板只读证据：** 新 A1.570 方法只执行一次；最终回执 `artifacts/rc-a1570/run/template-d71ba2b1-f244-4f34-a0e2-b8c1c2939777/receipt.json` SHA-256 `4AD5D197A5CA66FD8E1FBE9FD2AB5AC701A66FE8579C964A302DF78C97E2B2F5`，结果 `UNKNOWN`，大小和摘要均为空；按合同不重试。未读取模板内容、日志、数据库或凭据。
- **私有网站演练：** 新唯一尝试回执 `artifacts/rc-a1570/run/host-4db23fda-f571-4cee-b7df-30ed916a16ae/receipt.json` SHA-256 `97B5ADE576C5CB1A7BBDFC0E1831A89B20C7B1139A11D8AAFC2BB1537B3AB98E`，`PASS/DONE`。使用固定 A1.540 包（归档 SHA `BE93153DFBBA0385A721356DCEB74126DC819D7733733F55B435D30989D29D71`，manifest SHA `0851A180DD5D1C010DCF169C8B05CC0D167F436C4FFA8B8D399EA76D767BD8E5`）、本机合成 API 夹具和回环监听；展示状态为合成 `PUBLISHED`，21项静态资产逐字节匹配。三个临时服务组、目录和监听均清理，A1.569旧临时残留为 `NONE`。没有公网切换、数据库/业务数据写入、Nginx/DNS/systemd变化。
- **本地验证：** `artifacts/rc-a1570/run/local-rehearsal.json` SHA-256 `4C70C1E109553C64DD7C19868DE4FABE60BDE0962697450A40C07DCEC2133A56`；隔离 Linux 6场景 PASS、结束监听0，阶段 helper 16/16、模板探针3/3、收据2/2，语法和无 SSH framing/pin 检查均通过。结果 `artifacts/rc-a1570/result.json` SHA-256 `359855C9AE45F30E2562A05F37BB7B4DE5921FBA3E15991E3DAC2F4D7D5CB0E1`；验证日志 SHA-256 `73747436C1CFC559B5B34BA2792A6030A9E2D25BC00ABF0D542EB31FEC1BEE5F`。
- **复用门禁与发布状态：** A1.562唯一15项本地发布矩阵 `15/15 PASS` 与 A1.567 D106 小程序原生双击提交 `PASS` 均复用，不重跑；D106 回执 SHA-256 `B0F2AADFA5C4737C919905B8BBA65374BAE2E5C31B37F97AB0DD9AEFA7789E14`。Git 分支 `feature/phase-1b-task-19-final-delivery-acceptance` / HEAD `bd0001faa8e2fd7bbabe86e3d778ba24431107e8` 仍有92个已跟踪修改、0暂存，没有可推送树。网站/小程序/总发布旗标保持 `NO`；未 push、部署、上传或发布。
- A1.569 原始 UNKNOWN 与失败证据完整保留。下一步需在新的授权批次解决 A1.538 精确路径的清理策略阻塞，并另行设计一次性、最小化的 API 模板状态诊断；不得重试 A1.570 已执行的探针或主机演练。

## A1.569 A1.540 网站包回环合成接口复核（本机 PASS；云端尝试结果未知，不重试）

- A1.568 的一次性云端试运行结果为 PARTIAL：合成试用 API 对校区 enhe-trial-a1485 返回空的已发布首页内容；A1.568 不重试。A1.569 使用固定内存夹具，不访问该 API。
- 根因：传输器通过 exec(compile(...), {"__name__":"__main__"}) 在远端装载阶段脚本，未提供 __file__；旧 launch_fixture() 使用 Path(__file__).resolve() 启动子进程，因而在远端装载模式会触发 NameError。此问题在本机模拟远端装载时发现，未连接主机。
- 修复：合成接口改为同一阶段进程内的守护线程，绑定 127.0.0.1:4322；按进程 PID 和监听 inode 验证归属，清理时关闭服务、等待线程退出并核对监听归零。
- 合同 SHA-256 C1FE0B545EEFE62508BDF9AEBE8771280CFBA24581BAD179DB7A5271AF7EEAFF；基线 SHA-256 52FB33D2771A4E3865399900D1BA018ADCA190BE39740FEF8A110BAA8ACBAB5A；结果 artifacts/rc-a1569/result.json SHA-256 74AC8BFF7E22CA35EEAFC1EF110B3CC81C5902D8DA0588B4F85E97A2AA1669D7；验证日志 SHA-256 74081B8DCF3CFFDFFD849FA4B25A7A5A1052007249A5C8D6AAFB5B4B0B05BB0C。
- 本机验证 PASS：TDD 先复现 NameError，修复后 13/13 单元测试、Python 语法、Node 语法和带阶段 SHA 的 transport framing/pin 自检通过。Ubuntu 24.04 隔离演练 6/6 场景分类符合预期；published 场景展示合成卡片、21 个静态资源逐项匹配归档字节，empty/error 回退各18项，drift/truncated/occupied-port 安全拒绝。临时进程、线程、目录及监听全部清理，最终监听器0。演练报告 artifacts/rc-a1569/run/linux-migoxXwd/rehearsal.json SHA-256 B2BAAA9EFC57BFE871516E6F91EBBA8FD439C95093BB996E850E5C32B25D477B。
- 当前候选对齐 PASS：证据 artifacts/rc-a1569/run/current-release-alignment.json SHA-256 BF274BCF27E3985B086993DEC79CDF2BD084F9112CE2CEF0D445D954312DFB5B；输入复核 SHA-256 C412CA22FB2CAD6F10E48555E401110E5C00F55B50446903FB86DCBFDB9139AB；候选比较 SHA-256 B1A16F0C01984E3BB1D58DA8777E826D8270B0AB4F8CAAB5CC74B80F4FFAD3FE。A1.539 的15项命令及补充后检查通过；A1.562 输入无漂移，复用12项并刷新3项 Mini，当前矩阵15/15通过。A1.562 固定小程序候选124文件、26路由、4份许可证，AppID wxd504f4d0eba35411，manifest SHA-256 9C480D595972FB4FC2330126A33FF64AF09FCCDFBF4F7238A701BF6A8F10262D；微信实点9/9步骤通过，回执使用同一manifest。A1.561 与当前候选唯一差异为餐单页公开引用从旧值 a1561-consent-fix 改为 A1.562 合同规定的 enhe-trial-a1485；A1.562 是当前候选。A1.540 网站包 SHA-256 BE93153DFBBA0385A721356DCEB74126DC819D7733733F55B435D30989D29D71，本机发布卡片和21项静态资源检查通过。
- Git 推送候选未就绪：证据 artifacts/rc-a1569/run/current-git-candidate-audit.json SHA-256 3384BB9DEE70669DA17BB6FAFF293F7CA9E32377AFE8090AE19DB578F5FF5054。分支 feature/phase-1b-task-19-final-delivery-acceptance 当前 HEAD bd0001faa8e2fd7bbabe86e3d778ba24431107e8，92个已跟踪修改、0个暂存；A1.537 的 1,488 文件预览树 55023b9e76b244d868af05c8542e7a39a3551d47 不是当前仓库中的 Git tree 对象。未识别出可直接推送的提交；不暂存、不提交、不推送。
- A1.569 主机阶段已启动一次但没有最终回执：attempt host-4QXTiL 仅有 pending.json，SHA-256 D4BE34A810EDBAC6B2AB990512E562F6AECB236545630BEDAFD3F3BB908690F7；receipt.json 不存在，统一执行会话丢失，当前无匹配的本机 Node/SSH 进程。主机执行与清理状态均 UNKNOWN。按合同不得重试，也不做远端追查。结果 artifacts/rc-a1569/run/host-4QXTiL/attempt-outcome.json SHA-256 D338F98C908F042811DC54BBDDE96E235AB416CE3660BD6E73156DF656F7BD04。A1.538 残留目录与 A1.557 UNKNOWN 仍是独立发布门禁；所有发布旗标保持 NO。
- 流程深度为 Lightweight，沿用唯一共享计划；Superpowers 已选择 systematic-debugging 与 TDD。当前 Codex Skills 目录未安装 long-horizon-development；已有 lh-harness 是独立多角色 CLI，不启动第二套流程。

## A1.568 A1.540 当前网站包云端私有试运行（本机隔离 PASS，云端 PARTIAL：合成 API 无已发布内容）

- 当前固定候选为网站 A1.540 Linux 包（255,825,920 bytes，SHA-256 `BE93153DFBBA0385A721356DCEB74126DC819D7733733F55B435D30989D29D71`）及 manifest（2,386,327 bytes，SHA-256 `0851A180DD5D1C010DCF169C8B05CC0D167F436C4FFA8B8D399EA76D767BD8E5`）；Mini 使用已更新的 A1.562 候选，不回退 A1.561。
- 本批只复用 A1.521 的私有 staging 逻辑副本，更新到 A1.540 的归档身份，并先在本机隔离环境复核。负责人当前目标明确授权既有腾讯云实例上的本批临时合成试运行；公网监听、Nginx/DNS/服务变更、业务写入、推送、正式部署和小程序上传均不在本批。
- 目标仅为本机 host `121.4.253.51` 上的非特权临时进程，监听 `127.0.0.1:18081/18082`，只读使用既有合成 API `127.0.0.1:4321` / `enhe-trial-a1485`。A1.557 API 模板探针不重跑，其 `UNKNOWN` 仍为独立门禁；A1.538 旧 attempt 目录清理也仍未闭合。
- **本机复核通过：** `result.json` SHA-256 `56C34E22CBA3CA34B16B75519D2BE39473379A3F947102719CBB457680B760B9`；10/10 helper 单测、Node/Python 语法与 framing/pin 自检通过。Ubuntu 24.04 隔离网络试运行退出0；发布页面、管理入口、匿名401、21项静态资源字节校验均PASS；截断输入、占用端口和内容漂移均按预期拒绝，empty/error 状态按预期分类。6个案例清理通过，临时端口监听0。
- 两次早期本机失败均已查明并修正在本批helper副本：旧manifest SHA误留，以及静态资源映射仍用A1.515构建目录。均未启动云端阶段、未更改A1.521原脚本或既有主机；旧失败日志保留。
- 云端回执（PARTIAL）：一次性私有阶段回执 artifacts/rc-a1568/run/host-kUTQX1/receipt.json SHA-256 0F3F6EB2C901CD998E090397B3EC01D97B41214D5D4E982B9B13048CF28B77E0；API 对 enhe-trial-a1485 返回空的已发布首页内容（publicState=EMPTY），因此未通过网站云端内容门禁。两个 loopback 服务已启动，匿名管理 API 返回401，18个静态资源均匹配候选包；进程组、临时目录与本批监听器全部清理。无业务数据写入、无公网切换；按合同不重试。

## A1.567 D106 固定候选双击提交复核（已完成，本地合成 PASS）

## A1.567 D106 固定候选双击提交复核（已完成，本地合成 PASS）

- 合同 `artifacts/rc-a1567/contract.md` SHA-256 `C22316E63AAEFBE656914AC4F95CB717FDE561BBFDD033612B0AF1EF90BA62E4`；基线 `artifacts/rc-a1567/baseline.json` SHA-256 `D56E04B4D258E9EF1A82BB3D4D06F722BE09E579DC0F966B5E37C41A257721EB`。
- **结果：** `artifacts/rc-a1567/run/result-d106-b785371f-8903-436a-adc8-32a3d1ceac32.json` SHA-256 `B0F2AADFA5C4737C919905B8BBA65374BAE2E5C31B37F97AB0DD9AEFA7789E14`；D106 与功能验证均为 `PASS`，仅合成数据、无远端写入。
- **资源与候选：** 两个间隔样本可用内存为1.79 GiB、1.57 GiB，达到本批1 GiB门槛；Docker保持运行、未退出。固定 A1.562 候选124个文件完整性 `PASS_UNCHANGED`，26条路由，AppID `wxd504f4d0eba35411`，`urlCheck=true`，manifest SHA-256 `9C480D595972FB4FC2330126A33FF64AF09FCCDFBF4F7238A701BF6A8F10262D`。
- **D106结果：** 微信开发者工具实际打开员工健康记录页；新建草稿 POST 一次（201），提交审核 POST 一次（200）。提交请求保持挂起期间再次点击时按钮已禁用，第二次点击未产生额外 POST；页面最终显示“已提交审核”和“待审核”。完成截图 SHA-256：ready `9314ABF11491E259800602913876613E483CC71DBB62830061DAB10D9341C429`、pending `A7723D4DB70B604FA9EFE4927DDAC2360E2E5DF1182B685A1699CC06CD3896F4`、completed `6ADFA8189B16AA525A22213ACADB7FEE271C20B7783B170F4B9029667964652E`，均保存在本批 `run/screenshots/d106-b785371f-8903-436a-adc8-32a3d1ceac32/`。
- **清理与边界：** 页面已返回访客首页；自动化桥接、合成 API fixture、内存会话均清理，监听器与临时端口复核为0。微信开发者工具服务端口按负责人本批授权已恢复关闭；本批未修改产品代码或固定候选，不执行 GitHub 推送、网站部署或小程序上传/发布。`WEBSITE_RELEASE_READY=NO`、`MINI_UPLOAD_READY=NO`、`RELEASE_READY=NO`。

## A1.566 D106 固定候选双击提交复核（因内存不足未启动）

- 合同 `artifacts/rc-a1566/contract.md` SHA-256 `3232DA8320479653F7D6D01A60B64CD1063BB555D91FD746EB707025E2B7E513`；基线 `artifacts/rc-a1566/baseline.json` SHA-256 `BCEFD1B1BA07700C0DFE9042185D853CDA6C5A20FE87973AD86762DB177DD5A0`；结果 `artifacts/rc-a1566/result.json` SHA-256 `8F2FD94308479EF24F9B8FB8BC1379CA43F15CBAA4D2B4CE738EE3FF958315E1`。
- 固定候选 A1.562 124 个文件对照回执 124/124 一致，26 路由、AppID `wxd504f4d0eba35411`、`urlCheck=true`、manifest `9C480D595972FB4FC2330126A33FF64AF09FCCDFBF4F7238A701BF6A8F10262D`；开发者工具显示 `MINI-PREVIEW-FIXED` 访客首页。
- 执行前可用物理内存仅 0.45 GiB，低于本批 1 GiB 停止线；预留端口监听为0。D106=`NOT_RUN`，未开启开发者工具服务端口、未启动合成接口/自动化器、未发业务请求；候选和产品文件未变，所有发布旗标仍为NO。
- 负责人已授权此新批次临时开启服务端口并在结束后关闭；继续前先使用既有“仅在无运行容器时临时退出 Docker、完成后恢复”授权核实容器数并释放内存。不能确认无容器或内存仍低于1 GiB时继续保持停止。

## A1.565 A1.557 网关模板 UNKNOWN 本地证据审查（已完成，本地证据通过但发布门禁未闭合）

- 合同 `artifacts/rc-a1565/contract.md` SHA-256 `3E89A78CDB6F7D2D039AEBFF6DDAC4D3B2A857156BFF9124BF0E7230A70CD0CF`；基线 `artifacts/rc-a1565/baseline.json` SHA-256 `953DE6BDAA5B049F5513DC43C08CD26DE81779BFD5242399AE48FB242C6B4B25`。
- 结果 `artifacts/rc-a1565/result.json` SHA-256 `B9C7BC057E648A8D7298DC36F1902B37E9BD2DA2ED51821C2C7684E4518974F7`；证据索引 `artifacts/rc-a1565/local-evidence-index.json` SHA-256 `7DD989863BA16DE7AB35DB17EEE8C9CE986D2F34B5B38F78FA3C6D7A4D8F3CEE`。
- 证据结论为 `HISTORICAL_ONLY_CURRENT_UNKNOWN`：A1.557 当前回执仍将 `apiTemplate` 标为 `UNKNOWN`，其14/15匹配且无漂移；A1.520 仅本地预检、`liveHostRead=NOT_RUN`；A1.1482 的 Nginx 校验/重载记录不能证明目标模板字节；A1.1518/A1.1519 与 A1.1521 没有目标模板摘要。A1.520 探针代码中的期望 SHA 只是比较目标，不是观测值。
- 未重试 SSH、未连接云端、未读凭据、未改产品文件或发布旗标；结果保持 `WEBSITE_RELEASE_READY=NO`、`MINI_UPLOAD_READY=NO`、`RELEASE_READY=NO`。继续处理 D106 需新一批允许的自动化路径；处理 A1.538 需先解决指定旧目录仍存在的清理边界；A1.557 UNKNOWN 需另行批准非重试的当前主机证据方式。
- A1.564 已确认 A1.538 attempt 目录仍存在；此前被拒绝的删除不重试。A1.563 D106 因微信服务端口关闭而未运行。

## A1.564 A1.538 残留目录只读状态核对（已完成，清理门禁仍未闭合）

- 合同 `artifacts/rc-a1564/contract.md` SHA-256 `8D05BB6961E730CB76A2BCC958835C8862E1E0B37B30FEBBB357C20AD76D3D82`；基线 `artifacts/rc-a1564/baseline.json` SHA-256 `45375C11C6DACCB5D6467B51067DB5500115FDAE06728B2229535B03FB83E523`。
- 只对既有记录中的精确路径 `artifacts/rc-a1538/run/attempt-c18deb64-d535-4126-8bb2-ebcb9236c4a9/` 做非递归存在/属性核对；结果为 `PRESENT_DIRECTORY`、普通目录、非 reparse point。未读取内容、未列举子项、未哈希、未删除或移动。结果 `artifacts/rc-a1564/result.json` SHA-256 `FA1880C7938231D62BFBEA48BAB3AF343F3D1DD4A105E2B3A42909D340BABF12`。
- 该路径仍存在，A1.538 清理门禁没有关闭；此前删除操作曾被策略拒绝，依既有计划不重试。需要负责人决定是否授权删除这个精确路径，或维持阻塞。
- A1.563 因 WeChat CLI 明确要求服务端口开启而保持 `BLOCKED_AUTOMATION_SERVICE_PORT_OFF`，D106 `NOT_RUN`；设置未更改。

## A1.563 D106 固定候选原生重复提交验证（自动化入口受阻）

- 合同 `artifacts/rc-a1563/contract.md` SHA-256 `DE167FECAE63C6AFAE2DEF4A2560BB126DF835B448F6B3D6C17E0CDFED24159F`；基线 `artifacts/rc-a1563/baseline.json` SHA-256 `A1F149DD2F49F39548D2D594922A6F4D2DDCAA34D0C99607B819F7DE4C5A8EFF`。写集仅本批 artifacts 与两份共享计划，不改产品文件。
- 同候选复核 PASS：124 文件、26 路由，AppID `wxd504f4d0eba35411`，`urlCheck=true`，manifest SHA-256 `9C480D595972FB4FC2330126A33FF64AF09FCCDFBF4F7238A701BF6A8F10262D`。窗口 `student-care-trial` 显示访客首页，端口 15415/51868/4317/4318/4319 均无监听，服务端口保持 OFF；可用物理内存 4.91 GiB。
- 本批只验证员工健康事项页在提交请求 pending 时的原生第二次点击是否仍仅产生一条 POST。官方 CLI `auto --auto-port 15415` 明确回报 `IDE service port disabled`；命令退出码虽为 0，但自动化未初始化，端口仍无监听。因此没有启动 fixture、连接 SDK 或执行 UI，D106 仍为 `NOT_RUN`。结果 `artifacts/rc-a1563/result.json` SHA-256 `F039F3FA727FC0E62E1D797C990B278E6B3F1B12EBB06E667EA224931BA9F2C6`；CLI 日志 SHA-256 `C4030E4B3D3B69BAF484436B0C77B834A7F828C9A2DA3E86C8779605DAB4475A`。未修改服务端口设置；候选窗口仍开在访客首页，临时端口均无监听。
- 下一步先处理不依赖微信全局设置的独立发布缺口（A1.538 残留目录现状、A1.557 模板摘要 UNKNOWN）；不得重试 A1.557 原 SSH 探针或重复被策略拒绝的目录清理。D106 只有在获得可用且获准的自动化入口后继续；不会把 CLI 的 exit 0 当作测试通过。
- 发布矩阵和 A1.562 绑定/成长记录实点证据保持复用；发布旗标仍为 `WEBSITE_RELEASE_READY=NO`、`MINI_UPLOAD_READY=NO`、`RELEASE_READY=NO`。

## A1.562 最新候选与发布矩阵对齐（2026-11-11，本机验证完成）

- 当前结果：PASS_LOCAL_MATRIX_AND_MINI_UI。综合回执 artifacts/rc-a1562/result.json，SHA-256 28F37843F29386B6AFCAB3534C3BFE26B2CFE7CD4FE6D8227BF9CB1F771011DB；当前修订合同 SHA-256 AF3CACFC751730B01E1DB901AA314C4E388B37797171DE2B7F0AADA9880A923B。初始基线及其旧合同引用保持原样；服务端口临时例外由负责人明确授权，已还原 OFF。
- 唯一 15 项矩阵通过：A1.539 输入未变的 API/双网页 12 项沿用，Mini 三项使用 A1.562 新结果（类型检查、234/234 测试、正式试用构建，均 exit 0）。汇总 artifacts/rc-a1562/run/matrix-consolidation-20261111.json，SHA-256 E8558834D824494D56915E25CFFB2EF19C930765C6C8A29F77AAB2A010D80B61。A1.540 网站 Linux 包/浏览器证据沿用；未重复构建未变化的候选。
- 当前固定小程序在微信开发者工具中实际验证完成：家长提交关系→员工批准→家长回读；成长记录草稿→提交→另一员工审核→单独发布→家长查看与确认知悉。9 个步骤 PASS、6 次真实原生弹窗点击、27 张截图与 API/数据库断言一致；最终回执 ACKNOWLEDGED。结果 artifacts/rc-a1562/run/result-2ca6c2f5-f08f-4405-9e18-6fcf41ed5192.json，SHA-256 D6DCD35C93F7F6815ACA04197C7A39725C7E4846CC2239EBB0D6B63F9C8AAF55。此前失败尝试仍保留，当前审计 artifacts/rc-a1562/run/ui-automation-mapping-audit.json，SHA-256 7C25C025765601FBE2E9DF1D875CC50A61266D250312CEFD5C83C42967B42CFB。
- 候选未改变：124 文件、26 路由、4 份许可，AppID wxd504f4d0eba35411，urlCheck=true；manifest SHA-256 9C480D595972FB4FC2330126A33FF64AF09FCCDFBF4F7238A701BF6A8F10262D。独立复核验证候选与构建输出逐文件一致、27 张截图哈希一致、4 个产品改动输入未变；本轮未改产品源码。
- 清理：会话 0，临时 PostgreSQL/迁移输入移除，接口、桥接与 SDK 清理；15415/63282/61011/53812/51868/4317/4318/4319 均无监听，设置页两次读回服务端口关闭。fixture 保留 .owner、cleanup.json 和一个空 jiti 目录；删除空目录被自动策略拒绝（blocked by policy），未重试，不把证据根目录写作已删除。收尾回执 artifacts/rc-a1562/run/closure-2ca6c2f5.json，SHA-256 1F09CBAAA7E6D33F9D13A54A9968A480DF3263DF814F50E02B9083FE7A540465。
- 如实记录：流程与清理 PASS 回执写出后 stdin 仍保持终端，随后 Ctrl+C 结束，包装器退出码 1，不能称自然退出 0；存在 pg client.query 并发弃用警告。资源监视 941 个样本、715 NORMAL/226 PAUSE_NEW_HEAVY_SERVICE、无硬停止；启动 fixture 时为 NORMAL，完整覆盖至清理结束，不称全程 NORMAL 或精确每秒。
- 工作流：Superpowers 选用系统排错与独立证据复核；本轮未找到可读的 long-horizon-development Skill，按现行项目规则沿用唯一共享计划进行单批恢复验证，未另起 lh-harness 工作流。
- 发布旗标仍为 WEBSITE_RELEASE_READY=NO、MINI_UPLOAD_READY=NO、RELEASE_READY=NO，未暂存、提交、推送、部署或上传。下一步集中核对剩余独立发布门禁（D106 原生验证、旧源码副本清理状态、网关模板 UNKNOWN）并刷新既有 Git 候选；通过后按已有授权发布，不重复本次未变的绑定/成长记录验证。

## A1.561 最新结果：本机完整流程通过（2026-11-11）

- 状态：PASS_LOCAL_SYNTHETIC_FLOW。微信开发者工具 F 盘 2.02.2609250 Stable 的固定候选 student-care-trial 已完成首页、家长提交关系申请、员工批准、家长回读，以及成长记录草稿→提交审核→另一员工审核→单独发布→家长查看→确认知悉。9 个业务步骤 PASS，6 次原生弹窗由受支持的 sky.click 实际确认；27 张截图、API 和本机数据库结果一致，最终回执 ACKNOWLEDGED。
- 本轮仅修复本批验证工具：发布时应存在 UNREAD 未读回执记录，而非零行；家长卡片数量检查前等待页面显示“待查看”；保留精确数量、身份/绑定/版本与读回执时间校验，错误只保留安全代码。未修改产品源码或候选。另把资源监视可运行时长扩到 3600 秒，所有保护阈值不变。此前失败和监视空档保留为历史，最终完整复验持续监视到清理后，717 个样本无硬停止；存在采样调度抖动，不声称精确每秒。
- 候选仍为 124 文件、26 路由、4 份许可证；AppID wxd504f4d0eba35411、urlCheck=true，manifest SHA-256 EA1136F4241F3CA3EB1BB3292FF14C7FC68E57728FEFD3F136C0AE583FB74249。本轮定向 Taro 测试 35/35、运行器支持测试 11/11、Taro typecheck、两个 MJS 语法检查 PASS。
- 清理 PASS：会话 0，桥接和 SDK 关闭，临时 API/PostgreSQL 数据与端口释放，三次稳定复查通过。按本轮明确授权临时开启的 F 盘服务端口已恢复关闭并回读，63282/15415/54835/60666 无监听。随后按负责人要求保留普通 GUI 首页可见，因此普通候选窗口和 watcher 是有意保留，不属于残留测试服务。
- 独立只读审查通过业务、截图、候选和最终运行的资源/清理证据。完整结果 artifacts/rc-a1561/run/result-81d755cc-3148-4284-883c-bba5da946efb.json SHA-256 A23338DE71F5CE0AE636467F33C9C9C7B4039F39D3678D500C7E3A16D506964C；收尾总收据 artifacts/rc-a1561/run/completion-visible-flow-20261111.json SHA-256 CB24B9D19799475AB4F259BBBAC94CD98BB92B4F5139D490852636D4B77140FB。合同 SHA 不改；临时服务端口例外见 owner-service-port-exception-20261111.json，已恢复。
- 本批不执行推送、部署或上传；三项发布就绪旗标仍 NO。下一步复用本次通过证据，将同一固定候选纳入 A1.470 唯一 15 项发布矩阵，核对剩余门禁与发布目标；候选及相关行为未变时不重复本流程。

## HISTORICAL：已被当前首行取代的混合状态快照（2026-11-11）

以下原文仅为审计保留，不参与当前状态判断；其中旧 BLOCKED、NOT_RUN、零审核和旧监视计数已由本次总收据取代。

~~~text
CURRENT_MINI_ROLE_REVIEW=A1.561;STATUS=PASS_LOCAL_SYNTHETIC_FLOW;CONTRACT_SHA256=714BB99DEC26A6924DED2269E3642C23288A316DF00CEF5688A9E9BA5AF6A2B4;BASELINE_SHA256=9678EEE57C209C445EA1D80785DC85A859F4FFB5AB56B116125869012B5FCCEF;WRITE_SET=ARTIFACTS_RC_A1561_PLUS_CONTRACT_16_TARO_PATHS_PLUS_SHARED_PLAN;RESULT_SHA256=A23338DE71F5CE0AE636467F33C9C9C7B4039F39D3678D500C7E3A16D506964C;VALIDATION_SHA256=A741EEB1608159308BA18E3FAA5A885DD677EF71C99A12908F4ED34B6B344683;GUI_RECEIPT_SHA256=3DCC00CD1266077C3B1E79F583ABCB22A96FE790F505816C009D8A130E6670D7;CLEANUP_RECEIPT_SHA256=92DA4EEDF11219A9EA7F29E647ACF065453A456E10D00E56FFD56C8C54660B2C;LATEST_RUN_SHA256=A23338DE71F5CE0AE636467F33C9C9C7B4039F39D3678D500C7E3A16D506964C;STOP_CONDITION_SHA256=13B7496F72EFD053091CFA4E75FCAB1585FC209F162E486143F4AEF5895251F0;LATEST_MODAL_SCREENSHOT_SHA256=BB579C5E1254A6C90AE06505FD4237EDDC80683ECBF3B76AF0E654B97003F2A5;STAFF_APPROVAL=PASS;PARENT_READBACK=PASS;CARE_RECORD_WORKFLOW=PASS_ACKNOWLEDGED;RESUME_LAUNCH_RECEIPT_SHA256=9576EDAD032435E683A49FA0C4045F16702220F5D8D02C719C0168425B0AFF46;RESUME_STOP_CONDITION_SHA256=13B7496F72EFD053091CFA4E75FCAB1585FC209F162E486143F4AEF5895251F0;POST_LAUNCH_MIN_FREE_GIB=4.093;RESUME_FLOW_STARTED=YES;STARTUP_MEMORY_DIAGNOSIS=LOCALIZED_ATTRIBUTION_INCOMPLETE;STARTUP_MEMORY_DIAGNOSIS_RECEIPT_SHA256=14FCDF0EAE2E81F120EE98B30EBB438D12CC7BC394923B583F0DE8AF250A0FE6;PREVIOUS_FLOW_STOP_CONDITION_SHA256=3715F5EFCC7A38D21C4DDFE4DD5D5DAE2704EBF90B1DA4251489DDF5980C9B20;PREVIOUS_A1554_STATUS=PARTIAL_SCREENSHOT_TARGET_MISMATCH_AFTER_DOCKER_RELIEF;SCOPE_DEVIATION=NONE;NEXT_BATCH=RECONCILE_A1470_RELEASE_MATRIX_WITH_A1561_VERIFIED_CANDIDATE;SYNTHETIC_ONLY=YES;REMOTE_WRITE=NO;WEBSITE_RELEASE_READY=NO;MINI_UPLOAD_READY=NO;RELEASE_READY=NO;A1561_FOURTH_RECOVERY=PARTIAL_AUTOMATION_MODAL_INPUT_UNAVAILABLE;A1561_AUTOMATOR_PATH=D_DRIVE_EXISTING_0.13.0;A1561_LATEST_RESULT_SHA256=A23338DE71F5CE0AE636467F33C9C9C7B4039F39D3678D500C7E3A16D506964C;A1561_LATEST_VALIDATION_SHA256=A741EEB1608159308BA18E3FAA5A885DD677EF71C99A12908F4ED34B6B344683;A1561_LATEST_MODAL_SCREENSHOT_SHA256=BB579C5E1254A6C90AE06505FD4237EDDC80683ECBF3B76AF0E654B97003F2A5;A1561_LATEST_APPROVAL_POSTS=1;A1561_LATEST_CLEANUP=PASS;A1561_INTERRUPTED_RUN_CLEANUP=PARTIAL_PRE_REMOVAL_SESSION_COUNT_UNVERIFIED;A1561_MONITOR_SAMPLES=717;A1561_MONITOR_STOP_RECEIPT_SHA256=91297E52DF01F41365B009C0E4E706FDC649A848EC37A6C072E4233B0E099804;A1561_WINDOW_TARGET_RECHECK=PASS_EXACT_FIXED_CANDIDATE;A1561_WINDOW_TARGET_DIAGNOSTIC_SHA256=B64335CBD2F4724C4C9BB6B9F761B4F50CE82B91471100EE72F6FC08098852BF;A1561_CANDIDATE_WINDOW_TARGETABLE=YES;A1561_WINDOW_INPUT_DISPATCHED=YES_SIX_VISIBLE_MODAL_CLICKS;A1561_WRONG_WINDOW_LEFT_UNTOUCHED=YES;A1561_TARGET_PORTS_AFTER_RECHECK=0;PREVIOUS_A1555_STATUS=PARTIAL_ACCESSIBILITY_TREE_MISSING_MODAL;A1.561_DYNAMIC_PREFLIGHT_STATUS=PASS_STARTUP_MONITORED_WITH_DYNAMIC_PREFLIGHT;A1.561_DYNAMIC_PREFLIGHT_RECEIPT_SHA256=9576EDAD032435E683A49FA0C4045F16702220F5D8D02C719C0168425B0AFF46;A1.561_RUNTIME_MIN_FREE_GIB=4.093;A1.561_RUNTIME_MIN_COMMIT_HEADROOM_GIB=10.667;A1.561_RUNTIME_MIN_PAGEFILE_FREE_GIB=12.736;A1.561_BRIDGE_RECOVERY_SHA256=6AEB486831AD9C8BC3CBB1C49413E6D2065C2720D301189EA163A9058B5DEE26;A1.561_RUNNER_STOP_SHA256=3B51582AB7A23778DB8E4752759368600CEF9A5CB95CCF574757C8B5CADC9829;A1.561_RESUME_CLEANUP_SHA256=F94C419E2DC78C4B1F19FF94A4D9FBA44F2A21619F1DCB4FB90B38368339417C;A1.561_UI_CONFIRMATION=BLOCKED_CUA_WINDOW_SCREENSHOT_MISMATCH_NO_APPROVAL_POST;A1.561_TEMP_DATABASE_DIRECTORY=POSTGRES_DATA_PATH_REMOVED_EVIDENCE_ENVELOPE_RETAINED;A1.561_SYNTHETIC_SESSION_COUNT_BEFORE_TEARDOWN=NOT_VERIFIED;A1.561_RESUME_RESULT_SHA256=E1B4341E1352FE3A58417A3ECE7AA86BF67D8C139E237331EE545F71156C000D;A1.561_RUNTIME_MONITOR_SHA256=0381F9CD71AD265829E16291FAF7504CF233EA584B3A9209BEAE6D05D4FC8BC9;A1.561_MONITOR_STOP_SHA256=C8E0869A71D1FDB2C64C23AC680D0BD5C84E5473EF831DCC51C2B065D85216B4;A1.561_LATEST_MODAL_SCREENSHOT_SHA256=7677887FD260EA92079EC87ABDA4E0D121A43567C32B6A02A14823CACF5D4D3D;A1.561_SYNTHETIC_SESSIONS_AFTER_LOGOUT=0;A1.561_TARGET_PORT_LISTENERS=0;A1.561_POSTGRES_DATA_PATH=REMOVED;A1.561_FIXTURE_EVIDENCE_ENVELOPE=RETAINED_AS_ARTIFACT;A1.561_CUA_CAPTURE_TARGET=PRECLICK_DEVTOOLS_MODAL_POST_ACTIVATION_CHATGPT_CONTENT_NO_APPROVAL_POST;A1.561_PREVIOUS_FIXTURE_REPORTED_REMOVED=YES;A1.561_LATEST_CUA_DIAGNOSTIC_SHA256=8A148C1DF77A3A4A728E8F4EF4907FA2CAE3DABDD8B0D8F74851873601648362;A1.561_COORDINATE_RUN_RESULT_SHA256=E1B4341E1352FE3A58417A3ECE7AA86BF67D8C139E237331EE545F71156C000D;A1.561_CUA_FAILURE_CLASS=INFRASTRUCTURE_ISSUE;A1.561_STAFF_APPROVAL_POST_COUNT=0;A1.561_LATEST_TARGET_WINDOW_ID=2164536;A1.561_COORDINATE_CLICK_STATUS=REJECTED_BEFORE_DISPATCH;A1.561_MONITOR_STOP_RECEIPT_SHA256=C8E0869A71D1FDB2C64C23AC680D0BD5C84E5473EF831DCC51C2B065D85216B4;A1.561_RESUME_RECONCILIATION_SHA256=6EB5A6F4DC6A32987C9805547B7CF5978C08D78CE43AFA18A832F3F7CE77DB9A;A1.561_TARGET_PORT_LISTENERS=0;A1.561_CUA_TARGET_STATUS=AX_WINDOW_CHROME_ONLY_SCREENSHOT_CHANGED_WINDOWS_NO_CLICK;LATEST_CUA_CAPTURE_DIAGNOSTIC=A1.558;STATUS=PASS_LOCAL_SYNTHETIC_FLOW;RESULT_SHA256=A23338DE71F5CE0AE636467F33C9C9C7B4039F39D3678D500C7E3A16D506964C;VALIDATION_SHA256=A741EEB1608159308BA18E3FAA5A885DD677EF71C99A12908F4ED34B6B344683;PREVIOUS_ACTIVE_BATCH=A1.560;PREVIOUS_ACTIVE_BATCH_STATUS=PASS_LOCAL_SCREENSHOT_CLEANUP_ABSENT_ON_RESUME;PREVIOUS_A1559_RESULT_SHA256=5048CA87F3B3E1B152213898EF6EC4A1A87FC1CBB4042A0C935A57AAD76EE658;PREVIOUS_A1559_VALIDATION_SHA256=C761A88BB3AAB74301B5AA52EF54B7509831F0CEC758E07FA015DD1F6EA30EAF;PREVIOUS_A1559_SCREENSHOT_SHA256=DF681EC734EFEE4C0D8C285D2C98619DC8ED111463490EEB0D5BE1C64E63A02A;CURRENT_ACTIVE_BATCH_STATUS=PASS_LOCAL_SYNTHETIC_FLOW;CURRENT_ACTIVE_BATCH=A1.561;A1560_RECONCILIATION_RECEIPT_SHA256=11A9001FD21236416F6DAB5D4F44DBB078C47C5C97C2D23C98F380F38AE2D431;A1560_ABSENCE_ORIGIN=UNKNOWN;CONTRACT_SHA256=74F895D3A5528C965F38EE0E06E3EA99F949EAF01251B732DC59809DDF7F43B1;BASELINE_SHA256=62352AE7A955D36E43FE3B808BC2746DE043F971756AF0B78EA2CE28CB9DAC37;RESULT_SHA256=A23338DE71F5CE0AE636467F33C9C9C7B4039F39D3678D500C7E3A16D506964C;PREFLIGHT_SHA256=428F072885619FFF1ECE6F32AD74A4629B3257D7232BB584ED44E4C3AD37082D;CAPTURE_RECEIPT_SHA256=AABB8490298644FB335707267127EEE6D41495322E665F032CFB5620517E6D7A;SCREENSHOT_SHA256=47CEA93E0959CECD46502DD780F128C4AA4542340FF779E8BEB16101872A0A9A;VISUAL_REVIEW_SHA256=0F4464DA232E91E0CF971486F2E237D731E1C3314A5FC242B9DCC21168C506AA;CLOSE_QUIT_SHA256=3DF79DAE93BCF5AEE6E648AEF872FC20DCB260885B937DF7781826AF7DC16DB2;VALIDATION_SHA256=A741EEB1608159308BA18E3FAA5A885DD677EF71C99A12908F4ED34B6B344683;REMOTE_WRITE=NO;WEBSITE_RELEASE_READY=NO;MINI_UPLOAD_READY=NO;RELEASE_READY=NO;A1561_STATUS=PASS_LOCAL_SYNTHETIC_FLOW;A1561_CONTRACT_SHA256=714BB99DEC26A6924DED2269E3642C23288A316DF00CEF5688A9E9BA5AF6A2B4;A1561_BASELINE_SHA256=9678EEE57C209C445EA1D80785DC85A859F4FFB5AB56B116125869012B5FCCEF;A1561_WRITE_SET=ARTIFACTS_RC_A1561_PLUS_CONTRACT_16_TARO_PATHS_PLUS_SHARED_PLAN;CURRENT_ACTIVE_CONTRACT_SHA256=714BB99DEC26A6924DED2269E3642C23288A316DF00CEF5688A9E9BA5AF6A2B4;CURRENT_ACTIVE_BASELINE_SHA256=9678EEE57C209C445EA1D80785DC85A859F4FFB5AB56B116125869012B5FCCEF;A1.561_LATEST_RESUME_RESULT_SHA256=69A3F6806450B1B7BE2B7FD3165A4F14DDCAACC2E8E9259D4D3F2B4848295475;A1.561_LATEST_CUA_CAPTURE_DIAGNOSTIC_SHA256=8A148C1DF77A3A4A728E8F4EF4907FA2CAE3DABDD8B0D8F74851873601648362;A1.561_LATEST_RUNTIME_MONITOR_SHA256=6F0C43A61CF40168CD533DC403AA8FEA844BCB1C64DA009AC8757D66FB215892;A1.561_LATEST_RUNTIME_STOP_SHA256=A4BEE4A588185F8D5CF186875212971B1EA15AFF5A704E5CEBBE385433CA44AE;A1.561_LATEST_CUA_STATUS=PARTIAL_AX_WINDOW_CHROME_ONLY_SCREENSHOT_CHANGED_WINDOWS;A1.561_LATEST_MODAL_REOBSERVATION=NOT_RUN;A1.561_LATEST_APPROVAL_POST_COUNT=0;A1.561_LATEST_CLEANUP_STATUS=PASS_STABLE_CLEANUP_AFTER_TRANSIENT;A1.561_LATEST_RUNTIME_SAMPLES=165;A1.561_LATEST_MIN_AVAILABLE_GIB=3.337;A1.561_LATEST_MIN_COMMIT_HEADROOM_GIB=10.617;A1.561_LATEST_MIN_PAGEFILE_GIB=12.775;A1.561_NEXT=REVISE_AUTOMATION_CONTRACT_BEFORE_RESUMING_SYNTHETIC_FLOW;A1.561_LATEST_VALIDATION_LOG_SHA256=755A71479B77861A810A288E514E856D1E86B5919F8ABB86A0FEB6711F3D5C26;A1.561_SHARED_PLAN_DIFF_CHECK=PASS;A1.561_SHARED_PLAN_STAGED=NO;A1.561_CUA_MAPPING_DIAGNOSTIC_SHA256=892CCCC7154A8E7FF760C668A41FFA8EDAC2066A95347A60252960F28C1668B1;A1.561_CUA_MAPPING_PREFLIGHT_SHA256=834837B733A0F6DEB2121753080E416930BE9FADB053062102E1E855FBB15CFF;A1.561_CUA_MAPPING_LAUNCH_SHA256=D03621A61930B15FD66730D51B7EE927784277A056AFF11ECFC4F6E1E97332C0;A1.561_CUA_MAPPING_MONITOR_SHA256=B420F7C354D82EAACCAEF607C5B0344BF28839277D2DDBF5E9C6E4A0C7F6E941;A1.561_CUA_MAPPING_MONITOR_STOP_SHA256=74D9FA47E010BCD3076F152760A4784FE4C3F70489F1DA9EB8BAE233055A4B11;A1.561_CUA_MAPPING_WINDOW_ID=789352;A1.561_CUA_MAPPING_PROJECT_LIST_ID=986162;A1.561_CUA_MAPPING_CLICK=NO;A1.561_CUA_MAPPING_BUSINESS_FLOW=NOT_STARTED;A1.561_AX_ROUTE_PROBE_SHA256=1824BCD363315C9C8862347FA0CB3B2311F07D6C966F7ABA222A21CE6307D216;A1.561_AX_ROUTE_PREFLIGHT_SHA256=EA6354E00A006C038BD65FD21B569D1424C184E66BD07FBD1FBFAEA18C22A278;A1.561_AX_ROUTE_LAUNCH_SHA256=F531028A60985EA23B59BB4324784737AD9AD4CB28AD290E0C0B3A596BB449A4;A1.561_AX_ROUTE_MONITOR_SHA256=C5B9C6C287737E55D544A316918EB31CABD7E8AEB1DB86DD6019AD75C0647828;A1.561_AX_ROUTE_MONITOR_STOP_SHA256=8DDFC12FF0372248A85DCF113A29414C67CACE6E8D178858C01F7A9AE3B7E787;A1.561_AX_ROUTE_WINDOW_ID=2164536;A1.561_AX_ROUTE_CLICK=NO;A1.561_CUA_WINDOW_ID=723292;A1.561_AUTOMATOR_INSTALLED=YES;A1.561_BUSINESS_FLOW=NOT_STARTED;A1.561_STABLE_CLEANUP_SHA256=A4BEE4A588185F8D5CF186875212971B1EA15AFF5A704E5CEBBE385433CA44AE;A1.561_LATEST_PREFLIGHT_SHA256=B4B9AF3E428560C110925B9A055F8CB84DE38B2E7A91BF05611BBC57D08571CC;A1.561_LATEST_LAUNCH_SHA256=D5EF2E3714F9CBE9815EDA74A2C576726D4D2BF5459EB6A7CC77A96FB326ADBC;A1.561_MONITOR_STOP_ACK=NO_STOP_ACK_LINE_PROCESS_EXITED;A1561_COMPLETION_RECEIPT_SHA256=CB24B9D19799475AB4F259BBBAC94CD98BB92B4F5139D490852636D4B77140FB;A1561_SERVICE_PORT_RESTORED=OFF;A1561_HOME_VISIBLE=YES
~~~

2026-11-10 A1.553开始：合同 artifacts/rc-a1553/contract.md SHA-256 44367E42C160E2EEAD8AD2FEB7708450F1EFF44B23A514E9A7B47B5415E9BA86；基线 SHA-256 9943C41B2BD1EA87DD91FFA89DD4EF1430323F5402B6FBFA204AB7BEAC51E7CB。写集仅 artifacts/rc-a1553/**、PLANS.md 和本文件。根据A1.552证据，本批仅以最小隔离小程序展示一个合成wx.showModal，诊断0.13.0 confirmModal的调用返回与实际弹窗回调/消失是否一致；无登录、业务审核、API、数据库或外部服务，每个探针及confirm调用至多一次。
2026-11-10 A1.552收尾（PARTIAL，审核结果超时）：合同 SHA-256 80F6A27A8E699717288B7CD96F06FFAEE123D76CB2A9AB97709A7B712E1679DA；基线 SHA-256 3B9BCF8C9CC462F6188F6BD04B1B4F131F0C76ECEECCA45C4E708F5FA8BBE88F。任务离线测试24/24、18个MJS语法、3个PowerShell语法、桥导入、7项只读源哈希、候选124文件/32项JS语法均PASS；稳定内存4.32/4.46/4.38 GiB，官方CLI退出0。唯一合成流程中目标AppID、访客路由、家长/员工登录、家长提交1条申请、员工待审GET/页面截图及原生确认弹窗视觉检查PASS。120秒内收到固定决策并调用confirmModal后，结果截图仍显示弹窗；合成桥仅记录员工待审GET、未记录审核POST，关系/审计数为0，家长回读NOT_RUN。故障定位为DevTools原生弹窗交互未完成，现有证据不足以断定小程序产品缺陷；同一审核结果超时已达合同停止条件，不进行第三次流程。清理PASS：模拟会话0、临时数据库/迁移输入和端口已清理、桥已还原、候选复原124项、决策文件已消费，既有IDE PID 29724与51868端口保留。结果 SHA-256 F012B8CBF0E62A08DCABE7779887995006FB17FBEB280B3767A0F1F951F64BE6；验证 SHA-256 30DDEEBFCCADA1269EDBFF6E8586A72DF872BAF24C9410B92A5E927874D4AB70；流程回执 SHA-256 C685EB09B050222CCFEFFAFC453529DB994EC377562C24D5478FE74A27D1A2EA。无产品源/依赖/配置变更或远端写入，发布旗标NO。
2026-11-10 A1.548开始：合同 artifacts/rc-a1548/contract.md SHA-256 F5CC1CCBB838E2A900C85204DE0DBE1A80A3F7B29567C9FB502380D7C431D8FA；基线 artifacts/rc-a1548/baseline.json SHA-256 11C036AED4FD05A64FEB69B36CD4D9B9235B11A8F9BDA9A351CDA2670B2C7F65。精确写集为 artifacts/rc-a1548/**、PLANS.md与本文件。基于A1.547证据，仅修正诊断runner对访客入口的选择，使其匹配实际Taro页面`.visitor-login-button`/“家长与员工登录”，先做离线回归，再对固定候选运行一次合成家长至员工流程；产品源只读。
2026-11-10 A1.548完成：PARTIAL。TDD红绿及离线测试12/12、46项JS/MJS语法、桥导入、官方CLI启动、5.32/5.35/5.36 GiB内存、目标AppID和候选清理均PASS。唯一合成流程点击PARENT_LOGIN_SUBMIT后在PARENT_SETUP报UI_ELEMENT_NOT_FOUND；仅观察到GET /health 200与GET /me 401，没有登录请求/会话，家长提交、员工截图与审核、家长读回均NOT_RUN。清理PASS，保留既有IDE 127.0.0.1:51868 PID 29724。发生一项只读范围偏差：诊断时读取 apps/mini-program-taro/src/pages/auth/login/index.tsx（最终Git状态为未跟踪）；未修改文件，后续停止源码读取。结果SHA-256 F23BF86F8D84B5E0312E57EB1CAD21D38151C295C7DF17C2989F173EDDAF5EC7；验证SHA-256 F0F5D03E450791B5191B17FFF142C33446B79EE32A796A0865C7163E783A992B。远端写入为零，三个发布旗标NO。

2026-11-10 A1.549收尾（PARTIAL）：合同 SHA-256 C9005A5EC968847BC3A0BB8E2ADB8A1CF4B4F401264C78727C359ECE1BDF1E37；最终基线 SHA-256 C280E1E45D984C9BAB7FEC5BA8740279776D29EA284188CE052AD1F4898DC5AA。TDD红绿通过，任务离线测试16/16、15个MJS语法、桥导入、候选124/124及32个JS语法通过；官方CLI与目标AppID通过。唯一SDK流程中家长和员工登录均READY，家长提交1条待审申请，员工队列1条且截图成功。通过申请按钮点击和native.confirmModal调用均完成，但review POST为0、桥拒绝为0；审核和家长回读NOT_RUN，确认弹窗是否显示未观测，根因未定，未推断产品缺陷。按合同停止，没有第二次SDK流程。清理PASS：模拟会话0、临时端口释放、候选恢复124文件清单；IDE PID 29724保留。Docker Desktop已按授权恢复，Engine 29.9.1就绪、运行容器0。一次只读范围偏差（A1.548旧副本compiled JS/WXML）已记录，无写入；首次错传回执路径在SDK接入前失败，随后正确路径仅运行一次流程。结果 SHA-256 1ED8301C843D3DC5111D690EDEB2C53679638AEC6E04AF45B0A277CD5DF63DA8；验证 SHA-256 91CD17E48B32DFF9B574C2DCBA4737C175B44A7BD267F58D93398B15E1FB134D。无产品源修改或远端写入，网站/小程序/总发布门禁仍NO。
2026-11-10 A1.550收尾（PARTIAL）：合同 SHA-256 A629037F60DC347BD111B163F5312E7EE243BD0C20DA6718EAFF606822551578；基线 SHA-256 ECC332A16801C3336AB4185B84AFB6600BFE2D2A3D8C0755E62CF9C59EBBDDA0。离线测试18/18、16个MJS语法、桥导入、7项只读Taro源哈希、候选124文件清单及32项JS语法均PASS。官方CLI启动前的独立门禁只采到1.85 GiB可用内存（阈值2.5 GiB），退出码1、输出0字节、CLI未调用；DevTools/SDK、API、fixture及数据库均未启动。内存随后在1.83/3.45/1.06 GiB间波动；只读观察到node.exe PID 28964占用2.77 GiB，归属未确定且未终止。候选仍与固定124文件一致；15415及4317–4319空闲，既有IDE PID 29724保留，Docker 29.9.1保持运行且容器0。结果 SHA-256 E9C5BABFB3F55FF19F519EB496030B50543B4FF987F8AE2C31241B6C71CF366F；验证 SHA-256 16A05B44170B627B51A34DBF01ACE444E4C2E6E6B89E4737887CDCBDB3D94A26。无产品源/配置变更和远端写入，发布旗标NO。
2026-11-10 A1.551收尾（PARTIAL）：合同 SHA-256 3E7F1C2BD403EEEE329EE17D58149F92539E0D353F2BBEC396B6AF2DEE496E7A；基线 SHA-256 866E35209AF2DC0213D0791E4686EB52E27582313C5ADE393DD5CADB489841E2。离线测试24/24、18个MJS语法、4个PowerShell语法、桥导入、7项源哈希、候选124文件/32项JS语法均PASS。稳定内存门禁通过。第一CLI尝试在调用前因路径编码错误停止；修复后第二次CLI退出码0并打开隔离副本，后处理分类器仍因中文正则编码失败；经监听PID、工具安装路径、IDE PID和API空端口独立核验后生成带来源哈希的回执。唯一合成SDK流程中目标AppID、家长/员工登录、家长提交1条申请、员工待审队列及员工页截图均PASS。点“通过申请”后截图清楚显示原生“确认通过申请/通过”弹窗；可视检查通过，但runner的30秒人工决策窗口在决策文件写入前耗尽，未调用confirmModal，审核POST和家长回读NOT_RUN。会话0、端口释放、候选恢复、超时后决策文件已清理，IDE PID 29724与Docker保持。结果 SHA-256 5DF771ACF0E9CECB2E7B666820CDD96ECF8CEE66C2EC42A153B49D5CA5F57447；验证 SHA-256 1436B6DBE528054CCAAEB81FE9762DAFC92431C2A1929AE241627A4D4149147D。无产品源或远端变更，发布旗标NO。
2026-11-10 A1.547开始：合同 artifacts/rc-a1547/contract.md SHA-256 C97162740491E20E14FFF4C6DDC61FDF660B2AA6755687FE441DE77B99A10C55；基线 artifacts/rc-a1547/baseline.json SHA-256 7BFFB04A458301F761D617F01C9C4171101B3B8EF436455D5156CA5051AF3E5E。精确写集为 artifacts/rc-a1547/**、PLANS.md与本文件。为避免A1.546的过期失败回执覆盖新成功回执，本批要求launcher输出明确回执路径并直接传入runner；离线测试涵盖成功/失败/路径/AppID端口匹配，然后运行唯一一次合成流程。复用既有本机IDE端口51868及隔离候选，产品源不变，远端不写。

2026-11-10 A1.547收尾（PARTIAL，访客入口选择器不匹配）：TDD/回执验证、离线10/10、45个JS/MJS语法检查、桥导入、官方CLI、124文件候选完整性PASS；内存5.22/5.26/5.26GiB。唯一SDK流程到达目标AppID与访客首页后，在动作VISITOR_PARENT_ENTRY / TEXT_NOT_FOUND停止。仅GET /health 200、GET /me 401，无登录或会话，家长提交、员工截图/审核/回读均NOT_RUN。根因为runner误用了原生小程序的`.parent-service-action`/“家长入口”；固定Taro候选实际类为`.visitor-login-button`，文字“家长与员工登录”，并导航到认证页。Taro源码SHA-256 CD9CA3F2BCF0BCA407581E1C936AEF6226334B43FDCB8B8A970884404E76D594；候选编译页面SHA-256 9998B02B0B144AA40938C99506956331F23B2E619E7370EB7DCF197A1B6D0678。这是runner选择器问题，不是已证实产品缺陷。清理PASS：合成数据库已验证删除、API/自动化端口释放、会话0、桥/SDK关闭、测试项目关闭、候选回到124文件固定清单；51868既有IDE服务保留。回执 artifacts/rc-a1547/run/staff-workbench-state-a1547-75cab204-4057-4c9f-909f-51b768b52eb0.json SHA-256 41211F66BB9D8ECEA6B14508018A0778E91F7D87EB6CBCA217D50844B379B2DA；结果 SHA-256 6EE05C0052D9CC1D86D70EA9D2205D23FD5F9321250FFC622E8450CFA999395D；验证日志 SHA-256 EBC2739D550CBF2DB9F96C24E2CFC357B1861CD9379CE5E75DCC72D8A6715DF0。无产品源变更、无远端写入，发布旗标NO。

2026-11-10 A1.546开始：合同 artifacts/rc-a1546/contract.md SHA-256 D327006D64D0E37324F3EA51FB0A635E2922DEDB9D79458A586749D0C2F1F1D6；基线 artifacts/rc-a1546/baseline.json SHA-256 CBB91DC41BBE1A6AB6B936DA6784B16F5E57ED5008D88CB5D8BF58AFE7B3A264。精确写集为 artifacts/rc-a1546/**、PLANS.md 与本文件。A1.545 的UI_TEXT_NOT_FOUND回执未区分失败点击，本批只在任务本地runner增加固定安全动作码并以TDD验证，然后最多运行一次合成微信流程，记录失败具体动作；不改产品源、候选、依赖、配置，不重复同一盲目点击流程。

2026-11-10 A1.546收尾（PARTIAL，未进入业务SDK流程）：TDD动作码测试7/7、任务内43个JS/MJS语法检查、桥导入、固定候选124文件完整性均PASS。内存门禁样本均高于2.5GiB；启动脚本首次因UTF-8 BOM缺失导致中文CLI路径乱码，修复后官方CLI启动PASS。runner两次均在SDK连接前以OFFICIAL_CLI_TARGET_NOT_VERIFIED退出；修正Windows路径分隔符后，第二次仍选中了旧失败启动回执，覆盖了新成功回执。已确认回执选择循环缺少exitCode/成功状态过滤；按停止规则不做第三次runner调用。未启动API/数据库/桥，未发登录请求，无会话、提交、员工截图或审核。测试项目已关闭，15414/4317/4318/4319端口释放、124文件候选仍与固定清单一致；但官方CLI关闭项目时发现/启动了既有微信工具进程PID 29724的127.0.0.1:51868本地服务。项目已按CLI成功关闭；未退出该Nov 9已存在的IDE以避免关闭其他用户项目，故清理PARTIAL。合同 SHA-256 D327006D64D0E37324F3EA51FB0A635E2922DEDB9D79458A586749D0C2F1F1D6；基线 SHA-256 CBB91DC41BBE1A6AB6B936DA6784B16F5E57ED5008D88CB5D8BF58AFE7B3A264；结果 SHA-256 40787D27B7348F62EC82E1CDD152D292D2852FA6A4F2F18060C5A9DF4459239D；验证日志 SHA-256 7D74FB999F2AE263CA8C16422E3DC3660BFE75F46C7E1E923DEB8B79F0547C07。无产品源码、配置或依赖变更，无远端写入，三项发布门禁NO。

2026-11-10 A1.545开始：合同 SHA-256 9D001931A319CB2E9F130F6B6AF11D64B049DFAA8623F9839801CC08CDE0571B，基线 SHA-256 FE191B3960CB44A46CCC017998F281A8D2F8C1832249BDFC79184998F07F4A30。只在诊断副本中，先以回归测试验证“家长入口”点击先于登录路由等待，再运行一次合成家长—员工工作台流程；不改产品源，员工页截图前不读 DOM，失败即清理并停止。

2026-11-10 A1.545收尾（PARTIAL）：离线测试5/5、42个任务本地JS/MJS语法检查、桥导入、微信官方CLI启动与目标AppID/访客路由、候选124文件恢复、源访客页WXML哈希不变均PASS。预检记录内存样本3.86/4.27/4.01GiB（启动回执未保留每个样本时间戳）。唯一SDK流程停在PARENT_SETUP，失败码UI_TEXT_NOT_FOUND；回执没有逐点击安全步骤ID，因此不能判断未匹配的是访客“家长入口”还是登录提交“登录”。仅GET /health 200、GET /me 401，无登录请求、无会话，家长提交、员工截图/状态、审核、家长回读均NOT_RUN。清理PASS：数据库已核销移除、API/自动化端口释放、SDK与桥关闭、候选恢复。运行回执 artifacts/rc-a1545/run/staff-workbench-state-a1545-288d07ec-11d9-4248-a320-9ab7e5041b5d.json SHA-256 F342D6A2A179A930946A8D4033F88FB9B05368669CC88F7DA32E15BE555AE2B0；官方启动回执 SHA-256 903FE2B7C025AF0106AB4029E57B3AFFFEA624620FD329E96BBF819DB1D35052；结果 artifacts/rc-a1545/result.json SHA-256 3FDB372D169E1D66A8AB8215516A5DA3791A7F0CDC57CEFEF3BC9B677140AFCE；验证日志 SHA-256 17C4264BB3019F917157435C67E4B0D85013CC79CCD7039260C48638AA662514。未重跑本机SDK流程；无产品源变更、无远端写入，三项发布旗标NO。

2026-11-10 A1.544开始：合同 SHA-256 0B9FC1A4BF09741C58E5310CD1BEBA6343D45936D8A4D40BEBA3D90E776246A3，基线 SHA-256 E556836536C5F952F68FA02371F129B8ED4AFBD812EF4C59982452FCDC9B880F。新建隔离复核批次，只复制固定 124 文件候选与已修正的 A1.543 诊断夹具；先做三次/20秒/2.5GiB 内存门禁，再运行一次合成家长提交到员工工作台截图与受限 DOM 探测。产品源文件不改，禁止第二次同错重试，所有发布门禁保持 NO。
2026-11-10 A1.544续记（PARTIAL）：隔离候选校验、三次/20秒内存门禁、SDK AppID/访客路由、合成 PostgreSQL 16.14/36项迁移、loopback API/桥健康探针均通过。唯一实际流程停在 PARENT_SETUP 的 EXPECTED_ROUTE_NOT_REACHED：从访客首页开始后，runner 的 login() 直接等待登录页，没有触发访客页登录入口；仅有 GET /health 200 与 GET /me 401，没有登录请求、家长申请或员工页面。根因属于诊断 runner 导航遗漏，不能归因产品，也未解释 A1.542 工作台超时。曾有一次运行器导入失败（缺 staff-state-diagnostic.mjs），在服务启动前补齐依赖并通过离线导入检查后才进行唯一一次目标流程。该流程截图/员工状态/审批/家长读回均 NOT_RUN。清理 PASS：会话0、API/数据库/桥/SDK关闭、端口释放、候选恢复为124文件。结果 artifacts/rc-a1544/result.json SHA-256 F12E05C6AEE8BAFF98D77F740A1190CD770E79581F4C8597D0AC215F23D03FEA；验证日志 SHA-256 4FE53539F5C350F4B7FEF25C5AB27C8D91AE3AD33E6F27BEE282B2D0C55A7BFC。无远端写入，三项发布旗标继续 NO。

2026-11-09 A1.542 开始：合同SHA-256 26F5C13DCAD4D4BA562A6A82F124904C644BD786CE29AABE03A6ACD64FD10223，基线SHA-256 E3E245FE59115C8E126AE2EF36D22D79FB6266297E60C60FD7B492B25A4B1EC3。A1.541 后续同意框未确认，本批先用已安装 Taro TypeScript AST 写同意文案与原生复选框关联测试；`node --test artifacts/rc-a1542/run/consent-label.test.mjs` 按预期 RED，错误为 Checkbox 缺少 `id="guardian-consent"`。目标源在基线前已是未跟踪文件；保持未暂存。下一步只改该家长绑定页，将整段文案放入关联的原生 Label，保留同意状态与提交门控，再跑GREEN/typecheck/隔离构建和微信工具本机实点。仅合成数据；远端写入NO，网站/小程序/总发布旗标均NO。

2026-11-09 A1.542 本地实现与门禁结果（PARTIAL）：只改家长绑定页，将完整同意说明放进关联的原生 Label；TDD GREEN 1/1、Taro typecheck、试用构建及候选审计 PASS。源码 SHA-256 7235CC8DCF6F7C3FF1A2496650963E8D980BB0CE9FE89D45E402460E7D685990，候选清单 SHA-256 71814434E0325333BD2E54DBEB989CBF6CFFFC1AF06C9FC1376D0D07A84FE00A（124文件、26路由、4许可证）。后续截图观察已显示隔离副本访客首页正常渲染，早先白屏为瞬时现象；调试器警告明细未核验。当前自动化两次返回同一旧窗口句柄错误（枚举为 F 盘、实际所有者为 D 盘微信工具），没有执行任何 UI 输入；按停止规则不再重试。内存准入复核 3.71/3.77/3.77 GiB，门槛 PASS，但因无法安全定位官方工具窗口，未启动 PostgreSQL/API/桥；家长同意点击、提交、员工审核、家长读回、D106和网络面板均 NOT_RUN。测试副本状态最近一次确认仍打开，当前窗口状态未知，元数据清理待可安全控制工具窗口。回执 artifacts/rc-a1542/run/devtools-window-selection-recovery.json SHA-256 025F20235B4C7B645E4C146EAD097AAD7B18E0A2875B08A5D05347737620CB9E；结果 SHA-256 0D5227D59D57E284B4BE9A339DCD29E7A53402BDCA4971CD7C040A149D7E8B10；验证日志 SHA-256 563D4806758AF086BA49EEBEE4A5FEA61FFEBEC329DD28AB19AFE09EEADCD47E。未做远端写入，所有发布旗标仍NO。

2026-11-10 A1.543开始：合同 SHA-256 1F689B36BACB938201DDC9E201FA5365FC37919AA790AA95C87B6BC6F5A78E7D，基线 SHA-256 269D886E9E76AD2E7E788C0B74CF8DD6AF6A97052F9EF235A2A031288F774CEE。目标仅修复员工工作台状态超时的诊断回执并进行一次定点本机合成复现；先截图后做有时限的白名单 DOM 查询，记录安全错误码与队列形状，以区分产品页问题和自动化探测问题。本批不修改产品源文件、依赖、lockfile、配置或已固定候选；复用 A1.542 的回环合成 API/数据库工具，不连接公网业务服务。两次原始超时已达停止阈值，本批禁止第三次完整 UI 流程；仅进行有新诊断能力的员工页定点观察。
2026-11-10 A1.543续记（PARTIAL）：官方微信工具仅核对隔离副本 AppID wxd504f4d0eba35411 与访客首页路由；定点员工状态尚未进入。失败发生在 PREFLIGHT：本批 PostgreSQL 合成集群名为 rc-a1543-cb473f52-0ef8-4a40-a5c8-c646d39b9d88，隔离 fixture 仍使用 rc-a1542- 前缀，触发 A1543_DATABASE_IDENTITY_REJECTED。已用先红后绿离线回归修正并验证此前缀，4 项测试通过；按两次相同失败停止规则，不在 A1.543 重跑数据库或 UI。员工页截图、家长登录提交、员工审核和家长读回均 NOT_RUN；A1.542 工作台超时根因仍未确认。数据库清理回执 VERIFIED、迁移输入已移除、无清理异常；未创建登录会话或启动 API/桥，工具端口与数据库端口均已释放，候选恢复为 124 文件固定清单。汇总清理仍记 PARTIAL（运行器未区分启动失败前资源与未启动的桥/会话）。Docker Desktop 启动命令称已运行，但状态子命令为 stopped；Engine 29.9.1 可响应、运行容器 0、停止容器 3 且保留。结果 artifacts/rc-a1543/result.json SHA-256 AE79233C4477976FE74CF2B8BC00B5549A7DFB4604A30C28F29FBAEEBFD77624；验证日志 SHA-256 C490936D92E14A470E48BB651E7F341EE3632843C631A54D2FFD1476B7253716。无远端写入，网站、小程序和总发布门禁仍 NO。

2026-11-10 A1.542续记（PARTIAL）：两次官方 SDK 合成流程均完成家长同意点击、撤销/重选与单条待审核申请提交；异校区员工页面为空，跨校区审核 API 返回404且无写入。独立回环诊断确认员工队列 GET 200、1条待审核记录符合返回结构并通过 loadStaffBindingQueue 解析。员工工作台页面状态探测仍连续两次以 A1542_UI_STATE_TIMEOUT 结束；回执缺少 DOM/页面错误详情，根因未确认。按“两次同错停止”规则不做第三次整流程。员工审批、家长读回、D106及网络面板复核均 NOT_RUN。界面问题暂归类 PRODUCT_ISSUE（临时分类、根因未确认）。UI回执：artifacts/rc-a1542/run/local-ui-flow-a1542-36ca4dc5-54e0-4053-a4ee-04d011ae9bf8.json SHA-256 65DB576D89DC555F66B3B1F8A93362A03746533620F4FEEF21B5002AD2F697D8；artifacts/rc-a1542/run/local-ui-flow-a1542-e30b424e-fa08-44ef-9935-c0bd43093af0.json SHA-256 97C100F0A45A780DF7DC6A08C7E4DFC679A63D8501F7196A0204518210734413；队列诊断 artifacts/rc-a1542/run/staff-queue-api-diagnostic-a1542-8b3cd393-2701-410a-91bd-fdb3aef71652.json SHA-256 FAA3B87727AF0B7E2CA225C6509A97740EB3662E4FA5B538034B049F6EBF3A1E。
DevTools隔离副本已按构建清单恢复为124个文件，原候选未变，工具项目已关闭；数据库/API/桥、会话和测试端口均清理。经负责人授权尝试恢复Docker后，docker desktop start称“already running”，Engine 29.9.1可用且后台进程存在，但 docker desktop status仍报告stopped；记录为状态面不一致。运行容器0、3个已停止容器保留，未删除容器、镜像或数据。最终本地状态及验证日志见 artifacts/rc-a1542/result.json SHA-256 C413066FC3ED70491BBE4955394D5C152ADEFBC8390BE9710FC5C1A30305B43B 与 artifacts/rc-a1542/validation.log SHA-256 52D2E90D5624B44B960F1C3C6F1F220F89AD5B1361A409AF01C3543A6DF25BD1。无暂存和远端写入，三项发布旗标保持NO。

CURRENT_MINI_ROLE_REVIEW=A1.541;STATUS=FAIL_MANUAL_CHECKBOX_SIGNAL_TIMEOUT;RESULT_SHA256=4D5BE2EE60BEC295835624ACCE4BEEE09D8CB7B854B732DBABE50A30F7CD38A6;CONTRACT_SHA256=DAA14BA5C9B49ADDABEBB69136033DE136E5933F147C16A1B69BB08DA7B0BF59;SDK_CONNECTION_AND_PUBLIC_APPID=PASS;VISITOR_HOME=PASS;PARENT_BINDING_ROUTE=REACHED;CONSENT=NOT_CONFIRMED;SUBMISSION=NOT_RUN;STAFF_REVIEW=NOT_RUN;D106=NOT_RUN;PUBLIC_AUTHENTICATED_HTTPS=NOT_RUN;CANDIDATE=UNCHANGED_124_FILES_26_ROUTES;CLEANUP=PASS;DOCKER_DESKTOP=STATUS_INCONSISTENT_PROCESS_ACTIVE;DOCKER_ENGINE=RUNNING;RUNNING_CONTAINERS=0;STOPPED_CONTAINERS=3;REMOTE_WRITE=NO;WEBSITE_RELEASE_READY=NO;MINI_UPLOAD_READY=NO;RELEASE_READY=NO

2026-11-09 A1.541 收尾：官方工具早先连接、访客首页及公开AppID核验通过，候选124文件/26路由未变。已从本机微信开发者工具2.02 mockWxMethod实现确认回调根因：它等待模拟函数结果后才派发回调；旧桥提前返回含abort的对象，被当作request:ok。桥改为Promise传递真实受限回环HTTP结果，异步存储mock改为兼容errMsg结果。回归测试17/17、JS语法和1519项保护输入/API/候选/Git空索引检查PASS。修复后两次官方SDK探针均在currentPage约4.5秒超时，尚未安装桥或进入业务；按同错两次停止。无新凭据、无本地库/业务请求/远网/远端写入；家长员工实点、D106、公网认证均NOT_RUN。候选工程已关闭，末次复核15411/15412/56098/62399端口全部释放。Docker Desktop start回报已运行且Engine 29.9.1响应、容器0，但desktop status子命令仍报stopped，已如实记为状态面不一致。共享结果SHA-256 5EA91A2F91D6AF931DF9652D7B99A12054C0A1416352884A62FCF81293C50CB8；不重试同一currentPage超时；所有发布旗标NO。
2026-11-09 A1.541 后续本机视觉复核：结果 `artifacts/rc-a1541/result.json` SHA-256 `E24526294FFDCC0DD7E3E0DE76E0CC6A528BC1D8CF4CE620E51E2DB65B3ED338`；回执 `artifacts/rc-a1541/run/visual-ui-recheck-d7110ea1-b2c8-4f7a-b352-7dcf61de1e3a.json` SHA-256 `9452465587D86B6DC4B9EECE9FE1E089D27578FD4FF1FDEAC6C6341A74426D0E`。微信工具实际显示隔离候选访客首页 `pages/visitor/home/index`，0错误/3警告，未进行认证、业务操作或上传；公网请求情况未观测。工具导入候选时新增合同允许的 `project.private.config.json`，并把主 `project.config.json` 从基线 SHA `D98D186429805421F7FACF15BA38E6D71FC441CD3DD9EB36C771FD7990F517C2` 改写为 `76D788015E13ECD490BAF10E145B0A08CE9817856C3E44B7BA55AE1409D7A2BD`；123个小程序运行文件逐字节一致，候选完整性门禁FAIL。关闭窗口时检测到人工输入，未强行操作；待该门禁解除后先关闭项目、恢复隔离副本配置并复验，再尝试无凭据SDK探针。当前SDK `currentPage()` 仍未重试；所有发布旗标NO。
2026-11-09 A1.541 最终收尾：同候选官方SDK连接、AppID、访客首页、家长绑定页到达及本机合成 API 桥接验证通过；Mini候选矩阵SHA-256 E23736B7609C1ABBFA7F87CB191CC52C94D053788FD6478B49D409D3825B600E（124文件、26路由）前后不变。家长同意框未确认，未提交申请、未建立关系，也未进行员工审核、D106或公网认证。门禁信号 OBSERVED_UNCHECKED 于21:14:06写入，验证回执在21:13:25已因手动门禁超时结束，故点击信号未与运行关联；CUA界面观察到同意框仍未勾选、提交按钮禁用，但无点击后截图，不能据此确认产品缺陷。结果SHA-256 4D5BE2EE60BEC295835624ACCE4BEEE09D8CB7B854B732DBABE50A30F7CD38A6；回执SHA-256 6A0D1D5548CC1099E7CF9F6F974A97C74887B9BC001AE2AB3BDB705ED33B9033；桥接17/17、属性辅助函数2/2及清理检查PASS。Docker Engine 29.9.1可响应、活动容器0、停止容器3，5个Docker Desktop进程存在；但 docker desktop status 报 stopped，状态面不一致且未删除或启动容器。GitHub、网站部署、小程序上传均未执行，发布旗标NO。

CURRENT_WEB_PACKAGE=A1.540;STATUS=PASS_CURRENT_WEBSITE_LINUX_CANDIDATE_AND_SYNTHETIC_LOGIN;RESULT_SHA256=F6F6B2DDDB3E97517A8BBD8CDDCA6607E89B860738158003398049A92BC110BF;CONTRACT_SHA256=80669DFDACC3FFC0492AE633611041CDDEE000C57A50A1A3D44181626AC45E8F;REMOTE_WRITE=NO;RELEASE_READY=NO

2026-11-09 A1.540 收尾：当前 A1.539 两网站构建的 Linux 包打包、独立审计、实际隔离运行和浏览器点击通过。包 SHA-256 BE93153DFBBA0385A721356DCEB74126DC819D7733733F55B435D30989D29D71；Linux 7组/42次资源观测（24个不同资源地址），浏览器合法回跳及恶意next回退2例通过，无外部请求。1525项基线输入、43棵历史保护树及Git身份/空暂存区复核通过，相关服务/临时挂载/浏览器均清理；独立最终复核PASS。初始WSL服务崩溃记录保留，恢复服务后实际运行通过，系统根因未确认。未重复15项矩阵、未部署或上传；下一步同候选微信家长/员工实点、D106及公网合成角色同步。旧A1.538源码副本清理缺口单独保留。计划更新在最终保护复核完成后进行。
CURRENT_RELEASE_MATRIX=A1.539;STATUS=PASS_15_OF_15_WITH_POSTCHECK_RECONCILIATION;RESULT_SHA256=E23736B7609C1ABBFA7F87CB191CC52C94D053788FD6478B49D409D3825B600E;POSTCHECK_SHA256=D627773E1963F5B324C49BF0DBBEF7F70F38A5536A269E37D404F2A792E2EDAF;CONTRACT_SHA256=295EF1A2D65EB9B8A2D08E475D7793D4D1391CEF99C521C257EDBC3C54F18C4A;REMOTE_WRITE=NO;WEBSITE_RELEASE_READY=NO;MINI_UPLOAD_READY=NO;RELEASE_READY=NO

2026-11-09 A1.539 收尾：唯一15项实际命令全部退出0；原汇总在额外网站清单步骤误拒Next standalone正常内部链接，原失败回执保留。run/verify-postchecks.mjs补充验证一次退出0并独立复核PASS，265条链接全部仅指向各自standalone内部；网站清单两遍一致，API344 JS及Mini124文件/26路由/4许可证同源核对通过，1516文件/43保护树、Git、Next声明还原均复验，临时库/端口/进程已清理。完整本地矩阵已闭合；新网站Linux包对应验证、同候选微信家长/员工实点仍待完成。旧A1.538 c18源码副本清理仍未完成，未绕过工具策略。更新本控制面发生在所有输入保护复验完成后。
CURRENT_SHARED_API=A1.538;STATUS=PARTIAL_OLD_SOURCE_COPY_CLEANUP_ONLY;LOCAL_COEXISTENCE=PASS_13_OF_13;CURRENT_ATTEMPT_CLEANUP=PASS;OLD_ATTEMPT_CLEANUP=UNRESOLVED;RESULT_SHA256=C4AFE216DF07880846A436EA09C67DF5C8866EB20B1188565B97969786E3E822;CONTRACT_SHA256=FA3699099094BB9ED9BCFFAE04DC610091FCA4C2BE11A06FAC8798EA345D8874;REMOTE_WRITE=NO

2026-11-09 A1.538 续验完成：混合换行原始 SHA 的 RED 14/15 → GREEN 15/15；历史迁移 SQL 36 份未变。全新 UUID 临时库的 13 项共存检查通过：原管理员和餐单保持、冲突拒绝、种子幂等、家长申请、异校拒绝、员工批准、重复/过期审核拒绝、家长读回、会话注销。当前服务/端口/临时库/目录全部清理，输入复核通过。回执 coexistence-a27c3b92-9006-42eb-9159-2e39efbd8c28.json SHA CB9BC11390E4725262C5FA02CF5E2A3667DE68C921FA868FA1543CD739621374。旧 c18 源码副本目录只读保留，已被拒绝的删除不重试；旧清理缺口不与新成功混同。网站/小程序/总体发布仍 NO；下一步更新当前候选的唯一 15 项矩阵及同包微信实点证据。
CURRENT_GITHUB_REFRESH=A1.537;STATUS=PASS_LOCAL_GIT_CANDIDATE;TREE=55023b9e76b244d868af05c8542e7a39a3551d47;RESULT_SHA256=935B89AE0B448687EE60F6E8E496B7C262E3DA22A73F2862FE8F924202E56DE6;CONTRACT_SHA256=9C45760F4017E0C8517E45D2AC170E4D200F97F77BA899713218BC211596DA74;REMOTE_WRITE=NO
CURRENT_WEB_CANDIDATE=A1.536;STATUS=PASS_LOCAL_LINUX_WEB_CANDIDATE;RESULT_SHA256=04EE7C28EFB65F9B7407E4AAFD5D7564C7AF2AC3F1F1DC4202D0A3BB250C4D89;CONTRACT_SHA256=5EA1366F193A0BACD78984047D7C95E226D9154BAA0A923DF528E0337F9FEE65;WEBSITE_RELEASE_READY=NO;MINI_UPLOAD_READY=NO;RELEASE_READY=NO
CURRENT_WEBSITE_NEXT_TASK=A1.535;STATUS=PASS_LOCAL_ADMIN_HOME_CONTENT_TO_VISITOR_PERSISTENCE_E2E;PREVIOUS_TASK=A1.534_FAIL_REVIEW_METADATA_ASSERTION;A1534_CONTRACT_SHA256=0CFC9EB198EA90B136945DA5BE78A09D7BA89B815614F92F5DCEAB1B47E7679B;A1534_BASELINE_SHA256=CABC64823D54FD0272CBB159AA6A0C1377CAA222924699FE5C6A50A389323634;A1534_RESULT_SHA256=1AE5979CA375D83C0716271943A6802C70C5B5EF266F57FBCB930FB64CA81A44;A1534_VALIDATION_SHA256=30BDA90A020EF1C8C253C9333BE9B5CF6ECA79E608E874A100356009F209111A;A1534_ROOT_CAUSE=ASSERTED_NULL_BUT_SCHEMA_DEFAULTS;A1535_CONTRACT_SHA256=F63A724CB14E883208DB55497D6C8CDEEE4438A64BE3772BE3DC80ADA3F0AE08;A1535_BASELINE_SHA256=AABC1CEBC361C47E6AEEB735E1E92648BFA1CEE3FBAD7AD8E54F1146B089ABA3;A1535_RESULT_SHA256=CCA751DFCFC2EF1BD6C3919001468128960800864213E35EE41D0BC9D1225BBA;A1535_VALIDATION_SHA256=414391F7C536FAC1591F13459F2CB815DCDD1510D69ECDB471F910A4BBE09AFA;A1535_CHECKS=11_OF_11;A1535_REMOTE_WRITE=NO;A1531_CONTRACT_SHA256=2440E1E20B87B7138F23BFC253D0EC31FBE87C363539725B87021D05FCC10293;A1531_BASELINE_SHA256=54A73D01E2D241462B1824D7B91FEAF795D99A1C8D7A30F886DAD671C02E3A67;A1531_VERIFY_SHA256=A03F2B3F68510112E99A554F5429DF11B1C65B178AA3FCAD4AD656249A79980B;A1531_RESULT_SHA256=01DFFC97B8605E1DAFBB1FA0430E2E68CABB9C4007116B6370C7C0ED608CE77B;A1531_VALIDATION_SHA256=E00EF97A223E98F6BFC0E378C0F81008775663C39003760A652D13F8F5B3341D;A1531_MIGRATION_OUTPUT_SHA256=E86A62FBB518163D1262F091C9725D6AD83C61610D29C1E4C92610E2303AB9AB;A1532_CONTRACT_SHA256=0FB6F36D83B3E01E10457D847F98924E5FCFEE54CD5D83430760F4504BA91C2D;A1532_BASELINE_SHA256=B5866E53E9DE96988ACC736CBFA66FBD91A4EF87B3965F063F7F22F52679F151;A1532_TDD_RED=EXPECTED_FAIL_MODULE_NOT_FOUND;A1532_TDD_GREEN=PASS;A1532_RESULT_SHA256=04FF8BC357BDD6153033110FCA5907B927A25CEAD7EF39D145987164DA4973D7;A1532_VALIDATION_SHA256=2C7D2FA20543D82FDD6C3011D7E7BD7A54B392DE2442D3AB8EFB6C1A2657BF5F;A1532_MIGRATIONS=36_OF_36;A1532_API_OUTPUT_SHA256=323D3CD2FDF85E4E12684B481D2551C3A077CEA7A43EE2F5C3DA4A60BC032ED4;A1532_REMOTE_WRITE=NO;WEBSITE_RELEASE_READY=NO;MINI_UPLOAD_READY=NO;RELEASE_READY=NO
CURRENT_WEBSITE_NEXT_TASK=A1.530;STATUS=IN_PROGRESS_LOCAL_POSTGRES_HOME_CONTENT_E2E;PREVIOUS_TASK=A1.529_PASS_LOCAL_FRONTEND_PACKAGE_AND_RUNTIME;A1528_CONTRACT_SHA256=233F84FC51412B446E416A3924FDDE1A0CF6B8BBF1CAD739CF6FD6A7EBF26CF8;A1528_BASELINE_SHA256=A565A08ED7F8F6968F409D093BC770543C64A7AF4E4F25D69178A0E0ED940C09;A1528_RESULT_SHA256=ED73C6A17AFA69DE12A2762A88582C552BC6A657F9BA5B0D3697A17DB9AB473F;A1528_VALIDATION_SHA256=CBE0C3D36DCEF7AE0DFD73F3B6E0E3D894AD2575D49AFA58D97647390544C130;A1528_PARTIAL_ARCHIVE_SHA256=DE9D78A7D6D56DCE25DFE82B84168D567BBED119971DA7657C85B7EFC60D5899;A1529_CONTRACT_SHA256=015650914F3DABB869978BAD55456504C13597AAAAB89F0B5FAF80ECC78540C3;A1529_BASELINE_SHA256=5A5016A27EDC13E03C4C2E188996111869BAB39BBFA37C5091097DF26EEC02DC;A1529_TDD_RED=EXPECTED_FAIL;A1529_TDD_GREEN=PASS;WEBSITE_RELEASE_READY=NO;MINI_UPLOAD_READY=NO;RELEASE_READY=NO;A1529_ARCHIVE_SHA256=F0CEA465016920FCBE4F9D54DD76C35522F9D0A5C558F66E5812483E65C14086;A1529_MANIFEST_SHA256=56F13F679E29A073BD8A6AC7EE0BC45C9545C949BD494F248932D388957F09B0;A1529_RESULT_SHA256=3D7550A506D8508B7F292AB1C3049FCF25B31F3DB6E170B7EA6943DE2C8F6DDD;A1529_VALIDATION_SHA256=6C7E0C1C93A4BE4C19BEDE260A9AB1D41B1F600EF11F0EF26A536FA7E0E15144
;A1530_CONTRACT_SHA256=5D677FBA49CA6AA0F4EAC0932F078D4996CE6D0A2F7742F04A1FD2AD123AA40A;A1530_BASELINE_SHA256=0CB652BA9A65F774EE7730E510B8A496ECB0E15DBB336E0323ABC6A91451DECD;A1530_SCOPE=LOCAL_NEST_POSTGRES_HOME_CONTENT_E2E;A1530_REMOTE_WRITE=NO
CURRENT_HOST_PREFLIGHT=A1.557;STATUS=PARTIAL_READONLY_14_MATCH_1_UNKNOWN;UNVERIFIED=API_GATEWAY_TEMPLATE_DIGEST;HOST_RECEIPT_SHA256=FDDF98A3DD49BD13CF7F81A8C2F5BF738792A1976F82F6B0844F9846E3D693BF;LOCAL_RESULT_SHA256=D4B5954EB1C5BB12575A1B55DEF0C5060F6CE9DAA926654BBAD64899884A2B63;CONTRACT_SHA256=2269FA184B57192459BEF1F06B65ECD9D7F7898E05A982A0C1E90731CB9B0BBD;REMOTE_WRITE=NO;RELEASE_READY=NO;PREVIOUS_BATCH=A1.520;BASELINE_SHA256=1164E2B36AA39279D2518FEFC7E1A80E7E5E6CC2E435CE7383EB5FDE309559E8;PREVIOUS_STATUS=PARTIAL_READONLY_14_MATCH_1_UNKNOWN;VALIDATION_SHA256=9EE0D5D62A84C2A4157A79D0B6FA2E900CFD18AF9A821749913C79134AC7538A
CURRENT_PRISMA_BINDING_TRIAL=A1.519;STATUS=PASS_LOCAL_PRISMA_TARO_BINDING_APPROVAL;RESULT_SHA256=2076792019D40A04CB61344AA055E36D51FA8DEFE7F4C312B71F88CD5246DE44;CONTRACT_SHA256=C9270E3EC00C42B8550C8581763E4112F185E91B4994B3129768E27658ABC1E2;BASELINE_SHA256=3CEF829A474F0DF4B6CB8DF0E6ABBBEBAB80A0D7D69C2B12D19F15CAEA734E6B;RELEASE_READY=NO
CURRENT_LINUX_WEB_PACKAGE=A1.518;STATUS=PASS_LOCAL_LINUX_X64_UBUNTU_24_04;ARCHIVE_SHA256=B51810339049021F3AC5527626620892B894181608D226773C7FB9A641DAF65B;RESULT_SHA256=9F84EE0B1523F55D1A600BD474AE77B47FE4F28849A39CF0A015DACC75109F76;CONTRACT_SHA256=028A79E271E17470EE08FC478C324CE4A307973E0F7F0383FAB743AE8F357AA7;BASELINE_SHA256=B53A9C9873E4929043B24C31A779CC33A744CD0DC829879242AAC949BD1D92A2;RELEASE_READY=NO
CURRENT_GITHUB_REFRESH=A1.517;STATUS=PASS_LOCAL_GITHUB_SOURCE_PREVIEW;SOURCE_COUNT=1486;DELTA_FROM_A1484=5;PRESERVED_REMOTE_ONLY=76;TREE=22451206b0be3dea8d193db1202c13838ccbf2e2;RESULT_SHA256=9BED36CD0A7D8B1CF22DB9BF3DB8FE9006D721579E361BD8BE8BF65989B31870;CONTRACT_SHA256=6F2C85EF6AC72680644838E1B1754DFDAC049EA1E079553945299D3E4A065034;BASELINE_SHA256=9AFB998EBFD4EF25775CF042D2D5DC0CD32C92A66BD99A0E112F799065A07D6E;WRITE_SET=artifacts/rc-a1517/contract.md;RELEASE_READY=NO
CURRENT_MINI_EXACT_SIMULATOR=A1.516;STATUS=PARTIAL_ANONYMOUS_VISIT_PASS_REPEAT_UNSTABLE;RESULT_SHA256=C62263B88AF84488D637D218F85458CF1838A026E2A50A286EED7548CCC98E0C;CONTRACT_SHA256=91338E2B782695CFF7B74EA75B4F7F81894966605CCF4885C65EDA157743E5F7;MATRIX=A1.515;RELEASE_READY=NO
CURRENT_CUSTOMER_MATRIX=A1.515;STATUS=PASS_15_OF_15;CUSTOMER_PACKAGE=PASS_A1499_ALL_124_FILES;MINI_ROLE_UI=OPEN;RESULT_SHA256=F5FEDF68BECEAEC9D6FBCD99A0165B9EEF4B9764007B11E9EF6BCD133DB2298E;CONTRACT_SHA256=045253A7F1DE84DE8213CBBCB3027C794C8A50527194BD320631244E90625A17;WRITE_SET=artifacts/rc-a1515/contract.md;RELEASE_READY=NO
CURRENT_VISITOR_RUNTIME_AUDIT=A1.514;STATUS=PASS_4_OF_4_LOCAL_VISITOR_RENDER;RESULT_SHA256=70D381B6C20DE0CE32D47D44AB30E2EA2F59755DAE1AB330429342D019B5A994;CONTRACT_SHA256=43673C99C377E5A298B39F92EBF0AFA142F40D6C0A551A5F7E60F042A250DEA4;BASELINE_SHA256=506657311FCF0640DD73859ECA22EBB0529D0473B7C1424146227A99BFF3EC63;WRITE_SET=artifacts/rc-a1514/contract.md#Exact-write-set,PLANS.md,docs/exec-plans/active/project-completion.md;RELEASE_READY=NO
CURRENT_MINI_TEST_AUDIT=A1.507;STATUS=PASS_TARO_EXISTING_SUITE_233_OF_233;TEST_FILES=36;TESTS=233;PASS=233;FAIL=0;SKIPPED=0;WARNINGS=25_MODULE_TYPELESS_PACKAGE_JSON;CONTRACT_SHA256=32DFEF66922C50B525CEF42669D74216BDEA2A2FBC6883405533FCBF1B7483D8;BASELINE_SHA256=62C9B8B78B5EFC3051D0B4D313A90A96D8D6502755AC8FB3BEC82E8A3EAA10C6;OUTPUT_SHA256=6C4F9E75CC8F28347785588A792BC3509ADFF90DEADE675C644EDDDBC431C325;RESULT_SHA256=A2601ACCB579E928AD7A5501118A4DE11C99D24AAA09CCF29F02D78BFE40AA94;VALIDATION_SHA256=D148A8BE295EFF3714822E907EEE47E47E7662F83D017BDA36FBA07F47431CDF;PRODUCT_CHANGES=NONE;RELEASE_READY=NO
CURRENT_MINI_TEST_AUDIT=A1.506;STATUS=PARTIAL_NODE_TEST_DIRECTORY_ENTRYPOINT_UNSUPPORTED;TEST_FILES=36;FILES_DISCOVERED=0;CASES_RUN=0;ERROR=MODULE_NOT_FOUND;CONTRACT_SHA256=4BFF4C50B9E36DD993B99D1B0DD13C7F327B8126814935251ACA2B26D8914235;BASELINE_SHA256=5A1BDBDC4F5C422114F8156B27EEF32F16FD2C946F3A096FFE58279C1DC87BD4;RESULT_SHA256=49E62C36D827260C3C8F89289921066A3381A1442438718E2255A8804FE9C138;VALIDATION_SHA256=B46EAAAC480FB61EC7EBE8F73B89B5E9D6962124D0D432C0E97238CBAB26F957;PRODUCT_CHANGES=NONE;RELEASE_READY=NO
CURRENT_MINI_BINDING_CLIENT_API_FLOW=A1.505;STATUS=PASS_LOCAL_SYNTHETIC_CLIENT_API_INTEGRATION;CHECKS=6_OF_6;API_RUNTIME=A1.503_A1.504_BYTE_IDENTICAL_344_FILES;WECHAT_AUTHENTICATED_UI=NOT_RUN;COZE_AUTH_REVOCATION_OWNER_REPORT=MANUAL_REVOKE_CONFIRMED_BY_OWNER;WECHAT_REQUEST_DOMAIN=HTTPS_API_PRESENT;CONTRACT_SHA256=0F8CA5A9D8B8E5C31958D067A2E46B7C315B20CD2968E8913FE5D37C97DF9B94;BASELINE_SHA256=09EF6C12C124E2FE5E327BE500B80F80452512CAFD97F10AFCC10207295F0C04;RESULT_SHA256=7F549E0B458B08AD9CFC8840D9AD5CCA14810D252DA8500038ECF8E8484C1696;VALIDATION_SHA256=F7B92B13287284512B7CF9F58A9E6391C7A5473E71ABB75C6EE56F53BE66C936;WEBSITE_RELEASE_READY=NO;MINI_UPLOAD_READY=NO;RELEASE_READY=NO
CURRENT_MINI_LOCAL_ROLE_UI=A1.501;STATUS=PASS_LOCAL_SYNTHETIC_PARENT_STAFF_BIND_UI_FLOW_WITH_LOCAL_FIXTURE_GAP;PACKAGE=apps/mini-program-taro/dist-rc-a1501-localmini;FILES=124;BYTES=2079061;ROUTES=26;LICENSES=4;API_FLOW=6_OF_6;DEVTOOLS=PASS_PARENT_SUBMIT_STAFF_APPROVE_PARENT_APPROVED_READBACK;PARENT_LEARNING_FIXTURE=LOCAL_404_PROVIDER_NOT_INJECTED;CONTRACT_SHA256=DD073C7C14CDDCBEDCA5EDD46EF227E13A7CE73FA0C47E28AE8299BA24AB995B;BASELINE_SHA256=86E7A7E19090EFE34B8494FD7E09F463E4FF64E717D86E90A9497CDB09B95CE9;MANIFEST_SHA256=7300FFCE7AAD5F6A3C4477B07284D527D3E4FB13AACE89F4CA994A50CE747E66;RESULT_SHA256=237F6DD38581CDB403FE94D05B0DCFA37A66A6F4664144A9621C97BACE0C8D75;VALIDATION_SHA256=F2AA98A46A6E53BBCF04B0C9AC70C3D861D9DA4F8C67257C392F163BA37A9FAA;REMOTE_WRITE=NO
CURRENT_PARENT_LEARNING_LOCAL_UI=A1.502;STATUS=PASS_LOCAL_SYNTHETIC_PROVIDER_AND_WECHAT_PARENT_LEARNING_UI_RECHECK;CONTRACT=artifacts/rc-a1502/contract.md;CONTRACT_SHA256=F50CDA942230571E2396F7F0437AF769A751EC94FD9978FE5ACE491F43ABAD25;BASELINE=artifacts/rc-a1502/baseline.json;BASELINE_SHA256=B1055B5B0CC5E81B51A522C90BA2B96031AF5B6DB0B1F7FA2A5E56CC2D286340;TESTS=1_OF_1;DEVTOOLS=PARENT_HOME_EMPTY_STATE_CONSOLE_0_ERRORS_0_WARNINGS;DEVTOOLS_WINDOW=CLOSED;API_PORT_4319=STOPPED;PACKAGE=124_FILES_26_ROUTES_4_LICENSES;MANIFEST_SHA256=7300FFCE7AAD5F6A3C4477B07284D527D3E4FB13AACE89F4CA994A50CE747E66;RESULT=artifacts/rc-a1502/result.json;RESULT_SHA256=AF18A1987AA64CDB0D7D884BF7FADC01C95667CEAA4274062B6331B7D6E5DD72;VALIDATION=artifacts/rc-a1502/validation.log;VALIDATION_SHA256=2B68E6E301D1823FCFB62096DF55B2B4183760BB4EF3BE175751D354F934E981;WRITE_SET=PLAN_AND_LOCAL_TEST_FIXTURE_ARTIFACTS_ONLY;EXTERNAL_WRITE=NO;RELEASE_READY=NO
CURRENT_PARENT_BINDING_OPTIONS=A1.500;STATUS=PASS_LOCAL_SYNTHETIC;ENDPOINT=/parent/student-options;SCOPE=TRUSTED_SINGLE_ACTOR_TENANT_CAMPUS;API_TESTS=5_OF_5;MINI_CLIENT_TESTS=12_OF_12;CONTRACT_SHA256=137085B626C546F65A1AF34408F758A0155B90617F9CA2207F41DAB086FD197F;BASELINE_SHA256=6EA6E54A9089BD6E9AD48FA667BA367405A78B2267507E892DC9348F1B6CEDED;RESULT_SHA256=C37C4DFEC7BE059632E1C83DA7DF24CAF960687A4DE7BBA4C916C362122BB4D1;VALIDATION_SHA256=A22B9672C14F51BAC4CB7AC3AE3F3E577563EE959841D17D3AD7F6456884C769;REMOTE_WRITE=NO
CURRENT_WECHAT_PUBLIC_REVIEW=A1.491;SAME_PACKAGE=A1.494;STATUS=PASS_PUBLIC_ONLY;AUTHENTICATED_ROLES=A1.498_PASS_LOCAL_API_TO_TARO;WECHAT_AUTHENTICATED_UI=NOT_RUN;PUBLIC_EVIDENCE=artifacts/rc-a1491/result.json;PUBLIC_RESULT_SHA256=39246A75E3FFC47B0BE540009672031C5667349538BEF7E5AE2934E69402C403;AUTH_EVIDENCE=artifacts/rc-a1498/result.json;AUTH_RESULT_SHA256=067BD69FD83AC238563927A7C9A2ABAB99B2A6663A8DD5B489C79BF1C7D107A6
CURRENT_PARENT_STAFF_LOCAL_FLOW=A1.498;STATUS=PASS_LOCAL_SYNTHETIC;FLOW=PARENT_SUBMIT_STAFF_APPROVE_PARENT_READBACK;CHECKS=41;CONTRACT_SHA256=4067B30D21F73EE96997D13CE0DA061A62F58A6631B0553711B182F3385C2DA5;BASELINE_SHA256=774CF60C7615A06339ABD34354764F5896A6481D18434EE0B787FDB6F951243B;EVIDENCE=artifacts/rc-a1498/result.json;RESULT_SHA256=067BD69FD83AC238563927A7C9A2ABAB99B2A6663A8DD5B489C79BF1C7D107A6;VALIDATION_SHA256=353B6DC5D6FA400C56DCA9876009373DDC68870A3753B62B6B7D7DF60F4B3116;REMOTE_WRITE=NO
CURRENT_MINI_AUTH_LOGIN_COPY=A1.499;STATUS=PASS_COPY_AND_ISOLATED_TRIAL_BUILD;WECHAT_VISUAL=NOT_RUN;CONTRACT_SHA256=07321326E10063C5D25A4ADEB4F25BE911A1E81EE6D559EA2D2DB45B214C3724;BASELINE_SHA256=ACB197139AF6B122B9276A86DFAA62722B51F37A5AC1C68D9607261F849D4099;PACKAGE_MANIFEST_SHA256=DECA9982C8FD76079918DDE4B3B453D89F235BF20402ACBCCAD01A0A684C81A6;EVIDENCE=artifacts/rc-a1499/result.json;RESULT_SHA256=2D42D13BEE1C8788A2CFD221F85E975412A35E35382B0767649E3214846EB8FE;VALIDATION_SHA256=6C6FD2E90E5C6304FA63DE32B9E08BE4148FA852A0CCB9FBBEB383F89B0150D3;REMOTE_WRITE=NO
CURRENT_CUSTOMER_MATRIX=A1.494;STATUS=PASS_15_OF_15;WECHAT_ROUTES=26;MINI_RUNTIME_FILES=123;LICENSES=4;URL_CHECK=ON;CUSTOMER_ARTIFACT_SHA256=AF0F5DA47DBFB0ADAB4E12DA63CE944006B8FF8EFDB90F80BF33694A6343DDA5;EVIDENCE=artifacts/rc-a1494/result.json;RESULT_SHA256=20681BCC193E35194F04492E00D1BA7CF6F191D914EE087CDA21BB8B40030570
CURRENT_LOCAL_REPAIR=A1.488;SCOPE=PRISMA_STAFF_OWN_HEALTH_DRAFT_READBACK;STATUS=PASS_LOCAL_ONLY;DRAFT_RELOAD_HTTP=200;ROLE_FLOW=10_CHECKS;CLEANUP=VERIFIED;ONLINE_ROLLOUT=NO;EVIDENCE=artifacts/rc-a1488/result.json;RESULT_SHA256=261BCC2C8BFF07D2919EB55BDD243F599D6291B7FD0361281751EFD79756E59F
CURRENT_LOCAL_ROLE_FLOW=A1.489;STATUS=PASS_LOCAL_SYNTHETIC;DRAFT_RELOAD_HTTP=200;STALE_DRAFT_REJECTED_HTTP=404;CONCURRENT_DUPLICATE=ONE_SUCCESS_ONE_409;ROLE_FLOW=10_CHECKS;CLEANUP=VERIFIED;WECHAT_DOMAIN=PASS_DIRECT_WECHAT_READBACK_5_DOMAINS_4_PRIOR_RETAINED;EVIDENCE=artifacts/rc-a1489/result.json;RESULT_SHA256=10D0159770FC90FEBBF1A682A4B3A13442F493EB1304B5C8519C3361C9EDE688
CURRENT_API_RUNTIME_OVERLAY=A1.495;STATUS=PASS_LOCAL_ONLY;BASE=A1.485;SOURCE=A1.494_COMPILED_API;RUNTIME_FILES=118;CHANGED_MODULES=1;ARCHIVE_SHA256=A49F7E0CD72428469D9D0000BF8D84463545C882B60806D2E8461931FD871492;EVIDENCE=artifacts/rc-a1495/result.json;RESULT_SHA256=3B5049960F61A4539F78FBBEAD282BF853A14E1D445F6127E76BA8A8A19A7045;REMOTE_WRITE=NO;CONTRACT=artifacts/rc-a1495/contract.md;CONTRACT_SHA256=9BBA0675D69CF63E9680E912BB180136CC853DC17BB94B21EED498FBBA3F3017
LOCAL_TRIAL_API_PACKAGE_CANDIDATE=A1.496;STATUS=PASS_LOCAL_CANDIDATE_PACKAGE;BASE=A1.485;OVERLAY=A1.495;ENTRIES=6255;FILES=5975;SYMLINKS=280;CHANGED_FILES=1;ARCHIVE_SHA256=729BE903EA9929C193C4DA824CBE4E85C8C546EC80E7182A1CD4359E853052ED;MANIFEST_SHA256=C1555D906AE0FC0A1913E93A463899C435418DBA099FE8DC0FDB153F17C1E6E1;EVIDENCE=artifacts/rc-a1496/result.json;RESULT_SHA256=55214B492B3130E67408C943B091E50DCE90E14E2C979C0E7059664FC6433A8A;REMOTE_WRITE=NO
CURRENT_HOSTED_API_REFRESH_TOOL=A1.497;STATUS=PASS_LOCAL_ONLY_PREPARED_NOT_EXECUTED;BUNDLE_SHA256=6C6560C82453C8EDEF93084F191B46069958D58B73217BCD31B2E675406C0744;MANIFEST_SHA256=0BEB040AB9748B586D473F45522D03239D4726ED9F5B1C39CD9D7652C2EFD86F;CONTRACT_SHA256=2C66817719E56258720607DCFF046D32BDB6E093105E3A00C612035F14A11E5B;BASELINE_SHA256=3E19F37CB8F80BF8365B0B1AF4F6809373C4E12302E6D23FC1665661333BD82E;EVIDENCE=artifacts/rc-a1497/result.json;RESULT_SHA256=5962B99E31F333FAE62E0774511418B84F90C255E986FAFBA50EF146C43921BA;VALIDATION_SHA256=B20AFE9E6A3D144969E720368090A7F8D646B18370BBF25A36E562B521986D08;TESTS=7_OF_7;BUNDLE_ENTRIES=4;OVERLAY_ENTRIES=1;REMOTE_WRITE=NO
A1488_WRITE_SET=apps/api/src/modules/health-incidents/prisma-health-incident-review.service.ts,apps/api/test/prisma-health-incident-review.integration.test.ts,apps/api/.dist-rc-a1488-api/**,artifacts/rc-a1488/{verify.mjs,run/**,result.json},PLANS.md,docs/exec-plans/active/project-completion.md
CURRENT_TRIAL_API_ACTIVATION=A1.486;STATUS=PASS_PUBLIC_SYNTHETIC_TRIAL_API;OWNER_EXCEPTION=EXISTING_HOST_SYNTHETIC_API_ONLY;ANONYMOUS_ME=401;PUBLIC_MEAL=200;PUBLIC_HEALTH=404;INVITE_LOGIN_LOGOUT=PASS;WWW_VISITOR=200;EVIDENCE=artifacts/rc-a1486/result.json;RESULT_SHA256=9628C72C1EEE59DEA2950AC8C6DBC9A417925958C05B6D1C6B9443401DB6A70A
CURRENT_TRIAL_BACKEND_PACKAGE=A1.485;STATUS=PASS_LOCAL_ONLY;API_CHECKS=20;BOOTSTRAP_CHECKS=14;LOCAL_HTTPS_CHECKS=11;REMOTE_WRITES=NO;EVIDENCE=artifacts/rc-a1485/result.json;RESULT_SHA256=D87960CA3A0C032DA5AB25C8612EE776959063CF7DABE1DF1CEEACBC5A49C2DF
CURRENT_GITHUB_SOURCE_PREPARATION=A1.484;STATUS=PASS_LOCAL_OVERLAY_PREVIEW;FILES=1486;PRIOR_PATHS_PRESERVED=76;TREE=75cc6d1de0154a5b015c5259fd095a169c929ba0;UNRESOLVED_SCAN_FINDINGS=0;REMOTE_WRITE=NO;EVIDENCE=artifacts/rc-a1484/result.json
CURRENT_LOCAL_INTEGRATION=A1.483;SCOPE=LOCAL_TRIAL_API_AND_PUBLIC_MEAL_VERIFICATION;STATUS=PASS_LOCAL_ONLY;REAL_BACKEND_HTTP_CHECKS=18;TOOL_AND_PARSER_TESTS=9;REMOTE_TLS_BATCH=A1.482;EVIDENCE=artifacts/rc-a1483/result.json;RESULT_SHA256=B6FA47602F4A9D74865646E51CD877D3814CC424FA9A6B26C6C3145FC8079594
CURRENT_TRIAL_PREPARATION=A1.482;SCOPE=INSTALL_AND_VERIFY_API_TLS_ONLY;STATUS=PASS;INSTALLATION=PASS;PUBLIC_TLS=PASS;API_HTTP=404;WWW_VISITOR_HTTP=200;TRIAL_BACKEND_EXPOSED=NO;EVIDENCE=artifacts/rc-a1482/result-final.json;RESULT_SHA256=2183C79592D9AD99FE074C15E1B283ACE164E197A00540D90A60F4BD5E5809CF
PREVIOUS_TRIAL_PREPARATION=A1.481;SCOPE=API_CERTIFICATE_AUTHORIZED_DNS_VALIDATION_AND_ISSUANCE;STATUS=PASS_CERTIFICATE_ISSUED;API_TLS_INSTALLATION=PENDING;EVIDENCE=artifacts/rc-a1481/result.json
PREVIOUS_TRIAL_PREPARATION=A1.480;SCOPE=VERIFY_PUBLIC_TARGETS_AND_EXPLICIT_TRIAL_MATRIX_MODE;CONTRACT=artifacts/rc-a1480/contract.md;STATUS=PARTIAL_DNS_PASS_API_TLS_FAIL;EVIDENCE=artifacts/rc-a1480/result.json
OWNER_DNS_EXCEPTION_2026_11_02=ADD_ONE_A_RECORD_AFTER_CONFLICT_CHECK;ZONE=enhe-tongxin.com;HOST=api;TARGET=121.4.253.51;LINE=DEFAULT;TTL=ZONE_DEFAULT;AUTHORITY=EXPLICIT_OWNER_REPLY_AFTER_TARGET_REVIEW;SCOPE=DNS_ONLY
CURRENT_LOCAL_MATRIX_ATTEMPT=A1.478;SCOPE=SINGLE_LOCAL_15_STAGE_RUN;DB=NATIVE_POSTGRES_16_14_PRIVATE_EPHEMERAL;STATUS=PASS;PASSED=15;FAILED=0;NOT_RUN=0;DB_CLEANUP=VERIFIED;PROTECTED_STATE=VERIFIED;CONTRACT=artifacts/rc-a1478/contract.md;RESULT_SHA256=8641BAE30EAB6AA4400264B39D83FF01B171CC2C0EC328847B310C9283963D16
PREVIOUS_LOCAL_MATRIX=A1.477;PASS=7;INTERRUPTED=1;NOT_RUN=7;STOP=RUNTIME_MEMORY_PRESSURE;DB_CLEANUP=VERIFIED;PROTECTED_STATE=VERIFIED;EVIDENCE=artifacts/rc-a1477/result.json
PREVIOUS_LOCAL_MATRIX=A1.476;PASS=7;FAIL=1;NOT_RUN=7;STOP=USER_WEB_LEAVE_TEST_ORIGIN;DB_CLEANUP=VERIFIED;PROTECTED_STATE=VERIFIED;EVIDENCE=artifacts/rc-a1476/result.json
PREVIOUS_LOCAL_MATRIX=A1.475;PASS=7;FAIL=0;NOT_RUN=8;STOP=BROWSER_STAGE_DEFINITION_CHANGED;DB_CLEANUP=VERIFIED;PROTECTED_STATE=VERIFIED;EVIDENCE=artifacts/rc-a1475/result.json
PREVIOUS_LOCAL_MATRIX=A1.474;PASS=7;FAIL=0;NOT_RUN=8;PROTECTED_STATE=VERIFIED;ORIGINAL_CLEANUP=UNVERIFIED_DOCKER_DAEMON_STOPPED;LATER_LABELED_CONTAINERS_ALL_STATES=0_2026_11_02_1509_LOCAL;EVIDENCE=artifacts/rc-a1474/result.json
CURRENT_RELEASE_OBJECTIVE=WEBSITE_AND_MINI_RELEASE_PREPARATION;STATUS=PASS_A1_513_LOCAL_EDGE_RENDER_AND_ROUTE_COMPAT_AUDIT;LAST_BATCH=A1.513;A1_508_CONTRACT_SHA256=F6B4607C1E15FAF57DF4C6802666A05A0376FAF1AD6AF066DDDF13BA5A60D3DD;A1_508_BASELINE_SHA256=319BF037E777481CA6CD6618708F893F5CFE52FAAA22DC17A93477CF619E2F20;A1_508_RESULT_SHA256=2532212DCD5DE63E0463D732A76470F66D750D1075912BE5D14BEEE55B180A7D;A1_508_VALIDATION_SHA256=F0539A64E48B1F0CA85E985BD51562564091264ED9EDB72C75453AF3624EC486;A1_509_CONTRACT_SHA256=764B67FCB32AB84B6E07D58F6E382B58C79EF18618EC7CFEE0BC96EB457BDBCA;A1_509_BASELINE_SHA256=FDEF5E5F02E3935A145EFE00E77899414D3EC4DA022DAA494548DD827C5EE84E;A1_509_SCRIPT_SHA256=08CADBAEABF992349874847DD3E5524EAA958E8BAF24179FDC5C2C82EC074A65;A1_509_RESULT_SHA256=E56EE4BB6E8573EF4012370AE8374C4138C4611F9D251301A4B4BAF4C0E96833;A1_509_VALIDATION_SHA256=5CD6F58D1EC5FC787A0F25B0D9C1C13B74203A4A9FB3BFDE0A11291696BDB320;A1_509_ROUTE_RESULT=ROOT_307_VISITOR_200_ADMIN_INSTITUTION_200_USER_AND_ADMIN_STATIC_200_ADMIN_API_PROBE_JSON_404;A1_509_ORIGINAL_BUILDS=UNCHANGED;A1_509_LOOPBACK_CLEANUP=PASS_NO_LISTENERS_OR_PROCESSES;A1_510_CONTRACT_SHA256=C51C508166E7851D829C736242D021BEF90EF8019DDC92B4BC581274C5B0CCF3;A1_510_BASELINE_SHA256=A40E33AE81D2AD12DB67C913E46106E7E61FC4F4A11088AAF182588104AD5864;A1_510_RESULT_SHA256=C9B69EBA0A6052FA807ACDC93C640E70F1024A8B8C0559974BA86F896AC9C711;A1_510_VALIDATION_SHA256=673C6C50E119E2F139435116C9719CAE925DD2BFBE9ABB0561E2B85811B6BB7A;A1_511_CONTRACT_SHA256=20CEA3DC60BA0BC7FFEA0BB61FFE06DD11BDEEBA8D3FFA0587B21FD492E6FC8A;A1_511_BASELINE_SHA256=BC1B7CB9ABD69BA2E7A759B6539F3E7F07DADD03E760D69A89657376DCC6733D;A1_511_SCRIPT_SHA256=85E979BA4F3A1ECD14CBCCA975C8975A95F699EFAABD39B796E67D2CDFFCC2D8;A1_511_COPY_INTEGRITY_SHA256=414DF08169FAE9D1735CDFC54CA3ADE791EC8D1B3912556D465B4C7470278B08;A1_511_RESULT_SHA256=901BA3279BDEE68EF2CAA67B2B90DE8E62924BB3B73DD0A8A5E052E48766884D;A1_511_VALIDATION_SHA256=48040D6421A7993965419D3393D7163C6435EF88D19C3CD0D34145CC68D5CE31;A1_511_ROUTE_AUDIT=PASS_USER_8_ADMIN_10_ALL_MATCH_EXPECTED_UPSTREAM_SHA_ZERO_MISMATCH;A1_511_CACHE_NOTE=PREEXISTING_A1509_STANDALONE_ROUTE_CACHE_DIFFERS_FROM_PRERUN_RECEIPT;A1_510_FINDINGS=ROOT_BUILD_OMITS_USER_AND_ADMIN_NEXT_BUILD_NEXT_START_MISMATCH_STALE_TASK18_VERIFIER_NO_TRACKED_DEPLOY_MAPPING;A1_512_CONTRACT_SHA256=8D502667AF69B060EB6CFED46767F5C9F843AD1EE0A9B5E28284EA4A5760B335;A1_512_BASELINE_SHA256=175A8CE0DA65865E2CD1C6AC8BD63BAA8A45CF73888E30961CA215DF862A036A;A1_512_SCRIPT_SHA256=6B50C427543D9065182533BEE7C58E31EA2C8CCADDC7C34A4AF09BC8BD17FD02;A1_512_CANDIDATE_SHA256=F489C827B93FCDB8D1FEF2561B51D28B4931AA949E05432C74A11577322FDBF1;A1_512_MANIFEST_SHA256=BA7AB660925F0E2A6F1EA0B995D82B835FA5C0D572BA85D254410A9140EA2533;A1_512_RESULT_SHA256=4F39FE7F10EAE5A8398944C20C3FD5B2361BF3D2C74D473E628D59EE943656AB;A1_512_VALIDATION_SHA256=2A465FDEAEA169380587F0104CE73A86BAEF65EDD0A3243D3CDA8506DEA6D0D3;A1_512_CANDIDATE_TREE=8270_ENTRIES_6282_FILES_153417906_BYTES;A1_512_ASSET_AUDIT=PASS_20_OF_20_ZERO_MISMATCH_ZERO_EXTERNAL;A1_512_PAGES=VISITOR_200_9_ASSETS_ADMIN_INSTITUTION_200_11_ASSETS;A1_512_ROUTE_FIX=ADMIN_ICON_PNG_TO_ADMIN;A1_512_SOURCE_BUILDS_UNCHANGED=YES;A1_512_LOOPBACK_CLEANUP=PASS_NO_LISTENERS_OR_PROCESSES;A1_513_CONTRACT_SHA256=60EE1FFB146559617DE446BA54C2983F4FB8FB26341904E761F2804686C49B07;A1_513_BASELINE_SHA256=88831FD728FC7318331DBB1E1B0EB312686057BF345EF56881C91309978AE24C;A1_513_SCRIPT_SHA256=61BE98CF873BC594EB82A39F0595BCD5E13F940E7A37083107424484EA1EA73F;A1_513_RESULT_SHA256=1F1D036AADA754DF373B0C93BBA33E5999C660BFD52D06C91B5BB836AF6FADCF;A1_513_VALIDATION_SHA256=8E881AAF311244B998F63E20475A3237FD372F359E6820E0A32AB2AD2EA0F470;A1_513_VISITOR_SCREENSHOT_SHA256=36E6A4B9108B23F06BD6BAC887799821B4989D4F6677B50E83AA04AC6EC4256A;A1_513_ADMIN_SCREENSHOT_SHA256=0E31B0B1BBEB164B4EDC5FD25AC1DB6C34D47F1D3C8238BE198F7C66D1D7F59A;A1_513_LOCAL_RENDER=PASS_VISITOR_200_ADMIN_200_ADMIN_API_401_UNAUTH_EXPECTED;A1_513_VISITOR_STATE=PUBLIC_CONTENT_NOT_CONFIGURED_EMPTY_STATE;A1_513_ADMIN_STATE=INSTITUTION_LOGIN_REQUIRED;A1_513_LIVE_ROUTE_GAP=STATIC_SHELL_ADMIN_404_SOURCE_REVISION_UNVERIFIED_SERVER_NOT_INSPECTED;A1_513_EXTERNAL_EGRESS=ZERO_14_ATTEMPTS_BLOCKED_LOCALLY;A1_513_CLEANUP=PASS_NO_TASK_PIDS_OR_LISTENERS;NEXT_BATCH=A1.514_LOCAL_SYNTHETIC_VISITOR_CONTENT_STATE_AUDIT;CURRENT_GATE_STATUS=LOCAL_MATRIX_AND_A1_513_LOCAL_RENDER_ROUTE_AUDIT_PASS_VISITOR_CONTENT_UNAVAILABLE_ADMIN_LOGIN_REQUIRED_PUBLIC_RUNTIME_STATIC_ADMIN_404_SOURCE_REVISION_UNKNOWN_MINI_AUTHENTICATED_UI_AND_TRIAL_TARGETS_PENDING;WEBSITE_RELEASE_READY=NO;MINI_UPLOAD_READY=NO;RELEASE_READY=NO
MINI_OWNER_CONFIRMED_APPID=wxd504f4d0eba35411;NATIVE_PROJECT_APPID=MATCH;TRIAL_API_ORIGIN=https://api.enhe-tongxin.com;API_A_RECORD=121.4.253.51;AUTHORITATIVE_DNS=PASS_BOTH_TTL_600;API_TLS=PASS;API_BUSINESS_ROUTES=VERIFIED_PUBLIC_MEAL_AND_INVITED_TRIAL_A1486;WECHAT_REQUEST_DOMAIN_LIST=LIVE_READBACK_2026-11-03_API_ENHE_DOMAIN_PRESENT;POST_COZE_REVOCATION=VERIFIED_COZE_ABSENT_FROM_THIRD_PARTY_AUTHORIZATION_LIST;LIVE_WECHAT_READBACK=PASS_APPID_MATCH_AND_API_REQUEST_DOMAIN;TRIAL_CAMPUS_REF=enhe-trial-a1485;CUSTOMER_CONFIGURED_MATRIX=PASS_A1494_15_OF_15
HOSTED_API_REFRESH_RUNNER=A1.497_SINGLE_FILE_ONLY_SUPERSEDED_FOR_FULL_RUNTIME_BY_A1.503;A1.503_LOCAL_CANDIDATE_SHA256=1B8CAACEDDC57C439FE04B03B909464453A188275CADC7DD188B5513010EE4F4;REMOTE_REFRESH=NOT_EXECUTED;AUTHENTICATED_PARENT_STAFF_WECHAT=NOT_VERIFIED;SYNTHETIC_PARENT_STAFF_INVITES=NOT_PRESENT_IN_A1486_RECEIPT;POST_COZE_REVOCATION=VERIFIED_COZE_ABSENT_FROM_THIRD_PARTY_AUTHORIZATION_LIST;LIVE_WECHAT_READBACK=PASS_APPID_MATCH_AND_API_REQUEST_DOMAIN
WEBSITE_PRIMARY_HOST=www.enhe-tongxin.com;EXISTING_VISITOR_HTTPS=200;ONLINE_RUNTIME_FINGERPRINT=STATIC_HTML_SHELL_MAIN_JS_CSS;ONLINE_ENTRY=/main.js;ONLINE_STYLE=/styles/user-web.css;ONLINE_ADMIN_PATH_HTTP=404;ONLINE_SOURCE_REVISION=UNVERIFIED;LOCAL_SAME_HOST_NEXT_REHEARSAL=PASS_A1509;MINI_NATIVE_ROUTE=pages/visitor/home/index;MINI_THIS_BUILD_VISUAL=PASS_A1491_VISITOR_PUBLIC_MEAL_INVITE_LOGIN_FORM;TARGET_RECEIPT=artifacts/rc-a1473/run/domain-and-mini-review.json;CURRENT_WEB_AUDIT=artifacts/rc-a1508/result.json;CURRENT_WEB_ROUTE_REHEARSAL=artifacts/rc-a1509/result.json
CURRENT_OWNER_RELEASE_AUTHORIZATION=GRANTED_2026-11-02_CONDITIONAL_AFTER_ALL_LOCAL_GATES;GITHUB_PUSH=AUTHORIZED_AFTER_PASS_TO_EXISTING_REMOTE;WEBSITE_DEPLOY=AUTHORIZED_AFTER_PASS_TO_EXISTING_TENCENT_TARGET;MINI_UPLOAD=AUTHORIZED_AFTER_PASS_TO_EXISTING_WECHAT_APP;MINI_PUBLISH=AUTHORIZED_AFTER_PASS_AND_WECHAT_REVIEW;CURRENT_GATE_STATUS=LOCAL_MATRIX_AND_A1_513_LOCAL_RENDER_ROUTE_AUDIT_PASS_VISITOR_CONTENT_UNAVAILABLE_ADMIN_LOGIN_REQUIRED_PUBLIC_RUNTIME_STATIC_ADMIN_404_SOURCE_REVISION_UNKNOWN_MINI_AUTHENTICATED_UI_AND_TRIAL_TARGETS_PENDING
LAST_MATRIX_LAUNCHER=artifacts/rc-a1478-prep/run-when-ready.mjs;MATRIX_RECEIPT=artifacts/rc-a1478/result.json;LOCAL_ENTRY_SMOKE=PASS_VISITOR_HOME_ON_EXISTING_DIST;MATRIX_CANDIDATE_VISUAL=PARTIAL_A1479_EXACT_123;MATRIX_MINI_DIR=apps/mini-program-taro/dist-rc-a1478-mini;MATRIX_MINI_FILES=123;PREPARATION_RECEIPT=artifacts/rc-a1470-prep/result.json
PREVIOUS_LOCAL_BATCH=TASK20_A1_468_ISOLATED_LOCAL_FULL_RELEASE_MATRIX;STATUS=NOT_RUN_RESOURCE_GATE;CONTRACT_SHA256=7AAAAE43DB5D1AC4A67CBCC65D2AA7995973B5981B20C4644A3E6D8739A7D2E8;BASELINE_SHA256=743C5A2DA1051F8C8E7C2C57BC42B1535F5A92079134E924A5CD4A04DE8D4A98;RESULT_SHA256=66ACFFD9BF6908CCEADD5AD2098AD0F70227692CD08AD69BE2E9BAC8CF8F8F6E;VALIDATION_SHA256=B8F3990FB1583F3159EC18CA316FFFC0E8420FFB320014A3289542210D5F58E2;EVIDENCE=artifacts/rc-a1468/result.json;WEBSITE_RELEASE_READY=NO;MINI_UPLOAD_READY=NO;RELEASE_READY=NO
PREVIOUS_LOCAL_BATCH=TASK20_A1_448_SYNTHETIC_RESTORE_DATABASE_IDENTITY_AND_SNAPSHOT_REPAIR;STATUS=PARTIAL_RESTORE_COMMAND_FAILED;CONTRACT_SHA256=D1D5CDD1E4E8A914AE19780B881844260973473E6FBA1ED5F3930FB6EC9C777B;BASELINE_SHA256=F74C6F960C5221D91699E97FE22C44E08FAA6A0E71ECF0FAA901629CBC4B5502;RESULT_SHA256=7F8A90FA888A042D245E226BD67CB27A22D6D79487C3B60F2BAFEB98A7ED12C5;VALIDATION_SHA256=BAEF273C69560FE0C74D727DD156374A760B8DEDA95AFC95724FEE8CD13923A2;EVIDENCE=artifacts/rc-a1448/result.json;RELEASE_READY=NO
PREVIOUS_LOCAL_BATCH=TASK20_A1_447_SYNTHETIC_TABLE_COUNT_QUERY_REPAIR_AND_RECOVERY_REHEARSAL;STATUS=PARTIAL_RESTORE_DATABASE_CREATE_FAILED;CONTRACT_SHA256=22A3D5927B3D7207EFC44BF0FEB644FD495FC4E2CDB7E7046648194BBCC434A0;BASELINE_SHA256=FE2765D5E75C055D38EA288FCE73A7F41902073F5E580486478AD8A0AA03A0ED;RESULT_SHA256=613459C52BB756B7C162708650985F5DEAF581C5B84AF27531C967DBBDA16DA8;VALIDATION_SHA256=FCFD4D620816F895BBE7B5105C2007F91C0422A0C120CB3123C70903F2A63CE5;EVIDENCE=artifacts/rc-a1447/result.json;RELEASE_READY=NO
COMPLETED_LOCAL_BATCH=TASK20_A1_446_SYNTHETIC_BACKUP_RESTORE_TMPFS_GUARD_REPAIR;STATUS=PARTIAL_SQL_ROW_COUNT_QUERY_MISMATCH;CONTRACT_SHA256=24F9A4B6D51E0AFD0E3AA4365A77A54EA3F7334D96DEC9AABE34BE508AC52678;BASELINE_SHA256=779F49D1AB6EC4CD67A9F2405528CA30F6E0778E6EEC82C6BE991974AD488FB5;RESULT_SHA256=81669CC76BB487A3F8627D90E3938F0E789845C51635CB5C58188E487FD6D1D7;VALIDATION_SHA256=F7FDC7EA652360B63C9BDE17D7E0DCD684B0D7A147BA436947900108690A2991;EVIDENCE=artifacts/rc-a1446/result.json;RELEASE_READY=NO
COMPLETED_LOCAL_BATCH=TASK20_A1_445_RUNTIME_METADATA_DIAGNOSTIC_WITH_SHARED_GIT_FINGERPRINT;STATUS=ROOT_CAUSE_IDENTIFIED_REPAIR_REQUIRED;CONTRACT_SHA256=CC91C70FA0D5D01B3A00F1C35F8EF9D87F6CC2C5C590261BA2DB43824120E01E;BASELINE_SHA256=3118B11732ADB4A55B71FDFCD2CF5AAFBD91E1D7095544E636668A148E6E5BA8;RESULT_SHA256=1BD3041840D533087C8363FEE31052D718EC456900EA6E5E92BF1E4394EE902F;VALIDATION_SHA256=65A10A7CC40A2A67BC08F84BC78BDB0074C4351C0ED6BB5DF0A23EC9B8A18883;EVIDENCE=artifacts/rc-a1445/result.json;RELEASE_READY=NO
CURRENT_RELEASE_OBJECTIVE=WEBSITE_AND_MINI_RELEASE_PREPARATION;STATUS=IN_PROGRESS_WITH_A1_444_PARTIAL;LAST_BATCH=TASK20_A1_444_NODE_BASED_RUNTIME_METADATA_RECONCILIATION;CONTRACT_SHA256=E860DB9E4EB3261FA6B2B6778608CA92FD0275908349302611B6E7202B93A6C9;BASELINE_SHA256=4F432107C33BBFCF3C80E7500E772B59DBF1B90D039AC1CA86FBE5952EAB1925;RESULT_SHA256=FD556426407CA025F9E72E84772419EDE518A345383084236EABF78DA66D6C4B;VALIDATION_SHA256=E2E6794E0FD5F37A37E03DA0DF0CF62B77D293B1D31C5AE857822E45FBBCDF97;EVIDENCE=artifacts/rc-a1444/result.json;RELEASE_READY=NO
CURRENT_RELEASE_OBJECTIVE=WEBSITE_AND_MINI_RELEASE_PREPARATION;STATUS=IN_PROGRESS_WITH_A1_443_PARTIAL;LAST_BATCH=TASK20_A1_443_TMPFS_EXECUTABILITY_PROBE_DIAGNOSTIC;CONTRACT_SHA256=5B565E6BFEBE63A0791A56D79766A208028BC13CF49F068201B5E127E2C7DAE7;BASELINE_SHA256=077EB3A69B571FF9719B384146C3D8A46D218CB5E955FCC06D2DDF963A326EC7;RESULT_SHA256=6B6B9517AD9866AF4FBE061B7988CA356FE95CD6089107D3DDDC03EB80966A71;VALIDATION_SHA256=984A4E2B52ED83A64156C95018D8FD0384F685A4D5674BF0276320E473ED05B6;EVIDENCE=artifacts/rc-a1443/result.json;RELEASE_READY=NO
CURRENT_RELEASE_OBJECTIVE=WEBSITE_AND_MINI_RELEASE_PREPARATION;STATUS=IN_PROGRESS_WITH_A1_442_PARTIAL;LAST_BATCH=TASK20_A1_442_CURRENT_TARO_DEVTOOLS_VISITOR_HOME_VISUAL_REVIEW;CONTRACT_SHA256=AB0E2ED63EBB28FEBFAEFAB90645D485A76BB8FAF67F57D730E0AD095F69B3AB;BASELINE_SHA256=1369DB18488B0B64EB2B29BCFB061C35D0A949145DEB553833683C0F3F795049;RESULT_SHA256=D777DEB347803C775B62704D5D6BFD11FCBB4521B900B404A4980486E86F128B;VALIDATION_SHA256=74A70C4DFCB14E9F80BDC4E66AB5DACE0CCC97441A8B96F2BA52BDCBA9488DA9;EVIDENCE=artifacts/rc-a1442/result.json;RELEASE_READY=NO
PREVIOUS_LOCAL_BATCH=TASK20_A1_441_API_IN_CONTAINER_PROBE_AND_RECOVERY_REHEARSAL;STATUS=PARTIAL_API_HEALTH_PASS_RUNTIME_ISOLATION_CHECK_FAILED;CONTRACT_SHA256=F8A296EE885AA1AC006F71A37B11B3B1D725D88E5260AF92F657CEB6038D84CC;BASELINE_SHA256=61DA207A969C637A728F6A826B4BBBE642F299F98E997A2A4219BAEBB6F60D0D;RESULT_SHA256=DD1A943F94B9CC920185F3EBB68701AED2868C3228440A61183B2F2924062203;VALIDATION_SHA256=60EE8705477A2920AF58BC92AF7549D8331C0129BAB2B4DE658B11970B00ABFC;EVIDENCE=artifacts/rc-a1441/result.json;RELEASE_READY=NO
PREVIOUS_LOCAL_BATCH=TASK20_A1_440_CURRENT_TARO_DEVTOOLS_LOCAL_VISUAL_AND_PICKUP_FLOW_SMOKE;STATUS=PARTIAL_LOCAL_DEVTOOLS_IMPORT_BLOCKED_PICKUP_TESTS_PASS;CONTRACT_SHA256=779F17BECC8EE504B8BED6B5105E34D90B5D40FEBB4A17E5B7C0EA1357A6FA15;BASELINE_SHA256=542D4CF377F4AB9C3AF16F75499CEC480B9D1A45AAE06371FA652951C52B6F5E;RESULT_SHA256=7EA653F151F58DEB19D80B49AFBEBCC7A2E33FD48FFAEBB957E89F18A0F1BC81;VALIDATION_SHA256=256CFD8BED076D882A9F5DA2566BCD86CD00325DC2B545E28ADA1B4A951E8796;EVIDENCE=artifacts/rc-a1440/result.json;RELEASE_READY=NO
PREVIOUS_LOCAL_BATCH=TASK20_A1_439_PHASE_AWARE_SYNTHETIC_API_STARTUP_AND_POSTGRES_RECOVERY;STATUS=PARTIAL_API_HEALTH_TIMEOUT_AFTER_TWO_CONSECUTIVE_ROUNDS;STOP_CLASS=INFRASTRUCTURE_ISSUE;CONTRACT_SHA256=84DBB2185F623000BFC3A5CFAEEDB4442F091A0BE5CEE69D49F0576CA1533B98;BASELINE_SHA256=23B5645F5B6C762C49289F7B1F7964D3F10F6F6E681253C52042EB01A12A52DF;RESULT_SHA256=C84DCBAF531FD4B4624F47395874226B3FB7FC7E8D6EB36336D8827A65752363;VALIDATION_SHA256=2A13C0A5773BAF05C4DB117E823CE6F137E440E3F739281EDA3B047A012B0FD0;EVIDENCE=artifacts/rc-a1439/result.json;RELEASE_READY=NO
PREVIOUS_LOCAL_BATCH=TASK20_A1_438_SYNTHETIC_API_FULL_COMPILE_AND_POSTGRES_RECOVERY_RETRY;STATUS=PARTIAL_API_HEALTH_TIMEOUT_AFTER_COMPILE_AND_MIGRATION;CONTRACT_SHA256=D0918726EB0B9F01ADDC3DFFE92FE69FFA0BFCB1178610D4622C8EE7C79663A8;BASELINE_SHA256=ECE7511018F077CF0A224297034EF2FA2A6BCA31E6F9A8A62A752F4A2E842EF3;RESULT_SHA256=22BC0AAB072BA3CFE7FDECAD46A13724095D462B63F4E3775436A9BD356F3D25;VALIDATION_SHA256=2C252EE3F3B755C0761F11CDC156AAE32B117B8413340725D7A5A85ABFC7CBC4;EVIDENCE=artifacts/rc-a1438/result.json;RELEASE_READY=NO
PREVIOUS_LOCAL_BATCH=TASK20_A1_437_SYNTHETIC_API_FULL_COMPILE_AND_POSTGRES_RECOVERY;STATUS=PARTIAL_RUNNER_FAILURE_BASELINE_KEY_ACCESS;CONTRACT_SHA256=A1EB0738016B110BC40A52409620A95407036EE100392D9EFE5549EBE546C554;BASELINE_SHA256=1507B55FDFD77BCAEB4D1914EDB3A6D6706E4E1CC5E363EFB33B9BC791862576;RESULT_SHA256=527EC77285EBD14323F9A517BF892AB1012781A3DE274B7A57D646C0C530C962;VALIDATION_SHA256=E9970F16F9D93E367AEBAAABAC21237F2B36AF2B1087869A19DC530035680720;EVIDENCE=artifacts/rc-a1437/result.json;RELEASE_READY=NO
PREVIOUS_LOCAL_BATCH=TASK20_A1_436_SYNTHETIC_API_FULL_COMPILE_AND_POSTGRES_RECOVERY;STATUS=PARTIAL_BASELINE_EVIDENCE_MAPPING_MISMATCH;CONTRACT_SHA256=16EFC7C9F093204E14A75174E88E0EEEFD7594545EC2BAEE2BE118A8E846C5AB;BASELINE_SHA256=2A151B98A2A491853B6540C46735206464007D3BC224270389548C9D26E80BF1;RESULT_SHA256=F6849420AFB30A0F6C1208B287E525128F3D9581C78032ACAA90474532648FCA;VALIDATION_SHA256=B3A66207FB9237D1845271D8BF3FFBF1D42C349BD0FE5363D5E9156298FA7475;EVIDENCE=artifacts/rc-a1436/result.json;RELEASE_READY=NO
PREVIOUS_LOCAL_BATCH=TASK20_A1_435_ISOLATED_API_COMPILE_INPUT_CLOSURE;STATUS=PASS_LOCAL_SYNTHETIC_API_COMPILE_SCOPE_LIMITED;CONTRACT_SHA256=B9A8672BF360B8431F8F3F29CAC0E0DAC5A447F5E0CFB69D806B700B36747D85;BASELINE_SHA256=383CF661DE02E251D2E377EF7F49C4A27B1CB6140E98A9C27042FAF77A06C517;RESULT_SHA256=B257BFA8495DE63C2A2C78552C9A3378685172189565F1B38EC37F6B1B4E33E7;VALIDATION_SHA256=1253A5BBAFD9908A68F3C2B5E08BF2E8D3D4FA1346634BFDD176359858B2C7E2;EVIDENCE=artifacts/rc-a1435/result.json;RELEASE_READY=NO
PREVIOUS_LOCAL_BATCH=TASK20_A1_434_SYNTHETIC_POSTGRES_BACKUP_RESTORE;STATUS=PARTIAL_API_COMPILE_EXIT_2;CONTRACT_SHA256=0F35493DC87B2F461A76CADAB67CC04EAB968C289762CB0B1E8F9EC7404D3EB4;BASELINE_SHA256=C0659C1EFA7187A3A24B31CD1041BE50E91055865EFFAC4AB61D295831F6821C;RESULT_SHA256=C7EFCA9E7E3D504FFF35D89CB0E65447786FD82B7F3BCE94EA3E9F9B297AC4BB;EVIDENCE=artifacts/rc-a1434/result.json;RELEASE_READY=NO
PREVIOUS_LOCAL_BATCH=TASK20_A1_433_SYNTHETIC_POSTGRES_BACKUP_RESTORE;STATUS=PARTIAL_BASELINE_EVIDENCE_MAPPING;CONTRACT_SHA256=5CF99923F1E793155DB793F3FDB6FE8C0C9624723AA1CF05FC37D727A81F4997;BASELINE_SHA256=638D1ED8BBACE14F35CEC463A46EA2A5E9897D3D222149703236ECB34AFE6D82;RESULT_SHA256=EEAB6D4FFB1E2C8D4762C5D89273DD4FF804C4154345F726BAD9C07EC269FCF4;EVIDENCE=artifacts/rc-a1433/result.json;RELEASE_READY=NO
PREVIOUS_LOCAL_BATCH=TASK20_A1_432_SYNTHETIC_POSTGRES_BACKUP_RESTORE;STATUS=PARTIAL_API_TMPFS_EXEC_NOT_CONFIRMED;CONTRACT_SHA256=C8F8EC09B80119181B5E85F7807E65542552045B7B95F33EF6C59FE9666F7901;BASELINE_SHA256=B9951A9806AAEF7EF214BE7D2215BC227F13C70A60807F728EDF9F7226775282;RESULT_SHA256=29110E937E052E33207B5E88B1BCE3EC8B12D5886E237F92CEF77852320C326D;EVIDENCE=artifacts/rc-a1432/result.json;RELEASE_READY=NO
PREVIOUS_LOCAL_BATCH=TASK20_A1_431_SYNTHETIC_POSTGRES_BACKUP_RESTORE;STATUS=PARTIAL_API_TMPFS_NOEXEC;CONTRACT_SHA256=03CAF930F367CFD96028DC720D7F740F29D6681D242F629BA72D52FC6C53FAFE;BASELINE_SHA256=FA1B759FEFFE3970AF4C34297876DE055CB10667A117A448ADE63B88038B11C5;RESULT_SHA256=B13A47547BDBA680E908E30D217555DB3BC0DDAB7F2B34C8CD120EC15CB839E6;EVIDENCE=artifacts/rc-a1431/result.json;RELEASE_READY=NO
PREVIOUS_LOCAL_BATCH=TASK20_A1_430_SYNTHETIC_POSTGRES_BACKUP_RESTORE;STATUS=PARTIAL_RUNNER_FUNCTION_NAME_MISMATCH;CONTRACT_SHA256=A15894C7F6186125557D0D8CB8B402200C0752DBB807EADD4C0E74B2B69F6969;BASELINE_SHA256=E5B97CFE671D2F52B3FF5A3224A328246506C80B4D613662316A4EB3CDA3D075;RESULT_SHA256=38EB26AA8FBF2F62A2575C924D534FF2C39581A55C43E07B1EF5FBDFE7D6AAD7;EVIDENCE=artifacts/rc-a1430/result.json;RELEASE_READY=NO
PREVIOUS_LOCAL_BATCH=TASK20_A1_429_SYNTHETIC_POSTGRES_BACKUP_RESTORE;STATUS=PARTIAL_PREFLIGHT_RUNNER_FINGERPRINT_DEFECT;CONTRACT_SHA256=AA79E3BF12A96438BA0337B0E1963C533F65D4F4790F731F41A88599D5A3EFB0;BASELINE_SHA256=084DFB9066EFD0EE1F7FC319BD4D37C806FE5C43327C9EA307FC29A763B69FC4;RESULT_SHA256=F6D8ADAD3856673DF81E0FE2A9D122DDAF82D80191AFF66A2469E2242932C75F;EVIDENCE=artifacts/rc-a1429/result.json;RELEASE_READY=NO
COMPLETED_LOCAL_BATCH=TASK20_A1_428_MINI_TRIAL_CANDIDATE_INTEGRITY;STATUS=PASS_SOURCE_AND_PACKAGE_ALIGNMENT;CONTRACT_SHA256=28FE51CDFA59583CD26F5AE50667BE35F71798675482B2156AE4B805BE961DEA;BASELINE_SHA256=28BE168AA74049F7CE76B7DE22806C2FFCCE842AE69323E2935D970ECC459FC6;RESULT_SHA256=B4016DA5963A166C90FDD90B1D06F574F68987B9EDF4D14910AD7C36C48159C5;EVIDENCE=artifacts/rc-a1428/result.json;RELEASE_READY=NO
A1.427 完成本机组合演练（PASS）：访客站、家长壳页、管理登录与代表 CSS/JS 资源在 blue、green、回退三阶段均返回 200 且上游标记匹配；API 健康 200、匿名身份 401、合成邀请登录 200、身份核对通过、注销 200、注销后身份 401。隔离 PostgreSQL 完成 36 条迁移，聚合为 1 个合成用户、0 个会话；blue→green→blue 切换与回退通过。所有容器使用只读根文件系统、无持久卷/可写 bind；仅 API 与 Nginx 在运行时绑定 loopback 端口，容器和 internal network 均已清理；API 源码、运行前已跟踪状态、HEAD 与 index 保持一致。修复了临时迁移文件未复制、Node fetch 忽略自定义 Host 头及 PowerShell 空 JSON 对象被误判为真值三处演练脚本问题。结果 SHA-256 `483EAB733EEB1C5DC863CE50B52771D83F85089F972687E8789CD73E385EDDC0`；本地组合验证不等于生产就绪，Mini 关键流程实点、生产 TLS/域名、备份恢复和监控仍未完成，`RELEASE_READY=NO`。
A1.426 完成：固定 Linux/Node 容器中当前 API TypeScript 编译通过；一次性 tmpfs PostgreSQL 仅运行 1 次迁移，36/36 完成，聚合为 1 个合成活动用户、0 个邀请会话。将健康探测窗口设为 45 秒后，/health=200、匿名 /me=401、邀请登录=200、认证 /me=200 且身份匹配、注销=200、注销后 /me=401；日志未输出令牌。容器与 internal network 已清理，无主机端口、持久卷或外网，API 源码树和运行输入校验不变，HEAD/index/运行期间既有 tracked 状态不变。结果仅证明本地合成 API 冒烟通过，不代表网站/小程序 release gates 通过，RELEASE_READY=NO。
A1.425 完成：隔离 Linux Node 24 容器中 API TypeScript 编译通过；7 个静态导入模块依序测量 18.836 秒，其中 `api-app` 17.671 秒。无网络、API 主文件、数据库、监听器或 HTTP；14 条计时标记完整，容器清理和源码/跟踪状态复核通过。该诊断仅证明 15 秒健康探测不足以覆盖测得的模块导入，不证明 API 后续健康。RELEASE_READY=NO。
A1.425 完成：隔离 Linux Node 24 容器中 API TypeScript 编译通过；7 个静态导入模块依序测量 18.836 秒，其中 `api-app` 17.671 秒。无网络、API 主文件、数据库、监听器或 HTTP；14 条计时标记完整，容器清理和源码/跟踪状态复核通过。该诊断仅证明 15 秒健康探测不足以覆盖测得的模块导入，不证明 API 后续健康。RELEASE_READY=NO。
A1.424 部分完成（历史结果）：当时隔离编译和 36 条迁移通过，但 15 秒外层窗口内持续 ECONNREFUSED，认证检查因此跳过。A1.425 的 18.836 秒模块导入测量，加上 A1.426 在 45 秒窗口下完整通过的合成健康/邀请认证闭环，支持将 A1.424 失败归类为 INFRASTRUCTURE_ISSUE（外层启动预算不足），而不是当前 API 功能失败。A1.424 本身仍保留为部分结果；A1.426 只覆盖本地合成 API，不代表网页/小程序 release gates 通过。RELEASE_READY=NO。
合同 SHA-256 F98CADF2FAE7D706356325F2DE5CE76EFC598905081D60AB8376E314BA97643D；基线 SHA-256 FC3320A689B747FF3354527D720A4D3355E27329A29AD53B9C247199F1527318；结果 SHA-256 48583185F1B7B35175F23DD21C71A6DCFDBD9228859FDC34039E60918CB22667；API 诊断 SHA-256 1C91EE048767B4F88244CD23FE1EEF7437203D36BE70900B4550DB6F248498DA；数据库诊断 SHA-256 15ED29D3C69A4450AD6B27F172CAC2503544EDE88B471085B1E3FFDE76790166；运行脚本 SHA-256 79A7DD8A961B4A11820EB9995089835404B2305C1FFF64F13791E381588B2411；诊断辅助脚本 SHA-256 A487F566D1E65F5CF5C567494E4FED798EE7828872720E384BD2BF7738126AFF。
ACTIVE_LOCAL_BATCH=TASK20_A1_423_SYNTHETIC_LINUX_INVITED_API_RUNTIME;STATUS=PARTIAL_API_HEALTH_PROBE_FAILED;CONTRACT_SHA256=A6516D48A8905A670D8B06AB7D459914CA827401FB62F542A4A3FE90A0E4959B;BASELINE_SHA256=28710CDBBEBC057D55360195ACBC7F5A0E239EC1EE5244C5E9D72942524DF6BE;RESULT_SHA256=0FA56000947ABA60F4C7B75259B2F448C225F558667C6211D3A29D9FBB8FDC20;EVIDENCE=artifacts/rc-a1423/result.json;RELEASE_READY=NO
A1.423 部分完成：当前 API TypeScript 在固定 Ubuntu 容器临时盘编译通过；新鲜合成 PostgreSQL 上 36 条迁移成功，合成活动用户 1 条、登出后会话 0 条。API 健康探测 20 秒内未取得 HTTP 响应；子进程一直存活到冒烟脚本发送 SIGTERM，因此匿名/登录/身份/注销请求均未执行。冒烟脚本没有保留 API 子进程启动日志，具体监听或启动原因尚未查明。容器和 internal network 已清理，未发布端口/使用持久卷，HEAD/index/既有 tracked 状态不变。首次仅预检错误地查找根目录 Prisma CLI，迁移次数为 0；修正路径后实际迁移只执行一次。RELEASE_READY=NO。
合同 SHA-256 A6516D48A8905A670D8B06AB7D459914CA827401FB62F542A4A3FE90A0E4959B；基线 SHA-256 28710CDBBEBC057D55360195ACBC7F5A0E239EC1EE5244C5E9D72942524DF6BE；结果 SHA-256 0FA56000947ABA60F4C7B75259B2F448C225F558667C6211D3A29D9FBB8FDC20；API 诊断 SHA-256 07AAC47689265674D3D6E5EB7A94731E9E1A5F0CDA60C847A99FE008CB30892A；数据库诊断 SHA-256 A11C654F5264E5CBD8EDED2653AAB3CF4E95A019E92B10319DB03939EB94B33C；运行脚本 SHA-256 672D052FD9ABCDDF1CEBCA6E6A79CE00644666AA20F7C3FD81B1DEB2C89A071E；冒烟脚本 SHA-256 7378BF18B490EB0CE7A6141C3E4A93620F5EF824A3D0F92F6D204C2E3AB83250。详见 artifacts/rc-a1423/result.json。

A1.422 PASS：在 Docker internal 网络与 tmpfs PostgreSQL 中单次执行 Prisma 迁移，成功记录数 36、public 基表数 61；无主机端口/持久卷，容器与网络已清理，HEAD/index/既有 tracked 状态不变。A1.421 的零后置核验失败作为历史证据保留；本批以新鲜数据库完成核验。
合同 `F34F67F71B2E750728E2F2D435AC445CE24C01AE920621032BFBB9DDD64892AE`；基线 `57F30E884B4E6150553E961B7C822F768B17E0B075E69C4D174163F94333E7C8`；结果 `2C023A70CA047D6232F20A7A4E9CDD2FEACF0C628490DDAD69BD909CB642081C`；运行脚本 `D36F1762DF4F6E5912D69334DD86FF2738740347B1DCD99218032035BCA1AF41`；诊断 `B394CD1A55ECFD674CEAE220D7F4889B8BBEC94EA64486DD1008A7F2B920EFDE`；`RELEASE_READY=NO`。

A1.421 部分完成：Prisma 迁移命令单次返回 0；输出脱敏脚本随后发生 PowerShell 方法调用错误，聚合迁移数/表数未验证，临时数据库已清理且未重跑。修复后的脚本通过语法和合成脱敏检查。
合同 `B2B922095C92016C5EE75F7E4E21F83A2FC1ED987BEF363E7BC5CAB9A719D55A`；基线 `CDB7F746298EB484E11C2C3F0C1C6088BD9D4AFA65FFD64EE0F25681EE050241`；结果 `B3C2D20DD1592525629CFDEFAD89C93630598A1FEA22BBDE350B3718213B2A24`；`RELEASE_READY=NO`。


A1.420 已在 Ubuntu 24.04 Linux 容器验证 Node `v24.22.0`、OpenSSL `3.0.13`、Prisma 7.10.0 Schema Engine 和 CLI 均可运行，动态库无缺失，CLI 明确解析到 D 盘校验过的引擎。首次检查因 128 MiB 临时盘空间不足未完成，保留失败诊断；将临时空间提高至 256 MiB 后复验通过。无网络、无数据库迁移、无 API 启动，容器均已清理。合同 SHA-256 `0A9A52A0208BA143CDB726755E16B1AA6C246381E3A4B80A178E708A635BCDB4`，基线 SHA-256 `2E0411D669A0C6AC2F1DE032113CF6C299015163D45BC6470F65AE1F1ED265D4`，结果 SHA-256 `862CCAE5D03F0E4BBF300F00E240D52EF39F320136B534FA5C4468D75A130564`；`RELEASE_READY=NO`。

A1.419 已从 Prisma 官方站下载 Prisma 7.10.0 Debian/OpenSSL 3 Schema Engine；官方压缩包 SHA-256 `b7210b525a6e592c0d5db7e7d48edbc0f334e14e212af7af11c0d4a8de755a31`、解压引擎 SHA-256 `29557c21d47da6f1695ec1a747cb6c607dade5e44e8b3e4fa687bd4dc226956d`、许可证 SHA-256 `C71D239DF91726FC519C6EB72D318EC65820627232B2F796219E87DCF35D0AB4` 均匹配，文件安装于 `D:\CodexRuntime\student-care\prisma\7.10.0\debian-openssl-3.0.x`。Linux 冒烟检查发现 `node:24-bookworm-slim` 缺少 `libssl.so.3` 和 `libcrypto.so.3`；检查在引擎及 Prisma CLI 执行前停止，未启动数据库或运行迁移。下一批先核验本机可用 Linux 镜像或受信任运行库。合同 SHA-256 `814878C4530588F710EEA1E4F318461315B4D7039FB8AB01F838CB8F2B35B5A9`，基线 SHA-256 `5DD081798D115CE49FB15122ED3F691FD5A371F5709B3F73447319A8D77AFB92`，结果 SHA-256 `C8F9E3157207A836306BCC99587803ABDEA18F5C81F3E248B66DC6721998A9B7`；`RELEASE_READY=NO`。
A1.418 检查现有 Prisma 7.10.0 引擎文件和 Linux Node 容器中的 CLI 可用性。现有包只有 `schema-engine-windows.exe`，Linux 容器因缺少 `schema-engine-debian-openssl-1.1.x` 无法运行 Prisma `--version`；`migrate deploy --help` 通过但不加载迁移引擎。按合同没有联网、安装引擎、启动数据库或执行迁移，临时容器已清理。A1.419 需先评估在 D 盘隔离安装经官方校验的 Linux Prisma CLI/引擎运行材料，之后才可重试内部网络迁移。合同 SHA-256 `AF5FAEA4E5B13C45DF35822ECE94CAB57EF7AD18CF3EF2F85E499B46294A79B8`，基线 SHA-256 `32C6858B028D8FD56AD4D3A55A84E38E5E8D516E1A035E4FC0B8A0BC541C5C53`，结果 SHA-256 `6F2126E91AD38F4A1754CB0158199C31D43BBE8AA18D5AEBDC5D6DD27D724F54`；`RELEASE_READY=NO`。[本批合同](artifacts/rc-a1418/contract.md) · [结果](artifacts/rc-a1418/result.json)

A1.417 Prisma CLI 7.10.0 / Node v24.21.0 版本與 `migrate deploy --help` 均正常，Docker 内 PostgreSQL 就绪；但本机连 `127.0.0.1:15417` 被拒绝，按合同在迁移前停止。A1.416 的迁移失败高度可能由同一 Docker internal 网络端口转发限制造成；因原错误输出未保存，确切 Prisma 错误仍未知。没有再执行迁移、没有启动 API，临时容器/网络/端口已清理。[本批回执](artifacts/rc-a1417/result.json)。

A1.416 证明现有 Linux Node 24 与 PostgreSQL 16.15 本机运行时可启动；PostgreSQL 在内部网络与 tmpfs 中就绪，但 `prisma migrate deploy` 退出码为 1，命令输出未保留，具体根因未查明，Nest API 与迁移完整性未验证。临时容器、网络和回环端口均已清理。Nginx 镜像未安装，Docker Hub 连接超时，尚未验证双站 HTTPS 入口。没有改业务代码、测试、依赖或 lockfile；没有 commit、push、部署、小程序上传或发布。下一步在容器内部运行 Prisma CLI/迁移，或寻找不开放外部网络的等效路径。[A1.416 回执](artifacts/rc-a1416/result.json)

A1.415 用户网站 Linux x64 独立运行验证通过：4 个页面路由、11 个 Next 静态资源、3 张已授权照片的 HTTP 字节哈希均通过；无网络、无发布端口，容器已回收。仅为单站包核验，不等同完整双站/API/数据库部署演练。详见 artifacts/rc-a1415/result.json。

对客本地候选保留三张已授权实拍。网页、邀请账号停用与重启、GitHub 无图源码候选均已实测。默认后端测试 460 项通过。微信模拟器接送最终确认、真机扫码与目标环境部署仍待验收。[本批回执](artifacts/rc-a1414/result.json)

PREVIOUS_LOCAL_BATCH=TASK20_A1_413_TRIAL_DATABASE_RECOVERY_AND_STAFF_TASKS;STATUS=PASS_LOCAL_SCOPE;CONTRACT_SHA256=860AAC172E2759DF79FF8B8DEEC57CBE5D297722338FA23853EA993A1ADE7F07;RESULT_SHA256=40882FB85E79508F99DDEEA976AF49CFDB5B60BC8C0DC83E4964DA4331A80F60;EVIDENCE=artifacts/rc-a1413/result.json;RELEASE_READY=NO


## A1.461 本地发布预检输出隔离（2026-11-02，PARTIAL：API 测试运行位置错误）

合同 artifacts/rc-a1461/contract.md SHA-256 1D6C71B355FE99417AB167FAB548EAE972FC2F765475DBE0B0535B6028F9B42A；基线 SHA-256 2331C3740F9E985089E5E3356E540E8FA2D5C3F0459C60D96307D45555BC333F。聚焦测试 22/22 通过。完整预检的 API typecheck、schema validate 和隔离 build 通过；API tests 失败，因为编译测试输出在 artifacts 外置树，Node ESM 无法从该路径解析 apps/api 依赖（fastify、@prisma/client），且一个 Schema 测试无法按相对路径找到 apps/api/prisma/schema.prisma。

保留 dist 指纹证明原 apps/api/dist 和 apps/mini-program-taro/dist 未改变；Prisma generated 目录未变化；HEAD 与暂存区不变。结果 artifacts/rc-a1461/result.json SHA-256 3CD83F42570DEF73F4287ABEC43CDC2022FA1F11A75F1CBC4C1F6362E033A3EA；验证日志 SHA-256 5958A85790CE558BC517E502657E0D81FC7F099015E204B5B29C6DB200552610。无提交、推送、部署、小程序上传或发布。

## A1.462 API 包上下文下的隔离测试与预检重试（2026-11-02，PARTIAL：旧 Next 类型缓存干扰）

合同 artifacts/rc-a1462/contract.md SHA-256 96E455715D4FBEF1F2D108D8E8297D00075254E3038EF4554C929187F06459E1；基线 SHA-256 045CADF953D2230462F49CE246CB096974FF0DE1CDDDC242702E73DFB4770DA5。聚焦测试 23/23 通过。API typecheck、schema validate、package-scope 隔离编译及全部 curated API tests 通过，证明 API 输出放在 apps/api/.dist-rc-a1462-api 可保持依赖和 Schema 相对路径解析。完整预检在 user-web:typecheck 停止。

错误来自 apps/user-web/next.tsconfig.json 显式纳入默认 .next/types/**/*.ts；其中现有 validator.ts 引用三个不存在的 route.page.js。使用隔离 distDir 的 Next build 已成功编译，但类型阶段仍读取旧默认 .next 类型树。A1.462 不修改业务路由或旧缓存。原 apps/api/dist 和 Mini dist 哈希未变，A1.461 证据未变，暂存区为空。结果 artifacts/rc-a1462/result.json SHA-256 0B8B4F3FA9566D0C74767C5AEC565E5A85B3377EE21AFC3DC2A7F3E25F133599；验证日志 SHA-256 7E3F55EA2B4EF97384E7CD9CA72C0BDA1E1EF41FEF16415F463B143AC8D3EB22。无提交、推送、部署、小程序上传或发布。

下一批 A1.463 按合同 EEF895F638E9DFE11B7064E401DEE482D66BF98E26C1C05967E68687AD994C5C，生成本批专用 user/admin tsconfig，排除默认 Next 类型缓存并重新跑完整本地预检。
A1489_WRITE_SET=apps/api/src/modules/health-incidents/prisma-health-incident-review.service.ts,apps/api/test/prisma-health-incident-review.integration.test.ts,apps/api/.dist-rc-a1489-api/**,artifacts/rc-a1489/{verify.mjs,run/**,result.json},PLANS.md,docs/exec-plans/active/project-completion.md;SCOPE=ATOMIC_SUBMIT_ELIGIBILITY_LOCAL_ONLY
A1490_WRITE_SET=artifacts/rc-a1490-prep/{run-when-ready.mjs,native-postgres.mjs,progress.log},artifacts/rc-a1490/{contract.md,baseline.json,result.json,validation.log,run/**},apps/api/.dist-rc-a1490-api/**,apps/user-web/.next-rc-a1490-user-web/**,apps/admin-web/.next-rc-a1490-admin-web/**,apps/mini-program-taro/dist-rc-a1490-mini/**,apps/{user-web,admin-web}/next-env.d.ts(TEMP_RESTORE_ORIGINAL),PLANS.md,docs/exec-plans/active/project-completion.md;SCOPE=CUSTOMER_TRIAL_15_STAGES_WITH_FIXED_PUBLIC_APPID_ORIGIN_CAMPUS
A1490_MINI_TRIAL_TRANSIENT=apps/mini-program-taro/.mini-trial-*/**;ONLY_DIRECTORY_CREATED_BY_CURRENT_BUILD;RESTORE_BASELINE
A1491_WRITE_SET=artifacts/rc-a1491/{verify.mjs,visit.mjs,run/**,result.json},PLANS.md,docs/exec-plans/active/project-completion.md;SCOPE=DEVTOOLS_EXACT_TRIAL_CANDIDATE_LOCAL_WRAPPER

A1.489 本地复验完成。旧草稿失去资格后提交从 HTTP 200 修为 404，重复并发提交只成功一次。两个临时数据库已清理，三种角色 10 项检查通过。线上 API 仍使用 A1.485。证据 artifacts/rc-a1489/result.json，SHA-256 10D0159770FC90FEBBF1A682A4B3A13442F493EB1304B5C8519C3361C9EDE688。

### A1.492 对客 15 项检查的 Windows 预加载路径修复

A1.490 首次执行在第 1 项 Node 预加载时报模块不存在，其余 14 项未执行，保护文件已核对，数据库未启动。最小对照为同一 Node 和 Corepack 在带引号的 Windows 原路径下失败，改成正斜杠后成功。保留 A1.490 失败回执及所有目录。A1.492 从第 1 项重新执行原 15 项，候选输入、网络隔离、内存及测试标准一致。CREATE artifacts/rc-a1492-prep/{run-when-ready.mjs,native-postgres.mjs,progress.log}、artifacts/rc-a1492/{contract.md,baseline.json,result.json,validation.log,run/**}、apps/api/.dist-rc-a1492-api/**、apps/user-web/.next-rc-a1492-user-web/**、apps/admin-web/.next-rc-a1492-admin-web/**、apps/mini-program-taro/dist-rc-a1492-mini/**。两处 next-env.d.ts 与构建器自建 .mini-trial-*/** 仅限工具临时写与还原。首次运行前验证实际 Node 子进程离线保护、pnpm 和核心模板。A1.491 未打开工程，其已规划 verify.mjs、visit.mjs 复核对象更新为通过检查的 A1.492 同包，其他标准沿用。PLANS.md 和活动计划共享本记录。

A1.493 条件诊断（只在 A1.492 网页端到端检查失败时运行）：CREATE artifacts/rc-a1493/{browser-loopback.mjs,run/**,result.json}。用同一浏览器自有新临时目录和回环静态页，比较原网络隔离参数与显式放行数字回环的参数；保持对外代理和解析拦截。记录回环 GET、实际 DOM 标志及退出状态；仅清理经身份核对的本次浏览器临时资料，保持其他测试和用户浏览器不受影响，禁止远端写入。

### A1.494 数字回环放行后的同一客户发布矩阵

A1.492 实际通过 7 项，第 8 项浏览器无法加载本机页面，随后 7 项未执行。数据库已关闭回收，保护文件复核通过。A1.493 真实 Edge 对照回执 SHA-256 E57C9845AE385FAC31272693295F5F29B0FDB9BAE0D4BF3FC1BB44F73CB53207。排除 127.0.0.1 和 [::1] 后本机 HTTP 和 DOM 恢复，两种配置下外部保留域名均被拒绝。A1.494 只以该实证修复 Chromium 回环规则，除新目录外沿用 A1.492 的 15 项测试、候选输入、资源和外网隔离限制；不修改产品与测试。CREATE artifacts/rc-a1494-prep/{run-when-ready.mjs,native-postgres.mjs,progress.log}、artifacts/rc-a1494/{contract.md,baseline.json,result.json,validation.log,run/**}、apps/api/.dist-rc-a1494-api/**、apps/user-web/.next-rc-a1494-user-web/**、apps/admin-web/.next-rc-a1494-admin-web/**、apps/mini-program-taro/dist-rc-a1494-mini/**。前批文件均只读，Next 类型和 Mini 构建器自有临时目录沿用原还原规则。A1.491 只接受最终通过的 A1.494 候选与回执。共享计划保留全部前次结果。
LATEST_PRIVATE_SITE_TRIAL=A1.521_RECHECK;STATUS=PARTIAL_EMPTY;ARCHIVE_SHA256=B51810339049021F3AC5527626620892B894181608D226773C7FB9A641DAF65B;RECEIPT_SHA256=38583F01E1FB1B439EAD1BD6A3A169E0A809C0B29CC1B7506E9BC6D3B33190F8;RELEASE_READY=NO

A1.645 构建环境记录。D 盘 Ubuntu 挂载因空间不足失败，改由已存在的 WSL 系统环境在专用临时路径完成本机 Linux 构建。只在本批隔离目录保存产物与回执。

### A1.652 已授权发布收尾：Mini HTTPS 网关

2026-12-01，本批网站/API已部署，GitHub产品提交e7537faca20e7ba5dca732730b2a8452bd3be1c1。新增校区选择、教师照片与学习/隐私等小程序接口被旧443网关精确清单拒绝，且其关闭默认请求头转发，所选校区与照片版本号未传递。使用真实Nginx与纯合成回显服务复现旧配置失败，补充精确方法/路由、既有查询格式、经服务端再次校验的校区选择和照片版本头。普通JSON仍64KB；仅教师PNG照片路由上限3MB。鉴权、角色、校区、私有接口默认拒绝与既有后端边界保持。候选80项实测PASS，配置SHA-256 D0D6E3C6B7DBB18069C962C73FECEE1916ABD965CC11E9F126818C9B1E5DCED3。

精确写集：CREATE artifacts/rc-a1652/run/learning-review/release/{read-mini-gateway*,probe-mini-gateway.py,patch-mini-gateway.py,run-mini-gateway.mjs,apply-mini-gateway.py,mini-gateway-*.json}；MODIFY PLANS.md、docs/exec-plans/active/project-completion.md。既有云端网关只修改 /etc/nginx/enhe-contact-a1646/candidate-mini.conf（原SHA FF40F650E863C8A46DD469A509F579062F44F15E6FB0AE0D1F10351D1E802367），保留私有原件，原子写入、nginx -t后reload；任一步失败恢复原配置。无SQL、账号、班级、绑定或权限变更。既有用户发布授权与本批已批准6517范围持续有效，执行前复验全部15项门禁和19份已批准产物哈希；不改封存原件。先验证公网只读响应，再上传原生验证同一1.0.6产物；审核提交仍需平台实际回执。

### A1.652 负责人已指定的成人教师名片初始化

最终公网公开投影未读到负责人指定的杨老师名片；旧 seed/teacher.json 仍为 PREPARED_NOT_WRITTEN_TO_SERVER。沿用负责人本轮明确提供并授权公开的唯一成人资料和原始照片（1,685,875字节，SHA-256 612D9EB202467ABF729383681601C85ECE5BEFBA3A5BDAF7481AA23682B0BECD），不进入Git、测试数据或普通日志。公开介绍归属当前网站唯一有效公开引用的校区，不修改老师账号实际归属。仅在唯一有效公开校区、唯一既有五校区最高机构管理员且无同名/同编号资料时初始化一条公开名片，并记录两项既有内容审计事件。使用既有API数据库身份的原有权限，单一串行事务；不新建身份、不修改权限、不写入孩子、班级或家庭资料。先只读预检，再写入并公开读回原图哈希。精确新增 artifacts/rc-a1652/run/learning-review/release/initialize-authorized-teacher.{py,mjs} 与 authorized-teacher-*.json；同步本计划及 docs/exec-plans/active/project-completion.md。

### A1.652 登录页窄幅布局回修与Mini标志核验（2026-12-01）

负责人当前明确要求 /web/login 不要全屏、移除文案背景、页尾置底，验证后推送部署。采用轻量同批回修：登录内容居中限宽1080px，保留桌面左右两列和手机单列；去掉文案区域的通用标题卡标记，使用登录页专属最小视口高度弹性外壳，使短内容时页尾位于底部、长内容自然下移，不固定遮挡。绿色、OPPO字体、原文案与登录/退出/角色跳转不改。

精确写集：MODIFY apps/user-web/src/app/web/login/page.page.tsx、login-panel.module.css；MODIFY PLANS.md、docs/exec-plans/active/project-completion.md；CREATE artifacts/rc-a1652/run/login-layout/**（浏览器尺寸、截图、相关检查、同源Linux构建输入/归档和仅用户站切换回执）。管理站、API、数据库及Mini源码/依赖不变。复用上一候选未受影响的门禁须先验证相应源码/已封包哈希一致；重跑登录页状态与1366/1920/390等布局、页尾、键盘与滚动检查，相关Lint/类型/构建、同版Linux包核验。部署至既有用户站目标，保留旧包供回退，不改API、管理站或网关。

Mini追加要求：负责人横版原LOGO与源码、已上传待审1.0.6内 miniprogram/assets/brand-logo.png 的字节与哈希完全一致（20621字节、FD9201471DA20753A753A6DE08180647384B4CDD5B7281A7E3F2542C901EFED7），顶部实际代码引用此图并按比例展示。保留正在审核的1.0.6，审核通过发布后生效，不重复上传覆盖。

登录页回修本地复查：限定1080px、文案透明背景、弹性页尾通过10组尺寸/状态（1920、1366、2560、390、768、683及管理员/老师/家长），键盘输入、登录和退出通过；同一Linux独立发布包再跑10组通过，1920×1080下页尾底边=1080，保留原OPPO字体。用户站全量Lint、类型、Linux正式构建/归档、首页/咨询/原视频封面与跳转烟雾通过；设计扫描无发现。其余API/管理站/Mini源码未变，复用已有对应门禁并逐项验证原证据和产物哈希。新登录包SHA-256为1BAB196BEA6480CB04B3C991B1CD1CDDCA18311D14AC8D2998C6ACB4CF1903E7。拟使用既有腾讯云主机的单用户站蓝绿切换，旧包保留；API、管理站和网关不变。脚本早期路径和匿名状态名误写均已按实际源码修正；未配置API的隔离静态预览返回503属于未配置分支，正式部署仍必须验证未登录接口401。以上原失败回执保留，不当作产品PASS。


### A1.652 校区切换与账号归类回修（2026-12-01）

负责人新增要求：解决 tongxin-owner 校区切换保存失败；账号管理及老师账号显示全部已授权校区，选择后加载该校区账号/班级/学生，创建账号归入所选校区；管理员校区切换器移至菜单底部，桌面及手机同步。

已只读确认该最高管理员有五校区 ACTIVE 范围，无需修改账号权限。线上 /etc/nginx/enhe-contact-a1646/candidate-internal.conf 在 proxy_pass_request_headers off 下遗漏 X-Campus-Selection，浏览器 Cookie 到后台的校区字段丢失。账号创建界面另有仅保留 selected_id 的主动过滤。按现有发布授权完成修复、全部相关门禁后推送既有远端分支及部署既有腾讯云双站；不修改 API 源码、数据库、账号权限、依赖或已上传的 Mini 1.0.6。

精确写集：MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、apps/user-web/src/app/web/campus-selector.tsx、apps/admin-web/src/app/admin-shell-frame.tsx、apps/admin-web/src/app/admin-shell.css、apps/admin-web/src/app/admin/account/account-panel.tsx、apps/admin-web/src/app/admin/accounts/managed-accounts-panel.tsx；CREATE scripts/web-campus-gateway.mjs、scripts/web-campus-gateway.test.mjs、apps/admin-web/test/campus-selection-browser.mjs；CREATE artifacts/rc-a1652/run/campus-switch-fix/**（根因复现、五校区 UI/数据库闭环、15 项门禁的重新执行或同源哈希复用、双站 Linux 构建与部署回执）。若必须扩大产品写集，先更新本段。

验证：先保留线上代理原配置及哈希，复现代理遗漏校区、账号下拉框只显示一个校区、菜单底部缺少切换器；再修复并验证五校区来回切换、刷新/跨页保持、账号和班级隔离、新账号归类、失败恢复、越权拒绝及 390/1366 布局。新网关只增加已授权校区标头透传；租户/校区授权仍由后台验证，不新增公开路径，不重启 API，不访问儿童/家庭真实记录。部署前核对原分支和目标身份、完整门禁及同版包哈希；网关和双站保留旧版本供回退。

本地合成验证另新增 artifacts/rc-a1652/run/campus-switch-private/**，用于新建独立 PostgreSQL 56542 的随机凭据、加密测试密钥和本机 TLS；使用 ACL 限制，不暂存、不提交，停止时清空测试凭据。保留其他已运行验收环境。

本地回修结果：旧代理丢失校区及旧下拉只显示一个校区均先复现失败。新代理回读及两项约束测试通过；真实独立 PostgreSQL/Nest/双站浏览器完成五校区切换、刷新保持、五次账号创建，涵盖老师、家长、机构管理员，新会话精确读回校区/班级/绑定；单校区、伪造校区头及跨源请求拒绝通过。36 个管理页面均 200；1366/390 菜单底部定位、滚动及失败重试通过。双站类型、Lint、Linux 正式构建和同包浏览器检查通过，设计扫描无发现。两个 Linux 包分别为 user 5F05E80901812206346BEC7F7C3F2390C36860B7A4BDBE3829BD8E3A2FA655E4、admin 4F0CAA9CC7F0B29E08B4033EA4888442721207C0C626B80891A044CBBFFF087A。早期纯 UI 预览配置误用 HTTP 被正式管理站拒绝，已改用可信本机 TLS 后通过，不修改产品安全条件。远端预检只读通过；15 项门禁封存后执行既有授权的推送和双站/私有网关切换，保留旧包与配置供回退，API/Mini/数据库/权限不变。

2026-12-01 22:58（北京时间）发布回执：产品提交 b1c7f9672968f9bdf84a985e2b6e44a8822b4441 已推送既有 feature/phase-1b-task-19-final-delivery-acceptance 分支并远端读回一致。15 项门禁 PASS（重跑双站8项，复用且验证40份原证据的未变API/Mini7项）。双站部署至 /opt/enhe-trial/releases/a1652-campus-switch，活动端口18381/18382；私有代理新SHA 5BD3C38FA57D2B11BF94DFE7BA4C9404A8E3627B8334C8C1F1C5B28D4AA1B198。公网15项检查及远端活动包/配置再次核对通过；原视频封面、教师照片哈希保持，API和Mini网关未变。旧包保留，旧站服务已停用节省内存。未执行账号/权限/数据库业务写入。负责人原浏览器标签控制连接失败，故其现有会话实点检查为 NOT_RUN；不影响上述合成闭环及已部署包证据。详细回执 artifacts/rc-a1652/run/campus-switch-fix/{gates.json,remote-deploy.json,remote-readback.json,public-and-git.json,report.md}。

### A1.652 菜单及账号编辑补齐（2026-12-01）

负责人当前新增：菜单不重叠、移除侧栏“机构管理工作台”；已有账号可编辑，老师支持更换所属校区和负责班级；选定校区后以名称在左、复选框在右的列表展示该校区全部有效班级。沿用现有卡片、颜色、字体和五校区隔离。

精确写集：MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、apps/admin-web/src/app/admin-shell-frame.tsx、admin-shell.css、admin/accounts/managed-accounts-panel.tsx、admin/accounts/managed-accounts.module.css、api/admin/[...path]/handler.ts；MODIFY apps/api/src/nest/{api-tokens.ts,invite-account.store.ts,invite-auth.service.ts,identity.controller.ts,prisma-invite-account.store.ts}；CREATE apps/api/src/nest/prisma-managed-account-editor.ts；CREATE packages/contracts/src/managed-account-edit.ts，MODIFY packages/contracts/src/{index.ts,operation-audit.ts}；CREATE apps/api/prisma/migrations/202612010011_managed_account_edit/migration.sql（只扩充既有账号审计允许的UPDATED动作）；CREATE apps/api/test/managed-account-edit.integration.test.ts、apps/admin-web/test/{managed-account-edit-browser.mjs,managed-account-edit-proxy.test.mjs}；CREATE artifacts/rc-a1652/run/account-edit/**，以及 ACL 受限的 account-edit-private/**；必要时 CREATE scripts/grant-managed-account-edit.sql，远端迁移/权限变更需在本地闭环和准确脚本封存后按AGENTS单独确认。

账号编辑只在已授权机构及来源校区内读取，目的校区重新依据服务端现有管理员成员关系验证。角色、用户名和密码不通过此编辑入口改变；不允许管理员自改归属或替其他机构改账号。老师跨校区采用停止旧成员关系并建立目的校区有效关系，保留旧关系及所有业务历史引用，重建目的班级分配并撤销旧会话，支持网页和Mini重新读取统一身份。同校区修改校验版本及班级集合；家长已有监护关系不得随账号编辑静默迁校或迁移学生，仍可编辑显示姓名。管理员跨校区需保证原校区仍有其他有效管理员。所有修改记录操作者和所涉校区审计。无真实业务试写，不读取真实孩子资料。

验证顺序：旧版复选框尺寸/菜单布局及缺少编辑接口先复现；契约及API拒绝分支、独立PostgreSQL真实编辑/迁校/班级/审计/刷新/旧会话失效及历史保留；桌面1366和手机390等尺寸、展开折叠滚动、列表勾选和提交失败恢复；API/双站相关类型、Lint、构建和15项门禁。拟在已有发布授权内推送及部署；Mini1.0.6待审包不覆盖，新归属通过统一API生效。新增SQL在负责人单独批准前仅在独立合成数据库执行。

本批本地验证与授权（2026-12-02）：旧界面复选框实测932×44px；现已改为按校区逐行展示、20px原生勾选框靠右。菜单固定品牌及底部校区选择，中间独立滚动，移除侧栏重复工作台文案。账号编辑采用严格四字段契约、持久化版本检查及服务端重新校验来源/目的校区；跨校区保留旧成员关系与业务历史，撤销旧会话，新登录读取目的校区和班级。家长只允许编辑姓名，迁校保留在学生与关系流程处理。

真实独立PostgreSQL/Nest集成、Windows及最终Linux双站同包浏览器闭环PASS，覆盖同校区编辑、跨校区归类、旧会话401、刷新读回、并发409、越权拒绝、503保留表单、空班级和390/1366菜单布局。API主套件重新执行PASS（固定端口的未变专项另按旧证据逐项校验）；API/双站类型、Lint及Linux正式构建PASS。临时测试归档错配由封包守卫识别并保留原失败证据，重新封包后逐文件核验及同包浏览器复跑PASS；无远端写入发生在此之前。

负责人本对话已明确批准202612010011_managed_account_edit，SQL SHA-256 2FE019096C05E2C8BEA578E9969C28A68E80E15C3C1AF9E0D4EA7231524846F6，仅扩充账号审计UPDATED动作。云端只读权限检查确认既有API权限已足够，无需新增授权。发布仍以15项门禁封存、同版源码/网站/API包和53项迁移哈希核对后执行；新包及旧版本均保留供回退。不修改待审Mini1.0.6产物，复核原产物、原生验证和上传目录一致性。

最终可读性复查补充：新编辑按钮普通文本对比度实测4.38:1，低于4.5:1；将该按钮文字由#173b2d加深为#103024（5.06:1），字号、字体、背景和业务逻辑保持。精确写集仍为原允许的managed-accounts.module.css及两份共享计划；artifacts/rc-a1652/run/account-edit/contrast-fix/**保存补验。仅重新执行受影响的管理站Lint、Linux构建/封包、成品按钮样式检查及网站切换，API和已批准迁移不重复执行，其他原门禁按不变源码及哈希复用。


2026-12-02 本批发布回执：产品提交 c51d04a23d1c4dfaf5c7d291e641946aa87ebcb1 已推送并部署。15项门禁PASS（核心阶段12项重跑、3项同源复用，原40份证据及Mini174文件核对；最终文字颜色另重跑Lint/构建和成品样式）；独立数据库、Windows/最终Linux同包浏览器、API主套件427用例及身份/校区/BFF回归通过。审批SQL 2FE019096C05E2C8BEA578E9969C28A68E80E15C3C1AF9E0D4EA7231524846F6 已执行，只扩充账号审计UPDATED动作，原52项迁移哈希保留；既有API权限足够，未新增权限、未修改现有账号或业务资料。双站新根目录/opt/enhe-trial/releases/a1652-account-edit-contrast，端口18401/18402；API归档 3724A92FF432DFCCB5AA8298468F90E7777A8BE31FCA483ADD78B51CD16CCFF9。实际部署逐项读回用户站2447文件、管理站1887文件及API/迁移380文件，公网15项PASS；原媒体和私有/Mini网关保持。旧网站包和API/contracts备份保留。侧栏/账号编辑/校区班级列表已生效，保存后被编辑账号旧会话失效并重新登录。Mini1.0.6待审包未覆盖；账号变更通过统一API读取。负责人原浏览器实点NOT_RUN（控制通道不可用），未做真实业务写入。独立预览及PG56543/55435停止、4个私有凭据文件清空、合成历史保留。具体证据 artifacts/rc-a1652/run/account-edit/{gates.json,remote-migrate.json,remote-activate-api.json,remote-deploy-sites.json,remote-readback.json,public-and-git.json,cleanup.json,report.md}。

最终颜色回修对应证据补充：artifacts/rc-a1652/run/account-edit/contrast-fix/{gates.json,color-result.json,remote-deploy-sites.json,remote-readback.json,public-and-git.json}。当前网站产品提交c51d04a23d1c4dfaf5c7d291e641946aa87ebcb1；API保持7050857d88db98b5be05f63f86fdd6498329d486（API源码无后续变化），获批SQL只执行一次。文字对比度成品实测5.064:1。

### A1.652 双端调校区复验与工作台标准模板（2026-12-02）

当前边界由负责人明确限定为：先复验老师校区/班级调整的网站和Mini同步及隔离，再提供一套标准页面模板，待确认后才开发新增功能、全站改造、推送及部署。本轮禁止修改apps/packages产品源码、数据库结构或云端业务资料；不推送、不部署、不覆盖原已上传Mini产物。

允许写集：本节及docs/exec-plans/active/project-completion.md同一边界；CREATE artifacts/rc-a1652/run/workspace-standard/**（复用已验证源码/产物的隔离测试夹具、原生Mini副本、页面审查记录、标准模板HTML/CSS/JS及桌面/手机截图、验收说明）；CREATE workspace-standard-private/**（ACL受限的本地合成数据库56544随机凭据及私有测试文件，不暂存、不提交，结束后清空）。原工作根目录现场保留。

复验：实际网站账号编辑来源校区/负责班级，网页及Mini旧会话拒绝，新登录读回目的校区和精确班级；同校区未负责班级、原校区、其他机构与家长身份的名单接口拒绝，历史保留。原生验证优先使用原已上传1.0.6同版的独立副本和本地真实API/数据库转接；转接不伪造业务响应、不访问真实供应商或家庭资料。手机端实际版本和原生开发工具证据分开记录。

模板沿用OPPO Sans 4.0、浅绿背景、白卡及学生转班页的表单密度；统一内容宽度、标题/副标题左边线、卡片间距、字体层级、按钮和状态。提供班级清单、人员按班级归类/编辑及状态、双列和审核页、老师/家长视图与390px适配。机构管理员模板移除页尾，人员页去除重复校区标题，刷新紧随老师名单标签。班级重命名须更新关联而保留历史；学生班级变更沿用另一审核人批准生效的规则，退园为保留历史的状态，页面应明确这些语义，不绕过审批。模板仅内存示例数据，等待负责人确认后才开展业务实施。

### A1.652 工作台模板已确认，进入业务实施（2026-12-02）

负责人已在本对话明确选择“按这套标准实施（推荐）”。该确认替代上一节“等待模板确认”的停止点；标准以 artifacts/rc-a1652/run/workspace-standard/approved-template.json 的冻结文件和哈希为准。实施班级清单/创建/改名、名单按班级分类、学生转班申请与正常/请假/退园显示、三角色工作台统一，并复验老师改校区和班级后网页与Mini共用数据和隔离。保留现有角色、两人转班审核、历史资料、私有网关及发布目标；不修改真实家庭资料。

首次产品修改前的精确写集已记录在 artifacts/rc-a1652/run/workspace-standard/write-set.json（MODIFY 104条，CREATE 8条；另含本计划、活动计划和本批验证产物）。新增路径发现时先补同一清单再修改。不安装或升级依赖；使用既有Node/pnpm/PG及Next/Taro工具链。班级采用稳定引用与可变显示名分离，旧端原有字段保持兼容。学生转班复用既有申请与独立审核，不直接覆盖班级。

验证：先最小数据库行为失败用例，再实现并复查；五校区/其他租户/三角色隔离、人数与会话失效、并发旧版本拒绝；各页桌面和390px布局，双列与全宽同边、白标题卡、字体和无管理员页尾；网站与Mini实际运行及原生同包核验；最后15项门禁和最终产物核对。新增SQL/必要DB授权仍须本地验证后单独批准；推送/网站部署/Mini上传沿用已有条件授权，门禁未全通过前不执行远端写入。

模板复查补充写集：apps/admin-web/test/admin-navigation.test.mjs，更新真实侧栏已有 CampusSelector 的测试依赖、按现有路由核对全部导航及无管理页尾；保留平台权限边界。实际封包复现标题/内容卡间距 0px 与班级请求网络中断英文提示，使用原写集内共享 CSS/班级面板修正，并在发布包重跑。

Mini 路由回归写集补充：apps/mini-program-taro/test/staff-monthly-page.test.mjs，把本次新增的 admin/classes 纳入完整路由集合断言；保留旧页面及无重复断言。原生同一 176 文件产物已验证班级页及跨端读回，不改产物或页面权限。

2026-12-02 标准模板实施本地收尾：班级清单/创建/稳定引用改名、教师显示名称映射、人员按班级分组、独立转班审核及正常/请假/退园联动已实现。当前同版 Linux 双站和真实 PG 合成验收通过：64个角色入口128次桌面/手机检查，另8个访客入口16次；1440/1920同边、390/768/900菜单及键盘焦点、24px卡片间距、中文网络重试、管理无页尾均通过。班级浏览器闭环与本地数据库集成通过，API主套件427例、8组固定端口回归、契约70例、Mini281例及三端类型/网站Lint通过。176文件/42页Mini同包原生检查完成：网页改老师班级和校区均撤销旧会话，网站与Mini新登录读回一致，其他四校区403，Mini新建班级由网站读回。手机原1.0.5不冒称已更新。Mini网关仅拟新增三条精确方法/路径规则，本地真实Nginx验证新路由、校区头、身份头和拒绝分支通过，无远端配置更改。

本地补充全旧套件检查另行保留：user-web旧模拟服务入口断言8项与既有导航不符；admin旧library本机模拟1项503、1项预置skip；它们的产品处理器/断言与基线相同，未削弱。源码公共页测试所需esbuild本机版本错配、Linux测试依赖缺失，按INFRASTRUCTURE_ISSUE记录并停止该补充套件试错；实际Linux产品构建和72入口144次浏览器结果分列。此类结果不伪称为通过，也不替代本批真实产品门禁。当前为单代理自检，不称独立QA。

LOCAL_IMPLEMENTATION_AND_TARGETED_VALIDATION=PASS；新增迁移202612020001_class_directory及三列UPDATE授权仍PENDING_OWNER_APPROVAL（说明artifacts/rc-a1652/run/workspace-standard/implementation/migration-approval.md，SQL 665DD6370503E81C0AFC4C4F7AAACBD7AAC363EF3600E957CAB548E0D97449C6）。本次PUSH/WEBSITE_DEPLOY/MINI_UPLOAD=NOT_EXECUTED，数据库迁移/授权/远端写入均未执行。后续批准后按既有目标、全部门禁与同包哈希执行，不覆盖正在审核的Mini1.0.6。


### 2026-12-02 工作台标准模板实际发布（替代上节等待授权状态）

负责人已明确批准本次班级数据库迁移及三列更新权限，原SQL 665DD6370503E81C0AFC4C4F7AAACBD7AAC363EF3600E957CAB548E0D97449C6 和列权限22C2AFB1239AC5830A30A680AFEA944763D8A7BDD1867DFD5CDFDE26550747CA保持。15项本地门禁与同包原生验证通过后，产品提交5290a4ccd870eaec0e224826578d7f4611b5331e已推送至原GitHub目标分支；获批迁移执行成功、原53项哈希保持、54项目录一致，临时迁移身份撤销且复验不存在，仅新增display_name/version/updated_at列UPDATE，未写入账号或业务资料。

网站和共享API已部署、逐文件核对用户站2448、管理站2417、API/目录381文件；网站根/opt/enhe-trial/releases/a1652-workspace-standard，端口18411/18412，API保留既有14646服务。Mini网关三个精确路由规则已接通，原网页私有网关保持。公网登录/访客/匿名权限、新样式哈希、桌面和手机登录布局及页尾通过。旧包和API备份保留，未新建付费资源。

Mini1.0.7官方CLI上传成功（1490852字节、42页、176文件），上传及预览后仍与原生验收副本同哈希；官方成员预览码已保存。负责人本轮说明线上1.0.5、审核1.0.6仍在审核。1.0.6未撤回，1.0.7尚未提交审核或正式发布；平台页面因Edge通道超时未直接读回，手机正式版不冒称已更新。剩余边界为保留现有审核，待其结果后提交1.0.7审核并在通过后发布。此前本地验证期间的合成进程/临时凭据已清理，历史保留。

当前真实状态：WEBSITE_DEPLOYED_AND_VERIFIED=YES；SHARED_API_DEPLOYED_AND_VERIFIED=YES；MINI_1_0_7_DEVELOPMENT_UPLOADED=YES；MINI_1_0_7_AUDIT_SUBMITTED=NO_WAIT_EXISTING_REVIEW；MINI_PRODUCTION_PUBLISHED=NO。整体PARTIAL，不能写成三端正式发布完成。回执artifacts/rc-a1652/run/workspace-standard/implementation/release/{release-final.json,report.md,gates-approved.json,remote-migrate.json,remote-deploy-sites.json,remote-readback.json,mini-gateway-apply.json,public-and-git.json,mini-upload-command.json}。


### 2026-12-02 Mini1.0.7逐项全流程验收

负责人明确要求完成小程序全部功能的逐项全流程验收。以已上传1.0.7（42页/176文件，artifact a41f4a0062ff81a5672ef57b6bf30500e13cf8d9df305f4445bf7e25d6e519e9）为候选，在独立PostgreSQL56546及真实Nest API执行原生页面操作、持久化读回、三角色交接、失败重试及校区/班级隔离。开发工具原生运行、自动化组件测试和手机真机分别记载，不能互相替代。保留审核中1.0.6及所有现网业务资料，不执行生产业务写入。

本轮初始写集仅MODIFY PLANS.md、docs/exec-plans/active/project-completion.md；CREATE artifacts/rc-a1652/run/mini-full-flow-107/** 和ACL受限 mini-full-flow-107-private/**（随机本地合成凭据，结束清空）。产品写集初始为空，发现缺陷时先补精确路径再修复。复用既有依赖，不安装/升级。先盘点42页和实际操作，再逐项原生验收及跨端回读，最后修复复测并交付一份完整矩阵和证据。不得将局部PASS写成全部功能PASS；手机/平台未执行项如实保留。


本轮验收缺陷补充精确写集（先记录后修复）：MODIFY apps/mini-program-taro/src/pages/staff/child-monthly/index.tsx、src/pages/admin/audit/index.tsx、test/child-monthly-pages.test.mjs。MINI-01为零来源月报显示可提交但API409，界面需禁用并说明前置；MINI-02为审计已展示账号安全事件但页尾仍宣称不含。无数据库/权限变化；新旧Mini产物独立封存，复用全部不变测试并对新包重跑相关原生及发布门禁。


MINI-03真实原生缺陷：生成接送凭证HTTP200但Mini仍按旧两字段解析，页面进入ERROR。补充MODIFY apps/mini-program-taro/src/pickup/parent-pickup.ts、test/pickup-client.test.mjs；严格接收后端四字段并核对当前授权ID/版本，拒绝错配和多余字段，返回页面只需的临时凭证/期限。共享API及数据库不变。


MINI-03回归写集补充MODIFY apps/mini-program-taro/test/pickup-pages.test.mjs：保留原二维码清除/身份切换/过期断言，将合成服务回执改为现行四字段契约。


MINI-04显示修正写集：MODIFY apps/mini-program-taro/src/pages/parent/learning/index.tsx。原生已验证请求层级0至3，但按钮显示1至4，与家长设置的第3层上限不一致；改为显示实际0至3，不更改提示内容、学习流程或服务端限制，最终新包重新实点验证。

MINI-05原生文件缺陷写集：MODIFY apps/mini-program-taro/src/auth/invite-session.ts、test/invite-session.test.mjs。官方开发者工具实际wx文件读取返回跨JavaScript上下文的ArrayBuffer，instanceof误判；用原生byteLength getter核实真实缓冲区及33字节至3MB范围，拒绝伪造对象、TypedArray和越界尺寸。保留路径、版本、角色和后端PNG校验；不改数据库、API或权限。先增加跨上下文失败用例再修复，重新构建封包并实测原生上传/发布/撤回。

小程序逐项验收阶段回执（2026-12-02）：官方微信开发者工具42页与各业务主链、五校区切换及老师调岗跨端失效、角色/租户隔离均已执行。修复MINI-01至05，自动回归284/284且无跳过；TypeScript/Taro构建exit 0，15项本地发布门禁PASS（12项API/网站同源证据经哈希复核复用）。最后包1bac5df5061bbdeef1ad72f9b93aeca7a24c2e14186d96eb03c6c67cacb1e6d4，42页176文件，源码输入215条匹配；与前业务候选仅common.js中的文件校验变化。最后包重跑所有页面、修复路径和新孩子完整到离校；真实二维码画布解码、PNG字节原生解码及撤回404通过。证据与一份有效矩阵在artifacts/rc-a1652/run/mini-full-flow-107/{acceptance-report.md,acceptance-matrix.json,gates-v3.json,native-progress-v3.json}。手机摄像头及微信文件选择NOT_RUN，已打开专用二维码等负责人扫码，不能当作真机完成。没有API/网站/数据库变更或现网业务写入，不重部署相同网站；已在审核版本不撤回或覆盖。推送和开发包上传沿用已获批范围，均须核对具体回执后报告，未上传不得称已上传。


MINI-06真机扫码恢复缺陷（2026-12-02）：真实iPhone扫描后输入框未保留匹配结果，保持未通过，不上传或发布。先以真实页面组件回归复现相机引发hide/show与扫码回调的两种顺序，再修复。精确MODIFY写集：apps/mini-program-taro/src/pages/staff/pickup/index.tsx、apps/mini-program-taro/test/pickup-pages.test.mjs、PLANS.md、docs/exec-plans/active/project-completion.md；QA证据继续CREATE artifacts/rc-a1652/run/mini-full-flow-107/**。只允许同一当前身份、同一校区、同一未离开的页面接收本次原生相机结果；切账号、切校区、返回、卸载及晚到确认继续拒绝。不得保留学生预览或放宽后端核验。原生相机保持真实，开发工具结果不能替代真机复验。无API、数据库、权限、依赖变更；新包独立构建封存，相关门禁与同包微信工具/真机复核通过后才执行既有发布授权。


负责人2026-12-02明确要求“旧测试记录不要保留”。本轮旧PG56546专用合成集群及其业务数据、临时凭据和旧运行记录已按精确目录核对后清除；上线资料、源文件和发布回退包未纳入删除。仅生成并保留当前v4候选的最新验收记录。MINI-06已由真实页面回归复现并修复，286/286自动测试、类型检查、构建通过；v4封包80192abdaec1c5b1785403d6bf69c5616cedb48f3ee95fd94d91f1019a256a86，真机全流程仍待新包复验，尚不具备推送/上传/发布完成状态。


MINI-07小程序全端UI优化（2026-12-02，负责人四项截图明确授权）：沿用既有品牌与业务路径，排查42路由，统一按钮盒模型、可读禁用状态、深绿/浅绿文字对比、卡片/标题/间距；首页和两工作台入口两列，表单保持合理全宽，轮播控件独立，删除一日流程餐食入口及重复说明。精确MODIFY白名单：
apps/mini-program-taro/src/app.css
apps/mini-program-taro/src/components/role-home.css
apps/mini-program-taro/src/components/supply-panel.css
apps/mini-program-taro/src/pages/account/index.css
apps/mini-program-taro/src/pages/account/index.tsx
apps/mini-program-taro/src/pages/admin/audit/index.css
apps/mini-program-taro/src/pages/admin/operations/index.css
apps/mini-program-taro/src/pages/admin/staff-credentials/index.css
apps/mini-program-taro/src/pages/admin/statistics/index.css
apps/mini-program-taro/src/pages/auth/login/index.css
apps/mini-program-taro/src/pages/parent/binding/index.css
apps/mini-program-taro/src/pages/parent/care-record/index.css
apps/mini-program-taro/src/pages/parent/child-monthly/index.css
apps/mini-program-taro/src/pages/parent/fees/index.css
apps/mini-program-taro/src/pages/parent/health-notices/index.css
apps/mini-program-taro/src/pages/parent/home/index.css
apps/mini-program-taro/src/pages/parent/home/index.tsx
apps/mini-program-taro/src/pages/parent/learning/index.css
apps/mini-program-taro/src/pages/parent/leave/index.css
apps/mini-program-taro/src/pages/parent/notices/index.css
apps/mini-program-taro/src/pages/parent/pickup/index.css
apps/mini-program-taro/src/pages/staff/care-record/index.css
apps/mini-program-taro/src/pages/staff/child-monthly/index.css
apps/mini-program-taro/src/pages/staff/daily-report/index.css
apps/mini-program-taro/src/pages/staff/health-report/index.css
apps/mini-program-taro/src/pages/staff/leave/index.css
apps/mini-program-taro/src/pages/staff/monthly/index.css
apps/mini-program-taro/src/pages/staff/pickup/index.css
apps/mini-program-taro/src/pages/staff/workbench/index.css
apps/mini-program-taro/src/pages/staff/workbench/index.tsx
apps/mini-program-taro/src/pages/visitor/activities/index.css
apps/mini-program-taro/src/pages/visitor/activity-detail/index.css
apps/mini-program-taro/src/pages/visitor/day-flow/index.css
apps/mini-program-taro/src/pages/visitor/day-flow/index.tsx
apps/mini-program-taro/src/pages/visitor/home-school/index.css
apps/mini-program-taro/src/pages/visitor/home/index.css
apps/mini-program-taro/src/pages/visitor/home/index.tsx
apps/mini-program-taro/src/pages/visitor/institution/index.css
apps/mini-program-taro/src/pages/visitor/meals/index.css
apps/mini-program-taro/src/pages/visitor/public-info.css
PLANS.md
docs/exec-plans/active/project-completion.md
CREATE/QA写集继续为artifacts/rc-a1652/run/mini-full-flow-107/**，只保留最新有效合成验收记录。不得改变权限/角色/服务端/API/数据库/依赖；扫码MINI-06修复合并到同包。先最小复现/真实微信尺寸与颜色取证，再UI修正、自动回归/类型/构建、42页及跨端隔离、原生相机/文件真机验证；全部门禁PASS前不推送、上传或发布，不覆盖既有在审版本。不同代理仅在明确互斥Mini写集工作。


MINI-07相关测试写集补充：MODIFY apps/mini-program-taro/test/visitor-home-images.test.mjs。仅将断言当前JSX已经不使用的.institution-activity-photo样式，改为断言实际图库.mini-campus-slide的尺寸与教师图片样式；保留全部素材、3秒轮播、可读替代文案和跨端五张照片一致性校验，不减少断言覆盖。


MINI-07验收一致性补充写集：MODIFY apps/mini-program-taro/src/pages/visitor/institution/index.tsx、apps/mini-program-taro/test/visitor-public-info.test.mjs、apps/mini-program-taro/test/visitor-meals.test.mjs、apps/mini-program-taro/test/parent-learning-pages.test.mjs、apps/mini-program-taro/test/staff-monthly-page.test.mjs。餐食入口由一日流程移至学园介绍服务操作组，保持公开餐食可达。旧测试正向要求已删除入口和不合格浅绿白字，与当前明确需求冲突；改为检查正确入口/一日流程无餐食入口及现有深绿居中/换行按钮，保留全部业务、权限和素材检查，原生复验另核实真实对比度。封包必须重新读取这些当前源码，不复用更改前构建。
MINI-07同源封包与本地门禁（2026-12-02）：候选275f7e43deca7fbdc92ff5003a8d57752995f744f41ab2cab30731bf91dc7274，42页/176运行文件/215源码输入逐字节匹配；286/286无跳过、类型与Taro构建PASS，15项门禁PASS（12项未改API/网站原证据重新核对哈希）。独立源码审查和官方微信390视口初验已定位并修正两列、disabled、通知/证照/状态色、关系摘要布局和小触控等问题。最终同包多尺寸/42页和真机全流程仍在验收，推送/上传/发布保持未执行；不将源码、模拟器或旧包结果标为最终真机PASS。

MINI-08真机PNG选择缺陷（2026-12-02）：负责人在iPhone两次进入微信原生选择器，已将同芯LOGO发到本人文件传输助手但列表为空，上传请求为0。当前chooseMessageFile type=file按官方Taro 4.x定义排除图片和视频，PNG聊天图片无法出现。精确MODIFY写集：apps/mini-program-taro/src/community/panel.tsx、PLANS.md、docs/exec-plans/active/project-completion.md；CREATE apps/mini-program-taro/test/community-photo-picker.test.mjs、QA证据artifacts/rc-a1652/run/mini-full-flow-107/**。将来源筛选改为all、清楚标注从微信聊天选PNG；原有3MB/真实PNG字节/版本/角色/校区/后端校验不变，不接相册新接口、不扩大格式、不改API/数据库/权限/依赖。先实际组件最小失败回归再修正；封存v10新包，v9相机PASS只作已验证前版证据，不冒充v10同包全流程。v10全部本地门禁、同包UI与真机全流程完成后沿用既有推送上传授权；之前不发布。

MINI-09原生选择器返回竞态（2026-12-02）：v10已能显示并选择聊天图片，但实际/photo上传为0、页面最终无提示。真实CommunityPanel+InviteSession回归确定复现：picker挂起→useDidShow/load将身份暂CHECKING→PNG读取完成而postPhotoAuthenticated拒绝→load又清空错误。新增第4项实际组件回归先FAIL（0!==1），前三项仍PASS。精确MODIFY沿用apps/mini-program-taro/src/community/panel.tsx、apps/mini-program-taro/test/community-photo-picker.test.mjs及两份计划；QA写集同前。只修正原生文件往返与身份刷新时序，保持同一账号/校区/页面归属、离开或切身份后的晚回调不得上传，取消/重复选择/大小/PNG/版本/服务端权限仍严格拒绝。独立v11构建、全部门禁及同包真机验收后才发布；v10仍未通过文件真机链，不推送上传。

MINI-07/08/09 当前同源验收（2026-12-02）：产品候选 v11 = aad1b4c1af696b35169a00d9bf641b017299b93f6ca0fd342aad1bd861f560d4，42路由/176运行文件/215源码输入，294/294无跳过、类型与构建及15项本地门禁PASS，网站/API/数据库/权限/依赖未改。同版真实iPhone已完成相机扫码→三项核对→唯一离校→家长读回，以及真实微信选图→PNG原生读取上传→公开字节比对/手机解码→撤下404和取消无上传。原相机凭证重放时也已过期；有效期内重复409另用新合成孩子的同一新凭证手工输入连续补验，两个证据边界分别保留。
独立覆盖审查补齐学习设置实改、待审请假撤回、有成员班更名、学生状态/分组、转班两班人数及双方老师读回等8个分支，并另增加实际iPhone42页按钮测量。全部既有项目保留，当前必需清单固定106项（包含页面/账号读取与业务、权限、硬件检查，不称106个完整写流程），清单SHA-256 98d7f750f0b3a9bbd15ae8e22e14df003f944a58208bd2a30a446b6e6b5c8efd。4种模拟器尺寸与同版真机均须实际通过；未执行保持NOT_RUN，不借旧包结果。
23:04官方真机调试服务结束/WebSocket disconnected，C01家长评价在已经创建及两次管理处理后读取超时。隔离guard拒绝后续模块，未重建评价。旧测试进程在退出回执完成前被结束，已补做11个现有合成角色全设备退出核验（有效角色logout-all 200→me401；停用角色登录401）。首段原29条check/679条request/24页及原attestation按独立固定哈希冻结，包含原失败条目。新段须重新实测iOS/AppID及全部包字节，旧数组不改、新条目标segment2，并有分段清单；不宣称不间断连接。当前25项最终PASS，C01仍未闭合，剩余功能/实际UI与4尺寸未完成；新调试码等待负责人进入，不推送/上传/发布。当前唯一有效汇总仍为mini-full-flow-107/acceptance-{report.md,matrix.json,receipt.json}，保持PARTIAL。

MINI v11 第二段后续实际回执（2026-12-02，后于上述快照）：原合成数据库/API及双站恢复，未重播种，96表566行恢复前后指纹相同；实际iOS/AppID和176文件重新核对，隔离guard复测通过。C01从原评价续验PASS，没有重复创建。C02唯一老师草稿201后/me和community均200，尚未执行发布，即收到DevTools automator远程命令超时。23:51官方真机窗口显示未连接、服务正常，并每16秒重复“收到消息损坏 / incorrect header check”，没有可见新二维码；故按INFRASTRUCTURE_ISSUE停止整模块重试，不归咎于API或权限、不把基础库显示差异认定为根因。现26项最终PASS、C02保留FAIL；106项要求清单不变，实际UI及4种尺寸仍NOT_RUN，全部验收保持PARTIAL。事件证据mini-full-flow-107/phone-v11-evidence/segment2-transport-incident.json。仅更新既有QA写集和两份计划，不改产品或现网，不推送/上传/部署；保留当前草稿供按ID续验。

MINI v11 第三段实际续验（2026-12-03）：负责人报告已连接后，原SDK只读探测仍Remote debug connection lost，未执行角色动作。正常停止旧controller并补做11角色logout-all/me401后，保留S2原PARTIAL/未清空远端存储的事实；仅重开专用测试项目fullMode与官方agent服务，单SDK、同包实际iPhone自动连上Wi-Fi。新段在注入前两次读得旧binding/storage/pending均不存在，AppID/ios/176文件与缺绑定零请求guard均PASS。固定原老师ID原生编辑、公开、访客读回、撤下两次同ID201均真实执行；撤下后的最后手机读回再次超时，官方又未连接并报incorrect header check，故保留C02 FAIL及26项最终PASS，不重复创建或重新发布。独立后台只读证实原记录ARCHIVED/v3、公开连续两次无此ID，并正常logout200→me401；该证据不能替代手机最后读回。
S3实际stop仍PARTIAL/storagefalse，2捕获会话撤销成功；再独立11角色全设备退出，controller33208退出、50823/50824拒绝连接、SKY确认旧真机调试窗口已关闭。S332条检查/721条请求/24页全部封存，closure SHA fa8e7388c95891d77734c167a34337527b4937d770ce5bf59a429a2a0a109a45。后续只准备独立模拟器UI入口，必须复核上述终止/清理及全新devtools私有运行时，顺序执行原327/375/390/430与42页测量；原safe入口、106项真机门禁和发布条件不降低，UI结果不替代手机。仅QA写集与当前两份计划变更，不改产品/现网，不继续同路扫码，不推送上传部署。当前唯一验收记录保持PARTIAL。

MINI-10 最窄屏真实触控缺口（2026-12-03）：v11在官方327px模拟器实际完成42就绪页/248按钮测量，唯一失败为staff/monthly刷新按钮43.674999×45px，低于原43.9px触控门禁；5项目标布局仍PASS。正常STOPPED、6/6会话退出、storageCleared=true且restoreFailures为空。原因已由源代码和SDK size实现核对：该按钮不含refresh类名、全局紧凑按钮min-width规则未命中，组件仅min-height而继承min-width:0；不是已证实的SDK换算或同排挤压。精确MODIFY仅apps/mini-program-taro/src/pages/staff/monthly/index.css、PLANS.md和docs/exec-plans/active/project-completion.md；QA CREATE/MODIFY继续仅artifacts/rc-a1652/run/mini-full-flow-107/**。在原按钮选择器补min-width:104rpx，不改字号、颜色、43.9px阈值、接口、数据、权限或依赖。保留v11原失败与同包真机证据，不把它们转标为新包通过；新封包v12须重算215源码输入/176文件哈希、全部本地门禁和实际UI，真机同包功能要求与106项ID不降低。未通过前不推送/上传/发布。

MINI-10 新候选与后续真机前置（2026-12-03）：v12=63c49889025d37765a01dd6416bc7755ccb17139822a54503cfcf6a256ae2f29，215源码/176运行文件仅monthly CSS及其wxss各1文件变化；294/294、tsc与Taro真实执行通过，12个未改API/网页证据及源差异重核后，15门禁PASS。v11双份176文件与历史证据保持。v11常规iOS调试已自动连接，以固定evaluate调用wx.getDeviceInfo连续3次、9个RPC实读成功，型号/系统/AppID/首页及无旧绑定全部严格匹配；原callWxMethod单次超时原因未定，不视为产品或API不存在。该诊断无登录/mock/业务写入，32964已正常停止、50826关闭且两QA窗口实际关闭，回执SHA9CE8649FAF3936EDAB0331A8E9BC3C6EC38017F03F77FBFF3953BFEF4C2DA3A4。新包UI/真机仍须实际验证，旧26项不转标。
后续精确QA写集继续artifacts/rc-a1652/run/mini-full-flow-107/**，新增v12-functional/隔离本地测试实例（仅本机回环、明显合成数据、独立目录/私有凭据、候选固定），可复用既有PostgreSQL/Nest及已封Linux网页包，预留DB56547/API58178/网页64655-64658，启动前核实端口空闲。只新建本地合成库/角色/预置记录，不访问现网/真实儿童/外部模型，不改API/权限规则、生产配置或已有v11实例；所有后台服务Hidden启动并记录归属。当前原v11已消耗到离校和月报等记录，新版106项从未运行开始，必须按真实页面完成，夹具摘要标签不视为发布证据。该准备不等于发布许可执行，全部实际门禁通过前继续不推送/上传/部署。

MINI-11 顶部LOGO遗漏补齐（2026-12-03）：按负责人“顶部LOGO替换附件2”和全面UI一致性要求，定向源审确认7个实际42路由页面仍把旧心字与文字拼接为品牌标志：auth/login、staff/leave、staff/health-report、parent/leave、parent/learning、parent/binding、parent/health-notices。复用已核授权同一assets/brand-logo.png，不生成新图片、不更改业务状态、权限、接口、事件回调、表单或路由。精确MODIFY写集为这7个src/pages/<route>/index.tsx及其对应index.css，必要共用图片尺寸仅apps/mini-program-taro/src/app.css；PLANS.md、docs/exec-plans/active/project-completion.md和既有QA目录。只移除本次替换造成未使用的局部品牌样式，不动未被路由使用的components/role-home.tsx。优先与现有PNG首页/工作台尺寸一致，Image使用aspectFit和明确同芯学园可访问标签。当前v12真实327测量继续按其封存字节完成，结果只归v12；最终统一候选升v13并重新完整Mini测试/类型/构建/15门禁、4宽42页及真实手机验收，原106项要求不减少。现有测试仅必要品牌预期确需改变时先登记具体文件，不降低业务/隔离断言。未完成前不推送/上传/发布。
MINI-11 必要测试适配写集补充：MODIFY apps/mini-program-taro/test/health-incident-pages.test.mjs、apps/mini-program-taro/test/helpers/parent-binding-page-harness.mjs。现有真实组件VM缺少PNG模块和Image组件mock，新增本次固定brand-logo.png资源及Image最小stub；业务、账号、校区、同意、网络、版本、并发与角色断言不改，不跳过测试，不添加静态镜像测试。该适配只让原组件测试可加载授权品牌图片。

A1.652 MINI-12 顶部入口、输入框和自定义物资增量（2026-12-03）：依据负责人新4项明确要求，保留此前未完成真机106验收与发布门禁，最终候选重新封存，不将v13局部验证移记新版。输入单行文字与占位提示按靠左、垂直居中处理；工作台首页移LOGO右侧，账号与退出等宽；访客首页移账号登录至LOGO右侧并移除重复学园介绍按钮，保留封面“了解同芯学园”。精确MODIFY写集：apps/mini-program-taro/src/app.css；apps/mini-program-taro/src/components/supply-panel.css（仅输入一致性，物资功能归专用实现）；apps/mini-program-taro/src/pages/staff/workbench/index.tsx/index.css、src/pages/parent/home/index.tsx/index.css、src/pages/visitor/home/index.tsx/index.css（完整路径均以apps/mini-program-taro/为前缀）；CREATE apps/mini-program-taro/test/home-header-navigation.test.mjs。header专用独立worktree header-ui-v14，从b213 HEAD拷入当前v13上述6文件字节为基线，仅该写集实施，root按基线sha整合，不覆盖原改动。共享计划PLANS.md、docs/exec-plans/active/project-completion.md及既有artifacts/rc-a1652/run/mini-full-flow-107/**为记录写集。自定义物资确需扩展共享契约、申请表字段和约束，将在首个相关产品修改前补登记精确路径；旧迁移/旧记录/权限/真实供应商与生产数据不改，现有合成库及部署数据库迁移需准确SQL范围确认后执行。v13真机a317启动现代iOS身份已核，但mock后首次evaluate传输超时，0检查/0请求/0页面，清理PARTIAL（storage/restore未能读回），结束SDK与GUI；不将其表述为业务PASS。v13仅327/375/390界面测量通过，430未跑；后续新包须重新完整门禁、四宽与真机逐项验收，全部满足后才推送部署。
MINI-12 自定义物资精确写集补充（首个相关产品修改前）：MODIFY packages/contracts/src/supply-workflow.ts、apps/mini-program-taro/src/components/supply-panel.tsx、apps/mini-program-taro/src/supplies/supply-workflow.ts、apps/api/src/modules/supplies/prisma-supply-request.service.ts、packages/brand-assets/website-supply-proxy.ts、apps/user-web/src/app/web/staff/supplies/supply-panel.tsx；CREATE apps/api/prisma/migrations/202612030001_custom_supply_requests/migration.sql；必要行为测试MODIFY packages/contracts/test/supply-workflow.test.ts、apps/mini-program-taro/test/supply-workflow.test.mjs、apps/admin-web/test/supply-proxy.test.mjs、apps/api/test/supply-request-http.test.ts、apps/api/test/prisma-supply-request.integration.test.ts。独立worktree custom-supply-v14仅上述12路径，从当前source逐项sha拷入基线供root整合，不触碰其他人员工作。实施先红测试，再最小实现及相关绿测试。固定项目保持原4字段和原记录格式，自定义项目新增catalog=CUSTOM和customName，名称须trim后1–80字且无控制字符；校区/负责班/本人申请/版本与人工审批领取规则保持。新迁移只准备新增nullable custom_name、规范CHECK和包含名称的待办防重索引，旧迁移、旧记录、身份及capability不改，不新增库存表、自动库存结论或扣库存逻辑。现有发布规范表级GRANT可覆盖新列，但执行前只读核实际ACL；不因旧上批class三列权限批准推断本次DDL已获批准。确切SQL及影响hash形成后再取本次数据库迁移批准；本阶段不在现有合成或部署数据库执行SQL，数据库集成测试标NOT_RUN到该批准并经环境核对后再运行。其余单测、类型、构建与UI独立推进，全部门禁和真机要求保持。
MINI-12 验收增量记录：原固定106编号要求保持，v14另补自定义物资的正常创建/编辑/重载及网页读回、管理员退回/再提交/确认/原申请人领取、重名防重复/异名不误冲突/非法输入、跨校区/其他申请人/家长拒绝四组真机+真实隔离API流程。不能只用单元测试或网页读回冒真机操作。访客导航原“学园介绍”按钮按新明确需求移除，V3-V00以保留“了解同芯学园”实际点击验证原介绍路由，原功能不删减；四宽重点布局nav数量从4改2须同时核新header账号登录唯一、LOGO右侧位置及>=43.9px/对比度>=4.5，新工作台首页同样唯一右置，账号与退出同宽，输入/选择字段水平靠左且单行垂直居中。旧v13脚本与证据保持冻结，新QA写既有q下v14版本文件，不追改历史结果。新UI清理脚本native-ui-harness-v14.mjs已从v9只增逐同一token的POST退出后GET /me401及脱敏sessionCleanup证明；实际新清理尚未执行。v13 stop仅200/401退出结果不能冒称逐会话身份401，已登记此证据边界。

MINI-12 负责人已批准自定义物资迁移（2026-12-03）：当前明确回复『批准上述迁移，按全部门禁继续（推荐）』，准确SQL SHA-256 065766419B74B5A6E72C33A5BDF58E600A1892CF2C9821ABF71C132F59E62B63。授权记录q/v14-optimization/migration-owner-approval.json；仅此新增列/约束/防重索引的本地隔离合成验证及全部门禁通过后既有获准目标发布，不新增业务账号/应用GRANT，不改旧数据；不需再为同范围迁移、推送、部署或上传机械重复询问。实际迁移、数据库与设备结果另记，不因获批当作已执行或PASS。

MINI-12 验证补充（2026-12-03）：独立源审发现API原package test计划未列本轮新增断言所在prisma-supply-request.integration.test.js，不能用主套/HTTP/DDLprobe代称该集成通过。除主55435与原8固定测试外，新增本测试硬要求的56522独立fresh合成PG目标门禁；不改测试端口/断言/package或权限，准确执行与退出/零跳过单独留证。UI下拉选择首两次在SDK range读取格式处失败，均已STOPPED且4个精确会话/me401；证据和两版源码归档。第二轮修复采用可见字段唯一定位与215已封源枚举及双getter完整表示严格匹配，不拆CSV、不猜索引、不删检查。下一次仍同因失败则停止该分支并分类，不能将局部36按钮通过称全42通过。

### 2026-12-03 v15 Mini input layout correction after actual v14 327px audit

- Authorization: existing owner request for complete Mini UI optimization and all-flow acceptance, then conditional push/deploy. The approved custom-supply SQL SHA 065766419B74B5A6E72C33A5BDF58E600A1892CF2C9821ABF71C132F59E62B63 remains unchanged. No new migration, permission, dependency or production-data action.
- Actual v14 candidate 149a271673351dbc28ba2c212f6a6e052620707c93ae2a54f7f073c034c59519 audit reached 42 routes, 247 buttons and 115 fields. Preserve its FAIL and six original-session 401 cleanup evidence at artifacts/rc-a1652/run/mini-full-flow-107/ui-v14-evidence/attempt3-327/manifest.json. Picker SDK representation is now actually proven exact full source-label join by both getters; do not retry that former cause.
- Exact product MODIFY write set: apps/mini-program-taro/src/app.css; apps/mini-program-taro/src/pages/staff/learning/index.tsx; apps/mini-program-taro/src/pages/staff/pickup/index.css. Independent implementation worktree: header-ui-v14. Root integrates only reviewed byte hashes. Preserve all original buttons and business handlers.
- Fix actual Picker hit areas below 44px, vertical alignment, explicit left alignment, the single native pickup input with vertical padding, and date Picker direct-Text structure by standard View. No additional implementation-mirroring test for this reversible CSS/markup correction; reuse full Mini tests/typecheck and actual full-page measurements.
- CREATE only QA/build/evidence paths under artifacts/rc-a1652/run/mini-full-flow-107 for v15: source/helper manifests, input review, prepare/build/seal scripts and two fresh project packages; v15-functional modules/core and UI-only launchers/receipts. Existing v14 package/evidence files stay untouched. Keep a single active plan and require original 110 checks, four widths, actual iOS hardware, unchanged thresholds, all local release gates and exact source/package hashes before release.
### 2026-12-03 v16 bounded Picker selector correction

- Actual v15 327px audit reached all 42 routes / 247 buttons / 116 fields. Native input and added date View are corrected; native Picker outer hit areas are now >=44px, but the emitted direct-child rule does not reach most visible inner Views. Do not infer private native implementation details. Preserve the complete v15 FAIL and six original-session 401 cleanup at mini-full-flow-107/ui-v15-evidence/attempt1-327/manifest.json.
- Exact product MODIFY: apps/mini-program-taro/src/app.css only. Baseline SHA 067D6B81746C487BA278D0F9C118F25199EB50C506F8400DF4C00D94F6AC9CCC. In independent custom-supply-v14 worktree replace only `page picker > view` with `page picker view`; all declarations, buttons and other product files remain byte-identical. This is the second correction for the same Picker styling cause. If a freshly compiled targeted normal-page probe still fails, stop that repair branch and classify PRODUCT_ISSUE; do not make a third blind correction or relax the criteria.
- CREATE only fresh v16 build, source/helper/input/gate receipts, two package directories, v16-functional modules/core and UI-only wrapper/evidence paths beneath artifacts/rc-a1652/run/mini-full-flow-107. Retain v14/v15 originals. First run the measured Picker pages in the new package; only after exact inner/outer geometry and alignment PASS run full four-width/42-page and 110-flow acceptance. No new migration, permission, dependency, remote write or business-data action is introduced by this UI correction; existing SQL approval and conditional release gates persist.
### 2026-12-03 local API runtime package preparation for current release

- Authorized local preparation only; no remote write or release action until all current gates including actual iOS 110 checks pass. Exact CREATE set under artifacts/rc-a1652/run/mini-full-flow-107/v16-release-prep/: prepare-api-runtime-v16.mjs; pack-api-runtime-v16.py; verify-api-runtime-v16.mjs; api-stage/**; api-product-source-manifest.json; api-runtime-manifest.json; migration-manifest.json; api-runtime-v16.tar.gz; api-runtime-pack.json; api-runtime-verification.json.
- Reuse the existing A1.652_API_RUNTIME_V1 layout and installed Linux dependencies. Verify the 1736-file current backend source proof (backend candidate149a); link the current Mini artifact043a/EF479 without changing either historical proof. Copy compiled .dist-mini-ui-v14/src and current contracts/dist/src. The old receiver is hard-pinned to54 migrations and cannot be used unchanged: old54 names/canonical LF hashes must match its exact catalog, and the only additional55th entry is approved 202612030001_custom_supply_requests with raw SQL SHA065766419B74B5A6E72C33A5BDF58E600A1892CF2C9821ABF71C132F59E62B63. This does not authorize any other migration or change the existing schema approval.
- Only Node24 and existing Tongxin-A1648-Build Python/tar are used, without install, upgrade, database, HTTP or production access. Verify an independent extraction per entry and reject links, traversal, private files, credentials or additional paths. Package readiness alone is not the full15 or release readiness. Any later production receiver adaptation requires an exact local write-set and verified manifest recorded here before execution.
### 2026-12-03 actual native input visual evidence

- QA-only exact MODIFY: mini-full-flow-107/v16-functional/modules/phone-ui-completion.mjs, v16-functional/module-manifest.json, prepare-phone-v16.mjs. No product/build input or 110-ID change. Keep the completed four-width writer modules unchanged.
- During the existing actual-iOS PHONE-UI42 flow, after original five-layout/42-page computed measurements, open the normal staff supply page, select local CUSTOM without saving, and capture the existing SDK screenshot of that synthetic-only input page. No password, account form, actual child, external upload, extra SDK connection or native API mock.
- CREATE only phone-v16-evidence/input-native.png and input-visual-capture.json, then root visual-review evidence bound to the exact raw screenshot hash. The script may state CAPTURED_AWAITING_VISUAL_REVIEW or NOT_RUN with safe reason; it must not infer a pixel-level placeholder PASS from CSS geometry or claim screenshot failure as a product defect. Final visual acceptance requires actually viewing this image, or a clearly recorded necessary manual check if the official screenshot API is unavailable.
### 2026-12-03 v16 retained public remote-debug control
- QA-only exact MODIFY: artifacts/rc-a1652/run/mini-full-flow-107/phone-v16-controller.mjs. CREATE only controller-remote proposal, pure tests, source/stop/restart proofs under the existing v16-optimization directory; retained state/stop files remain current-run evidence with originals archived first.
- Existing controller PID 7740 was owned-stopped before any physical verify, harness, authentication or business operation. Original source F350D2F65BCAE2E21770CBB8CBB7D8009B3E086C0F0E800E62EC5C3BC23EC0BD and stop proof preserved under controller-before-public-remote. Process exited and port 50824 closed.
- The GUI reported another remote debugging task; root cause remains UNKNOWN. Use the installed SDK public app.remote() with its default false, on the same retained app and connection, at most once. No second SDK, private protocol, automatic retry, credential/QR persistence or product change. Return a pending control acknowledgement, require actual remote completion then the unchanged physical iOS/AppID/candidate/fresh-runtime guards before harness startup. Stop remains available while waiting.
- User custom-supply migration approval covers exact SQL 065766419B74B5A6E72C33A5BDF58E600A1892CF2C9821ABF71C132F59E62B63; isolated SQL/API proof is PASS. No production SQL or remote release action is authorized for execution until all current gates, including actual iOS 110 checks, pass.- Retained remote display addition remains inside the same QA controller/proposal/test write set: fixed loopback GET /remote-qr only. Capture only a structurally verified SDK terminal QR in memory, render inline SVG without external resources or scripts, no-store/no-referrer/CSP, and clear on connection/failure/expiry/stop. No QR, payload, image, credential or credential-derived hash is saved. Original auth/business/physical assertions remain unchanged. Pure existing-library round-trip must pass before actual launch. Remote wait diagnostic deadline is 300 seconds; a timeout is not evidence of cancellation and never triggers retry or a second SDK.
### 2026-12-03 v16 local receiver preparation and bounded IDE recovery
- Local preparation only, exact CREATE set under artifacts/rc-a1652/run/mini-full-flow-107/v16-release-prep/: prepare-receivers-v16.mjs, api-runtime-receiver-v16.py, custom-supply-migration-v16.py, check-receivers-v16.py, receiver-plan-v16.json and their bounded local check receipts/logs. Old receiver/generator sources are read-only. No remote, actual service, database or credential access is part of this preparation.
- Bind the approved raw custom SQL 065766419B74B5A6E72C33A5BDF58E600A1892CF2C9821ABF71C132F59E62B63, exact old54 catalog, exact new55 catalog, current published historical381 baseline and new382 payload. Preserve unit/Node/dependency and path/security checks. Current manifest/base HEAD is not a final clean release commit; final source identity, package identity and all15 plus110 PASS must be rebound and independently checked before any deployment execution. Never reuse a local synthetic migration receipt as a server receipt or infer current server state from history.
- IDE recovery is bounded and classified INFRASTRUCTURE_ISSUE: current GUI reported another debug task, then same retained public SDK remote() timed out before a QR or physical/harness/Auth action. Stop current owned controller, preserve exact failure/cleanup proof, confirm all WeChat DevTools windows belong to this QA, then normal official quit/reopen of this tool only. No private protocol, settings/cache/security change, blind second call in a controller, source/package change, or physical PASS credit.
- Official GUI fallback after bounded SDK recovery: public remote RPC twice timed out at10s, while the fresh official window completed the exact C16 package in20.97s and displayed its iOS QR, valid to05:06. Do not call remote again or mark that promise CONNECTED. Owned-stop32656 proved no harness/Auth/business operations; the native QR remained present. Restore original controller exact F350D2F65BCAE2E21770CBB8CBB7D8009B3E086C0F0E800E62EC5C3BC23EC0BD; connect once before scanning, retain that SDK after scan, and run unchanged actual iOS/AppID/five-fresh-globals/candidate176-file/harness guards. This changes the official debug entry only; no physical or business assertion is relaxed, no historical checks inherited. Preserve both RPC failures and the GUI observation separately.

- CREATE only Q/v16-optimization/release-exit-checks.json, release-api-schema.log, release-user-web-lint.log, release-admin-web-lint.log. Re-execute the three current source checks whose older logs lacked exact structured exits: Prisma schema validate (explicit unused127.0.0.1:9 URL, no DB connection), user/admin next:lint equivalent. No source, dependency, runtime or data mutation. These checks do not satisfy the two pending Web business E2E gates or110 physical checks.

### 2026-12-03 v16 independent Next E2E gates
- Exact MODIFY only apps/admin-web/test/next-admin-shell-browser.mjs: first reproduce the stale navigation expectation failure, then update the complete expectedRoutes and expectedNavigationGroups to the currently approved37 entries/5 groups, including classes, without removing or weakening checks. All other failures require cause/evidence before a bounded correction.
- Exact CREATE only Q/v16-next-e2e/{prepare.mjs,run.ps1,verify.mjs,inputs/**,runs/**,user-workspace/**,admin-workspace/**,temp/**} and owner+SYSTEM-only Q/v16-private/next-e2e/**. Q=artifacts/rc-a1652/run/mini-full-flow-107. Copies contain only enumerated tracked source plus already approved new source/artifacts, no .env, credentials, unknown untracked data, existing stores or old caches. Existing dependencies are reused, no install/upgrade.
- Run formal user-web/admin-web next:e2e sequentially in separate Windows trees, private PostgreSQL18.6 only127.0.0.1:56548, unique owned random test database and DROP cleanup. Only fixed4319 must be free; remaining API/Next/CDP ports random loopback. Never use/read/stop current56547/58178/64655 or protected56546/58177/64555. Pin/copy current2016 compiled API files (.dist-mini-ui-v14) into preflight-candidate final path and current contracts; no default old apps/api/dist. Exact helper environment/artifact guards must be honored, inherited service/public origins removed only in test children.
- Sealed Linux release packages remain read-only. Only pure build bytes may be copied into new Windows trees for a bounded startup compatibility check; never reuse Linux native dependencies. If incompatible, record INFRASTRUCTURE_ISSUE and build normally in the new tree from the same pinned source. No remote action, physical credit or replacement of business E2E by72 read-only entries. Stop/remove only owned test children/data, preserve failure and exit evidence.- Additional bounded QA-only CREATE: Q/v16-next-e2e/browser-bootstrap-probe.mjs plus its inputs/** receipt and unique temp/** browser profiles. Compare the original E2E helper Edge parameters with the existing Playwright Chromium on about:blank, each at most10 seconds, only random loopback CDP discovery GET /json/version, zero authentication/business. Do not attach to or modify any existing browser/user profile, alter E2E assertions, install dependencies, change system settings or touch protected services. Close only created PID/creation-time/profile-owned process trees and prove cleanup; classify observed bootstrap outcomes without inferring product failure.
- Browser probe network containment uses identical per-process additions for both binaries: a unique loopback deny proxy and non-loopback DNS blocking, retaining the original core helper argument sequence. These additions and diagnostic limits must be explicit in the receipt; observed CDP readiness under containment does not by itself reproduce the original helper or establish a product root cause. No system/network setting is changed; the owned deny listener must close.

- Exact additional MODIFY: tests/e2e/user-web-next-staff-daily.spec.mjs, only the desktop1365 grid width expectation264px→248px. The original formal run failed at521; approved workspace-standard.css uses .workspace-standard.admin-layout248px while admin-shell-frame supplies both classes. Preserve the actual failure and all left-navigation/right-content/mobile assertions. This is a test expectation correction only, product/runtime packages unchanged; run the full affected failed file after QA cleanup repair, not claim a pass from source comparison. CREATE only its red/diff source receipts under the existing Q/v16-next-e2e/inputs allowlist.

### 2026-12-03 E2E cleanup incident and recovery hold
- Actual local incident: the new E2E process tracker followed numeric parent PID without creation-time validation and used recursive taskkill/T. Reuse of33904 incorrectly included older protected API20992/58178 and Web relay14604/64655, which were terminated. Preserve the actual protectedPortsUnchanged=false and all failed suite/cleanup records. No new remote push/deployment/upload action occurred. All further E2E startup/cleanup is frozen until recovery and safe tracker review pass.
- Exact CREATE recovery scope: Q/v16-functional/recovery-e2e-owner-incident/** and new versioned current owner metadata. Restore only the stopped API/Web from the same verified launcher/config/code/packages, no PG restart/seed/migration/permission or business write. Verify same PG56547 owner and current account/business/permission fingerprints with read-only backend queries; preserve existing WSL sites/bridge if live and protected56546/58177/64555. Old environment proof ABF and incident evidence remain immutable. Phone environment rebinding requires new verified recovery proof, not alteration of the old receipt.
- Exact proposal-only CREATE scope: Q/v16-next-e2e/inputs/safe-tracker-proposal.mjs, its pure fixture tests and incident snapshots/receipt references under inputs/** or runs/**. No actual process termination/runner integration until root review. Require creation time at least the claimed live parent and run root, exclude preexisting/current protected identities, retain and recheck historical owned identities after reparenting, and revalidate PID+creation+exe+command/profile immediately before each individual nonrecursive handle termination. Unknown/reused identities fail closed. No taskkill/T, broad process name kill or numeric parent recursion.
### 2026-12-03 v16 bounded E2E repair after recovered local incident
- Existing raw user/admin suite FAIL, cleanup incident and all before/after fingerprints remain immutable. Current services recovered with recovery-result 08F32BA43F67DB3DD3215B6F28DF125D4D76F31A4BFF3BCA7A55962085A37F04; no release gate is waived.
- Exact QA-only MODIFY: tests/e2e/helpers/user-web-next-browser.mjs, tests/e2e/helpers/child-monthly-web-browser.mjs, tests/e2e/helpers/website-role-fixture.mjs, tests/e2e/user-web-next-staff-monthly-invite.spec.mjs, tests/e2e/user-web-next-staff-workbench.spec.mjs, scripts/start-next-admin-local.mjs. Exact CREATE tests/e2e/helpers/owned-local-lifecycle.mjs and owned-local-lifecycle.test.mjs. Cleanup may operate only retained ChildProcess objects and owned browser public close; no discovered PID termination, taskkill/T, process-name kill, PID recursion or new dependency. Runner only observes residuals and fails closed. Closed process, closed own port and released exact new profile are required; startup errors and cleanup failures both survive.
- Additional exact QA fixture MODIFY: tests/e2e/user-web-next-parent-binding-invite.spec.mjs, tests/e2e/user-web-next-staff-workbench.spec.mjs, tests/e2e/user-web-next-staff-pickup.spec.mjs, tests/e2e/user-web-next-visitor-public.spec.mjs, apps/admin-web/test/next-admin-shell-browser.mjs. Bring obsolete synthetic DTOs and layout expectations to the current approved product contract. Preserve role/campus denial, exact statuses and all business assertions; no adding privileges, suppressing unexpected requests or changing product parsers. Shared-file edits occur sequentially with explicit owner handoff.
- Exact new QA artifacts may be created only under Q/v16-next-e2e/** and existing Q/v16-private/next-e2e/**. Preserve incident run-command.mjs. New run-command-observe-only.mjs cannot stop enumerated processes. A zero-auth lifecycle smoke must verify pure failure branches then only newly owned local Node/browser/Next public page resources; protected current/old owners, ports and database fingerprints must remain identical. Any residual or unexplained cleanup failure stops smoke before business E2E. Independent review plus actual smoke PASS is required before renewed E2E GO. Rerun affected helper callers; reuse unrelated successful builds/typechecks when source is unchanged.
- Current C16 Mini product/package hashes remain unchanged. Fresh physical binding must cite recovered environment rather than change original ABF proof. Expired QR and stopped controller are not physical acceptance. Custom-supply SQL 065766419B74B5A6E72C33A5BDF58E600A1892CF2C9821ABF71C132F59E62B63 approval remains valid for the specified migration only. All release flags remain NO until complete gates pass.
- Admin QA refinement preserves full37 route definitions but verifies36 navigation entries for the ordinary institution fixture; platform-only read is a separate exact403/no-data/no-forms browser case, without granting platform access. Current administrator suite now has14 cases. Approved no-footer and folded menu expectations replace obsolete footer/triangle assumptions; bundled font HTTP license validation remains. Class-list uses current valid empty read projection. This is QA-only; product/C16 packages unchanged, all raw first failures preserved.
- Recovered phone environment rebinding precise QA scope: CREATE Q/v16-functional/recovery-e2e-owner-incident/rebind-phone-environment.mjs and rebind/{originals/**,source-and-packages.json,owners-before.json,owners-after.json,health-readback.json,database-before.json,database-after.json,rebind-result.json}; CREATE Q/v16-functional/environment-ready-recovered-e2e-incident.json. MODIFY Q/v16-functional/module-manifest.json only environmentReadiness path; MODIFY Q/prepare-phone-v16.mjs only ENVIRONMENT_READY_PATH, ENVIRONMENT_READY_SHA, MODULE_MANIFEST_SHA. First archive old metadata, preserve original ABF environment immutable. Read-only verify same1736 API source, exact same two packages,655 web build inputs with only explicitly declared admin QA source143B→507BC57DD2F8B79385D18BC58B3C8AEA83D92A6F6A5948BE1DD7D60F783AAA10; current45448/53932/49700 original creation/command identities, both old/current health,273 audit/session0 and all DB fingerprints unchanged. No Auth, seed, migrations, restart, SDK or business writes. All38 module source hashes/110 requirement IDs unchanged. New ENV PASS and independent review are required before SDK restart; this is only environment metadata rebinding and gives no physical credit.
- Final admin QA source pin supersedes the temporary507B observation: D682B5E774CA915A960CE73C7BB67175FEAFA696932771D027A5F4B58203B9C0. Independent review requested both collapse and expansion: each group is clicked twice with exact aria-expanded/visibility inverse and restored state, then operations restored. Still the sole655-input QA-only exception; runtime products unchanged.
- Recovered phone environment actual zero-auth rebind PASS: ENV3662349438EBE78DFA95FD3D70D15DEE9400C68F15C02D4260C1F61F7BE7AA9B; module manifestCAD60F45A4DB3AA651906B79711E061F4A2D47024E71EBDB5521EF060D70D423 onlyreadinesspath; prepareC17DAB5858B5791BF6BF6FF4A765304EE74ED08A0B01E03F6A59909685935F42 onlythreepins. Same1736API/655soleQAexception, packages, all public-table fingerprints and273campus audit rows/session0; exactrecoveredowners andoldprotectedhealth unchanged. PureFS352files/42routes/38modules/110IDs/215inputs PASS. OriginalABF untouched. NoSDK/phone/business/releasecredit.
- Exact QA-copy sync after lifecycle independent source review: CREATE Q/v16-next-e2e/repair-sync/**. Copy only14 declared source files into each already enumerated user-workspace/admin-workspace (28 targets): tests/e2e/helpers/{owned-local-lifecycle.mjs,owned-local-lifecycle.test.mjs,user-web-next-browser.mjs,child-monthly-web-browser.mjs,website-role-fixture.mjs,owned-rsc-observer.test.mjs}; tests/e2e/{user-web-next-staff-monthly-invite.spec.mjs,user-web-next-staff-workbench.spec.mjs,user-web-next-parent-binding-invite.spec.mjs,user-web-next-staff-pickup.spec.mjs,user-web-next-visitor-public.spec.mjs,user-web-next-staff-daily.spec.mjs}; scripts/start-next-admin-local.mjs; apps/admin-web/test/next-admin-shell-browser.mjs. Preserve beforebytes/SHA wx, only two new lifecycle helpers and omitted tracked RSC helper may be newly created. Original prepared.json remains immutable; explicit prepared-delta.json carries exact lineage and static dependency closure. No API compiled/product files, packages, .env, private credentials, service or browser action. This grants no business-E2E GO.
- Bounded zero-auth smoke follows the actual formal-suite callers: original Node IPC, user production/CDP, role-sites admin dev IPC, child-monthly helper production/public close withAdmin=false (parent-fees formal path). It does not claim nested-admin IPC dynamic coverage. Read-only preflight found preexisting standalone child-monthly-web-invite withAdmin=true checks the user dist name in nested admin; that standalone is outside the16 formal user next:e2e files and remains NOT_RUN, no build guard is weakened or additional runtime source changed to resolve that separate dist mismatch. Smoke cannot copy worker files; it consumes RoleUI exact28-copy delta read-only. All process observation is non-mutating; full creation identity, every control listener and new unknown residual must fail closed. Business E2E remains separate GO.
- Prepare-only next boundary: CREATE Q/v16-next-e2e/run-business-repaired.ps1, run-business-repaired.mjs, business-repaired-plan.json and their new versioned business output namespace. Existing Q3 smoke/observer/PS, old run.ps1 and incident runner remain unchanged by this worker. Default Plan; no PG/browser/API/Auth/SDK actual run before zero-auth smoke PASS plus a separate exact root approval. Reuse only original approved PG18.6/56548 owned-directory public control, owner+SYSTEM credentials and exact2016 compiled/current28QA-copy guards. Full formal package next:e2e scripts unchanged; old failures immutable; no discovered PID stop or recursive process kill. Only source/pure preparation permitted at this point.
- Actual one-original-Node diagnostic classified INFRASTRUCTURE_ISSUE, not product PASS: runs/node-ipc-diagnostic-14085e40-cc76-4fc4-948d-e7a14c816669/result.json records exit0 by105ms, disconnect/channelgone by92ms, both original pipes closed/destroyed by104ms, child server close/socket0/exit trace consistent; aggregate ChildProcess.close absent through7.1s, explicit post-exit drain did not produce it. No signal requested, no Browser/Next/PG/Auth/business actions; six protected owners/health unchanged. Both actual lifecycle FAIL and diagnostic FAIL remain immutable. Exact upstream Node24.21 public contract checked at https://github.com/nodejs/node/blob/v24.21.0/doc/api/child_process.md (close process-ended+stdio-closed, exit alone insufficient, disconnect closesIPC). Cause of missing aggregate event is not established as an upstream defect.
- Proposal-only bounded common repair may use an IPC-only public composite of captured real exit + disconnect + all original stdio close evidence and public closed state, with explicit closureProof and closeEventObserved=false; never synthesize close events, mutate runtime private counters, accept exit-only or signal unknown/PID-discovered processes. Common/test are already in exact QA write set; no implementation until concrete independent review and root GO. If adopted, source synchronization must create a new chained delta for only common/test in both owned trees, preserving original8fc and all prior failures. All release gates remain unpassed where previously FAIL/NOT_RUN.
- Independent proposal review accepts implementation of the bounded IPC public composite. Exact MODIFY remains tests/e2e/helpers/owned-local-lifecycle.mjs and owned-local-lifecycle.test.mjs, plus Q/lifecycle-smoke.mjs originalNode details/assertion only. Preserve owned.closed as actual aggregate-event observation; new resourceClosed/closureProof are separate. Capture privately the real exit/disconnect/two original stream END+CLOSE events and strict ended/closed/destroyed states; initial exact public layout/no parent stdin pipe/IPC object required; current channel NULL or UNDEFINED recorded explicitly (raw prior trace only recorded channelPresent=false). Any error/missing condition remains FAIL; no private-runtime mutation/fake close/PID stop. Old19 assertions retained; additional real-event replay and negative branches required before root dynamic GO. Six other runtime callers unchanged; original8fc sync and all actual FAIL evidence immutable. Only after source/pure/independent checks pass may a new chained delta update the two files in both owned trees. This is QA-only and no release gate is automatically passed.
- Exact V2 sync schema agreed before code: CREATE Q/v16-next-e2e/repair-sync-v2/** and Q/v16-next-e2e/inputs/root-lifecycle-review-v2.json. Main receipt repair-sync-v2/prepared-delta-v2.json uses schema V16_E2E_CHAINED_QA_SOURCE_DELTA_V2/status PASS_CHAINED_QA_SOURCE_SYNC_NOT_E2E/candidate=C16. Preserve originalPrepared AB7A, baseDelta8fc, originalSourceApprovalD90 immutable; sourceApproval newfiles8 proof, sources14 exactly V1 overlay only common/test, sourcePatches2, copies exactly4 actualMODIFY(twofiles×twoownedtrees/noCREATE), workspaces2814→2814/2016compiled/37links unchanged. Inherit original compiledProof/protectedRuntimeBundles. Prepare/pure only until new common code PASS+independent review and root proof exists; then authorized four-target copy only. Qsmoke/business consumers must use these exact fields and actual completed hash; no invented28-copy action or guessed candidate field. No data/service/Auth/SDK/PG action.

- Root V2 smoke-only activation: exact new common24B/test2419, sourceReview9b1d, chainedSyncb889, smoke6BEE, observer0F6B inverse-only two metadata pins; external fixed-parent classification independently27-case reviewed, never grants process-stop authority. Actual four-stage zero-auth smoke now allowed, no PG/Auth/business/SDK/remote actions. Prior FAILs and old approval archived under activation-v2-before-1796252926487. Business E2E requires separate actual smoke PASS and exact root GO.

- Actual V2 lifecycle runs 3b9f and478d preserved FAIL after Windows services appeared in the full-machine process oracle. Latest original Node IPC and user browser/CDP stages PASS; role-sites cleanup completed without error but SCM-launched NgcSvc/NgcCtnrSvc/NgcIso activity remained unproven to the oracle; fourth stage NOT_RUN. Anonymous health and six protected creation/listener identities unchanged, no PG/Auth/business/observed PID stops. Classify INFRASTRUCTURE_ISSUE, stop same-route retries after two observations; exact two observer activation pins reset to null (inverse0F6B), active bytes archived under lifecycle-v2-infrastructure-hold. No source-name/PID exemption, unknown remains UNKNOWN. Source/pure PASS is not dynamic/business PASS; business separate GO remains absent, phone0/110 and release flags NO.

- Owner now available for C16 physical acceptance and renewed push/deploy intent persists after gates. Retain one official SDK connection; archive exact prior stopped v16 session/stop metadata before fresh controller run, never credit prior checks. QA namespace correction precise MODIFY Q/v16-next-e2e/{run-command-observe-only.mjs,lifecycle-smoke.mjs,run-business-repaired.mjs}; CREATE namespace-ownership.pure.test.mjs and versioned proof metadata. Existing common/helper sources and V2 copies stay unchanged. Validate retained original Child/public browser closure, run-private ports/profiles and six protected identities; only positively attributed run resources determine namespace cleanup. Preserve full global before/after observations but do not equate unrelated global new processes with test ownership; scope-owned unknown/residual remains FAIL. No name/PID exemption or discovered process stops; independent review and real bounded smoke before business GO.

- Fresh C16 phone controller571ac79f/42256 retains exactly one SDK; actual iPhone/AppID/five empty globals+176 files verified, startup HTTP200. Arrival PHONE-K01 actual PASS; camera prepare complete, waiting user scan of memory-only synthetic token. Exact CREATE Q/run-current-phone-module-v16.mjs and remaining-order metadata invoke only frozen manifest module names via retained controller, fail closed on non200/nonDONE/any nonPASS check, save each response wx; no newSDK/product change/remote release.

- Namespace consumer closure correction exact additional MODIFY Q/v16-next-e2e/run-business-repaired.ps1: replace only obsolete PASS_OBSERVED_NAMESPACE_CLOSED namespace success comparison with PASS_DECLARED_RESOURCES_AND_OBSERVED_NAMESPACE_CLOSED. Preserve original process/PG/timeout/error control. New source proof+minimal fake consumer positive/negative checks and independent review required; root alone rebinds runnerSource/plan afterward, no dynamic execution yet.

- Fresh full user next:e2e da2a0bd606fdf1920a517aae7f9c059b actual65 checks:62PASS/3FAIL/0skip, original log407820557a837d75337c7b9292e6c74e467855618d8ff3c2e75a3d633ad8ba6a preserved. Private PG56548 stopped/port closed, six protected identities unchanged; admin NOT_RUN. Exact QA MODIFY tests/e2e/user-web-next-admin-staff-tasks.spec.mjs (approved staff horizontal top nav vs admin left nav role-specific geometry) and tests/e2e/user-web-next-visitor-public.spec.mjs (desktop carousel980/1605 aligned to sealed CSS1605/980; mobile3/4 plus real per-image size stability unchanged/strengthened). Never weaken geometry/overflow/permission/business assertions. Exact product MODIFY apps/user-web/src/app/web/parent/binding/parent-binding-panel.module.css only .itemCard overflow-wrap:anywhere after existing C14 synthetic-parent320 actual red identifies the box; no overflow hiding/viewport threshold change. Exact CREATE Q/v16-next-e2e/layout-round3/** for metadata/red-green evidence and subsequent exact source sync. Current C14 packages are frozen; any product CSS fix requires a new user-site build/package proof and local site readback before full regression/physical fresh run. Existing API/Mini sealed bytes unchanged.

- Parent320 actual read-only red locked body337 vs inner320; local one-property wrapping trial passes1365/390/320, restoring original reproduces red. Product binding.module.css sole property now5AB3214478F25D6B78BA354453F0E6C682DEB4CE4101BBA4E48CCC839B079ACB, old6BDC202F374765506828CDF70A731AAB2471666D00C671B729333B2A6A7F9229. Exact CREATE Q/v17-layout-website/** and Linux /var/tmp/tongxin-a1652-v17-layout-website (new path only). Reuse verified Linux Node24.21.0 and existing matching dependency tree via new reflink copies, no installs or package/lock changes; snapshot same655 source paths relative to frozen v14 manifest15D5E77EDEA31ACA28DFCE1537F0E00B5914A48ECED0AABE9F053DC1045657A8, only declared adminQA D682 and parentCSS5AB changes. Compile current contracts first, build/package both Next sites, verify all files/links/archive/poster hashes and original snapshots unchanged. C14 source/build/package/proof/services immutable; do not stop any service or activate new server in this builder task. API/Mini source/compiled215/2016 unchanged; new package/input/readiness proofs required before renewed E2E/phone. Local build does not grant release readiness.

- Owner request to not retain old synthetic test records authorizes exact bounded local test reset after stopped run571ac79f. Root approves only localhost56547 existing data directory/PG49700,5 newly created rows: credential9e9ac60c-966b-4c9f-ac4e-8157b1b1f8ff(1), authorizationa15d95b8-984e-4fc0-a634-7264ce101bf5(1), attendance299a923f-aa53-4b45-96d7-a4036a785518(1)+its revisions1/2(2). Source429f2fda...afd387 independently reviewed, GUI+SDK+servers stopped with fixed3 proofs and ports50823/50824 free. Require exact tenant/campus/student/actor/date/version/native JSON digest/microseconds locks,4 dependent counts0, all96 unrelated public row fingerprints unchanged in Serializable transaction, DELETE RETURNING1/1/2/1; any mismatch rolls back. Complete private backup/restore remains in existing Owner+SYSTEM-only Q/v12-functional/private/db/phone-v16-refresh-repair/571ac79f...; no schema/permission/account/other data changes, no production/Auth/SDK. CREATE exact root-go JSON and inverse-only EXECUTION_GO_SHA pin activation, archive unbound source first. All prior raw PASS/FAIL evidence remains immutable and no credit inherited to fresh C16 run.

- Exact stopped-run cleanup actually PASS:5 newly created rows removed via reviewed Serializable guarded transaction,96 unrelated public row fingerprints/accounts/permissions unchanged, no Auth/SDK/schema/permission change. Actual activated source2d1e...9bae retained wx as reset-actual-execution-source.mjs; execution pin reset null/inverse429f...d387 to prevent accidental replay. Original physical1PASS/1FAIL remains uncredited. To preserve all original fixed-path proof refs without overwrite/move, exact CREATE Q/phone-v16b-controller.mjs, Q/native-harness-phone-v16b.mjs and Q/phone-v16-refresh-repair/variant/**. Derive from frozen controllerF350D2F65BCAE2E21770CBB8CBB7D8009B3E086C0F0E800E62EC5C3BC23EC0BD / harness2A6D5C980D3755831C549F9A8B6945A9FA136ADE0F579F25543C7635CFE1D1F3 by changing only explicit output artifact literal basenames and controller import to the new harness. v16 protocol/runtime identity/AppID/candidate/ports/one SDK/five mocks/guards/flows remain exact; prepare-phone-v16 import unchanged. Fresh output progress starts0; old source/artifacts immutable. Not started until source inverse/syntax/independent review and new website readiness+camera wait pins active.

### 2026-12-03 V3 website regression and web-only isolated preview refresh

- Continue existing owner full Mini acceptance and conditional push/deploy authorization. All frozen C14, V1/V2, raw failed suite and old phone evidence remain unchanged; no remote write before all gates PASS.
- Exact QA CREATE set Q/v16-next-e2e/repair-sync-v3/** and Q/v17-functional/**; MODIFY only Q/v16-next-e2e/run-business-repaired.mjs and run-business-repaired.ps1 if required for explicit V3 chain/receipts. Source snapshots are the already declared two QA layout corrections and sole parent binding CSS property. V3 anchors AB7A original, 8FC V1, B889 V2; enumerate actual effective source paths (expected 16:15 QA+1 product), preserve original compiled2016/dependency37/full package scripts, and verify each before/after copy. Runtime replacement must bind new exact dual Linux archives and original C14 receipts, never call CSS a QA-only override. Prepared metadata remains HOLD until independent review and root activation.
- Preview refresh owns only the current Windows web64655 process with complete recorded executable/command/creation/parent identity and native process handle, plus its existing retained WSL pipe/children. Prepare and verify new archives/extraction before stopping that exact owner; no discovered PID adoption, /T, API/PG stop, schema/permission/fixture mutation, credential output or SDK action. Preserve original56546/58177/64555 and recovered56547/58178 identities. New launcher/status/owners/readiness and rollback receipts use fresh Q/v17-functional paths. Existing TLS verification and contained relative-link checks remain. Default HOLD without root-reviewed precise execution GO. On new preview failure, close only retained newly spawned children and restore the exact original C14 packages with fresh receipts. Actual upgrade success does not mean E2E or phone PASS.- Phone QA binding exact CREATE Q/phone-v16-refresh-repair/activate-v17-environment.mjs and later run-current-phone-module-v16b.mjs. Existing three QA targets remain previously declared phone-camera-finish/module-manifest/prepare-phone-v16 only: preserve old originals, keep all110 IDs/38 modules/C16 files, apply reviewed20s-to120s native input wait and exact new local V17 ENV/manifest pins. Business5-minute TTL and assertions stay unchanged. Default plan performs no actions; activation waits actual package/readiness hashes, old GUI/SDK closure proofs, independent source review. New v16b controller remains unstarted until fresh current validation; no old checks credited.- V17 web-only preparation exact CREATE list: Q/v17-functional/web-only-contract.json, prepare-web-preview.mjs, web-preview-launcher.mjs, switch-web-preview.ps1, check-web-preview.mjs; outputs only proofs/**, runs/**, web-extract/{v17,rollback-c14}/**, logs/**, owners-after.json, environment-ready.json. Root alone may bind precise execution GO after source review. A held native SafeProcessHandle is additionally validated against recorded53932 creation/executable before the sole original-owner stop; no implication that historical helper already used that stronger check. New launcher current/rollback creates fresh records and closes only retained child objects; strict failure on unidentified residual ports.
### 2026-12-03 MINI-13 unified home-return actions and bottom visitor navigation

- Current explicit owner request supplements the ongoing full Mini acceptance and conditional push/deploy. Use existing approved UI standard and skills; no new design approval is required. C16 remains frozen historical evidence, not the final Mini package after this change. Final Mini navigation candidate will use fresh v18 source/build/package/UI/phone artifacts. Existing API and independently corrected V17 website work continue; do not rerun or alter unchanged business rules solely for this navigation change.
- Actual route-import inventory:42 registered routes,16 used home-button implementations covering19 routes; unused components/role-home.tsx has no route reference and is excluded. Inventory Q/v18-navigation/navigation-inventory-before.json SHA222F4B7A96131FCFFD72B61CB01DA844C2052FFB56F5BE1A8C4FD7B00EE0A43F. Rename all existing buttons whose destination is visitor/home to 返回首页, place in normal-flow top-right header, same row as existing LOGO where present. Keep their original handler, identity/logout/session rules and conditions. Buttons that return to a parent page/workbench/previous page retain those different destinations and meaning; do not add a redundant return-to-self button on visitor/home. Original top account-login remains unchanged.
- Exact product MODIFY set (all prefixed apps/mini-program-taro/src/): app.css; community/panel.tsx; directory/panel.tsx; components/supply-panel.tsx; pages/auth/login/index.tsx; pages/parent/home/index.tsx; pages/staff/workbench/index.tsx; pages/admin/statistics/index.tsx; pages/admin/staff-credentials/index.tsx; pages/admin/audit/index.tsx; pages/visitor/meals/index.tsx; pages/visitor/institution/index.tsx; pages/visitor/teachers/index.tsx; pages/visitor/contact/index.tsx; pages/visitor/home-school/index.tsx; pages/visitor/day-flow/index.tsx; pages/visitor/activities/index.tsx; pages/visitor/home/index.tsx; pages/visitor/home/index.css. Visitor/home ends after all content with 了解同芯学园, 服务理念 and 联系我们 (original destinations retained), first existing primary action then two-column secondary pair. Remove only 了解教师团队 button, preserve teacher cards/content and the valid teachers route.
- Exact existing test MODIFY (apps/mini-program-taro/test/): home-header-navigation.test.mjs; visitor-day-flow.test.mjs; visitor-meals.test.mjs; visitor-public-info.test.mjs. Update only requirement-dependent label/position checks, preserve real event navigation and other business/permission assertions; add only meaningful minimal structure coverage. Independent header-ui-v14 worktree seeds only these23 baseline paths after exact hash verification and preserves old worktree bytes in the new QA directory. Worker does not edit source root; root integrates reviewed exact hashes. No API/contracts/schema/dependency/permission or external action.
- Exact QA CREATE Q/v18-navigation/** plus fresh prepare-v18-build.mjs, build-v18.mjs, seal-v18.mjs, source-inputs-v18.json, v18-helper-inputs.json, v18-input-review.json, mini-build-v18.json, mini-isolated-build-v18.log, mini-final-v18-project/**, native-final-v18-project/**, artifact-v18.json/artifact-v18-delta.json and later fresh v18-functional/**/v18-phone and UI launch/evidence names. Derive from verified existing recipes, retain all110 required flows and42 routes; only adapt new-version layout checks to the explicit navigation changes, keep four widths/minimum44px/contrast4.5 and business isolation assertions. Source/helper/build/actual native geometry and physical full flow require new current-candidate receipts; historical results are never relabeled. Release remains gated on full matrix and actual final-package acceptance.- V3 runtime cache scope is explicitly bounded after two different preparation-only infrastructure failures (archive source .next prefix and generated output drift), no third blind retry. Root verified N/repair-sync-v3/runtime-before-drift.json9f85e9205904ef5359d6e6f6d6ea53a7a5b2d3ad3f621fded74e1658ff76ad08: exact8 workspace×prefix×app resolved source/before paths within N, sealed2412 files missing0/changed0,131 additional regular generated files only. Installed Next16.4.5 file-system-cache/route-cache-key/config source bytes match archived source proof62ddfa06e047419e6606b1ba2c73f3fb01b7ec43e8b5825877403447dbdb4142. Preserve entire before trees (including131) to exact fresh before-runtime targets; no deletion. New runtime keeps sealed payload byte validation unchanged and separately inventories all regular generated server/route-cache paths at all8 targets, plus dev only at the2 non-nested admin targets. Unknown prefixes/symlinks/payload mutation fail; caches are runtime output and never relabeled sealed input. Cache-aware pure/source review precedes actual8 exact directory moves/new payload copies and6 source-file copies; default no E2E/SDK/DB/process action until separate precise activation.- V18 simulator QA exact CREATE Q/{ui-independent-preflight-v18.mjs,start-native-ui-independent-v18.mjs,native-ui-harness-v18.mjs,run-ui-independent-v18-width.mjs,ui-picker-probe-v18.mjs,ui-responsive-independent-v18.ps1} and Q/v18-navigation/derive-ui-wrappers.mjs/ui-wrapper-derivation.json. Each derived only version labels/paths and sealed C18 candidate/artifact/source metadata from six actual completed C16 wrappers, verified inverse bytes; original layout fixture56546/API58177 and controls/thresholds/one-SDK/fresh globals/stop/session401 rules unchanged. New UI5 helpers prepared separately and independently reviewed before first actual C18 UI run. No inherited UI/physical PASS; never overlap IDE/SDK changes with the exclusive full webpage E2E observation window.- V17 preview cache boundary final preparation: based on the actual Next cache source/readback evidence, never run from either sealed V17 Linux package trees or frozen C14 package trees. Exact QA CREATE /var/tmp/tongxin-a1652-v17-local-preview/{v17,rollback-c14}/{user-web,admin-web}, only when absent, cp -a --reflink=auto the corresponding four verified package trees with all bytes/modes/23 relative links rechecked before old service stop. Contract four runtime roots change; archive/raw manifests/native proof7219 and all protected-resource/stop guards unchanged. Preserve v2 and emit fresh read-only preflight-v3 plus precise new source/contract/execution hashes. No schema/Auth/business/SDK/remote write, and no delete/overwrite of any existing directory. Runtime caches may grow solely within these owned preview copies; sealed original package trees/archives remain unchanged.

A1.652 C18导航与V17网页回归（2026-12-03）当前补充：C18候选5ebd46da2073ead327137680111c57fc212066bafea4b7d3d2e8f69e7f7c6d4c已通过300/300 Mini测试、类型/构建及327/375/390/430四宽各42就绪页面/19返回入口/246按钮/116字段测量；真实手机0/110 NOT_RUN，不能发布。V17双站包只读就绪通过，6源码/8保留前件的测试运行树同步完成。同版完整网页run012c8988605646b191326b1859ebf1c1：用户65/65 PASS，管理14中12 PASS/2 FAIL，零skip；原根实际关闭、95个已观察因果身份均消失，保护服务未变、隔离PG56548已停；管理namespace保留HOLD，不把空residuals当闭合PASS。确定QA路由缺口为apps/admin-web/test/next-admin-shell-browser.mjs的较晚catch-all绕过早先/directory/classes空清单mock；另一platform-operations networkidle超时原因仍待安全请求见证，不能直接称产品缺陷。
精确后续QA写集：先CREATE artifacts/rc-a1652/run/mini-full-flow-107/admin-e2e-readiness-repair/**（提案副本、最小纯验证、公开脱敏请求见证、不可覆盖的源/运行回执、V4消费者与全量admin-only监督入口）；root审查后仅MODIFY apps/admin-web/test/next-admin-shell-browser.mjs及v16-next-e2e/{user-workspace,admin-workspace}/apps/admin-web/test/next-admin-shell-browser.mjs，各保存D682原件。仅补精确classes路径fallback及平台首次导航的无凭据状态/阶段见证，暂不改等待时长、断言、权限或产品源码。V4在V3真实22e29源delta/47c6运行树之上严核这一QA overlay，旧16源码中仅此1条允许精确before→after，其余2814/2016/37依赖、包/旧证据不改；8份生命周期源码不含该admin QA且仍逐hash未变，旧4段零AUTH smoke只计原生命周期。新入口复用并字节核对原suite/原句柄关闭/观察评估函数，仅改精确源前置和admin-only编排；已有用户65同版PASS按未改变其执行源/产品/运行产物复用。管理员完整原命令仍需新fresh PG56548重跑，全部断言/零skip/保护身份/namespace闭合门禁保持，不以诊断部分执行替代。无GUI/SDK/新schema/权限/真实数据/生产服务/远端写入，全部门禁及C18真机完成后才推送部署。


A1.652 管理网页QA第二次有限对齐（2026-12-03）：admin-only run650bb261e473477996908042385d91c4真实14项12PASS/2FAIL，原结果与HOLD保留、根关闭/保护不变/PG已停。403见证证实文档与静态资源结束、平台403 headers在约2秒已到但30秒未requestfinished，尚不认定产品传输缺陷。本轮仅对同一apps/admin-web/test/next-admin-shell-browser.mjs及两已声明workspace副本进行有据QA对齐：平台导航先DOMContentLoaded，再原403/JSON无data/拒绝UI断言，最后明确networkidle30秒，原case90秒上限及网络结束条件全部保留；不缩等待/吞错误。广泛管理case的staff-operations实际page已导入持久化CampusStaffOperationsPanel，原data-staff-operations及离页重置原型断言必须改为当前3类记录的真实接口/手动确认/版本历史/刷新保持检查；先审查全部href分支，按发现的确定过时模块逐条记录并最小更新，不能删有效断言。已确认另有consent-review标题期限→留存及privacy当前CampusPrivacyPanel契约需核，不抢改未知分支。新增提案/纯验证/不可变原件/源approval与copy journal/派生V4-r2 metadata只写Q/admin-e2e-readiness-repair/**；产品/API/SQL/权限/依赖/封存Linux与Mini产物不变，所有root与workspace source变更仍仅该1条QA路径，复核前不应用。完整admin14项零skip及namespace门禁必须新fresh PG56548复验；已有user65执行源和产品未变才复用。


管理QA r2准确分支登记（2026-12-03，只改同一QA文件）：全路由只读对照已收口，确定需对齐的范围仅expectedRoutes中consent-review标题“期限→留存”；广泛case的staff-operations旧本地块2277–2376；consent-review旧选择器/连接刷新块2596–2599；privacy-requests旧选择器块2600–2603及dev后段2994–3027；为这3个当前持久化组件增加精确同源GET /api/admin/staff-operations、/api/admin/governance/consents、/api/admin/governance/privacy-requests和它们当前受控创建/状态/复核/受理/反馈方法的虚构内存响应，并保证后注册catch-all对这些精确路径fallback、未知请求仍continue/外部仍abort。staffops保留3类创建与人工状态处理，并改核版本/历史/刷新持久；privacy保留受理、反馈、不删除、无权/校区资料清空隔离，当前UI公开申请编号属合法展示，不再禁其UUID，但必须检查bindingId等未展示字段不泄漏，模拟回执与业务快照dataChanged=false且无DELETE。consent按当前19字段DTO/人工留存复核及reviewVersion与授权version分离规则检查。其它legacy分支在当前development/TASK20_NEXT_ADMIN_SERVICE_PORT条件仍合法，不改不删。平台仍保全部原403/JSON/拒绝UI断言，networkidle30s移至这些精确就绪检查之后，case90s不变。PNG先Q下r2提案+完整逆差异/有效覆盖映射+实际parser纯验证，root与独审通过才将同一3个目标精确同步；无产品/API/数据库/权限/依赖/产物修改。

管理QA r2整合前的精确回退/复制规则：三个目标当前均应为40f965642bff2f3ded633137d4d38ff97dbb7b677a9b2aad5533a6d0a4670ed9；最终提案与独立审查通过后，先将三个当前原件逐字节wx保留到Q/admin-e2e-readiness-repair/r2-before-current/{root,user,admin}/，再用已保留且逐hash核对的D682原件逐目标恢复并立即读回，随后仅将同一最终r2提案复制到这三个QA目标并再次核hash，完整记录两个实际步骤。此临时恢复属于root所有的同一QA文件，不得覆盖未知字节或他人编辑；任一目标不等于40f立即停止。原D682 before snapshot、40f提案、650bb失败日志和所有旧源/运行回执均保持原件不改。根source-approval-r2/copy-proof-r2如实引用真实D682 before和新after，另附40f→D682→r2 journal；不通过改consumer校验或虚构before缩短链。R2 runner仅metadata/hard-HOLD派生，最终源、真实pure计数、审查、copy/overlay和新runId全部精确绑定后才独立ROOT_GO启动全14项管理员E2E。未通过与C18全真机尚未完成时所有发布标记维持false。

C18真机验收入口静态闭包修复（尚未启动手机）：已核38个已封存QA模块的28条相对导入，唯一缺失为v18-functional/modules/phone-final-audit.mjs引用不存在的modern-ui-device.mjs；其余27目标存在且在清单。精确QA MODIFY仅该文件两表达式（import readUiRuntime from现有ui-runtime-v18.mjs，调用readUiRuntime(c,"ios")）、v18-functional/module-manifest.json对应源行/声明差异、prepare-phone-v18.mjs的MODULE_MANIFEST_SHA与ENVIRONMENT_READY_SHA两个pin、v18-functional/environment-ready.json中moduleManifest引用；CREATE Q/v18-navigation/phone-audit-import-repair/**封存原件、两表达式逆向、静态闭包/42路由/110ID/产物输入与新环境binding证明。旧qa-manifest-seal.json、environment-binding-verification.json及所有旧源/结果只保留，不覆盖；修改前wx备份全部四目标并逐hash核对。复用现有严格实际getDeviceInfo/getWindowInfo/getAppBaseInfo/AppID+iOS检查helper，不增加fallback/伪造device/跳过检查；controller/harness/110项/215输入/352项目产物不变，不重新编译复制，不启SDK/GUI/Auth/DB/进程/远端。独审核新SHA/环境链后才能真机运行。

R2源审补充（未运行前）：独审发现新privacy DENIED受控GET403会产生预期Chromium资源console，而旧console分类只认可model403，可能误判尾部browserErrors。保持62ab提案及112ff源证明原件冻结，精确CREATE R/proposed-next-admin-shell-browser-r2-final.mjs、source-verification-r2-final.json及其差异证明；在同QA新增第8个必要小块，仅将同origin、GET精确/api/admin/governance/privacy-requests、当前明确DENIED测试阶段中的403 console与真实response逐一对应计数。必须保留403状态/JSON无data/旧UI资料清空断言、原failedRequests与所有未知HTTP/console失败规则，不泛忽略403，不放宽UI/权限/超时。root后续helper metadata仅把proposal/sourceVerification两个文件名改为该final名并绑定真实新SHA，旧9061 helper先wx保存。范围仍是同一个实际QA文件与两workspace目标，未引入产品/后端/数据/权限变更；独审后才复制并执行完整14项。

R2实际运行0c6daca732e944efa7a26ec374bdd348已结束FAIL，归类INFRASTRUCTURE_ISSUE：完整原命令仅注册7顶层(1PASS/6FAIL)，因6次Chromium launch均在profile/Crashpad报Windows 0xCE文件名太长，未进对应页面/7邀请子测试，不能写成产品失败或14项完成。根已关闭/保护服务未变/隔离PG清理PASS；namespace原HOLD保留。一次最小基础设施回修精确CREATE R/run-admin-only-r2-short.mjs/.ps1、admin-only-plan-r2-short.json、source-derivation-r2-short.json，原148/ef0/1045源码和全失败证据不改。只改独占公开output到R/runs-r2-short与私有namespace到Q/v16-private/ae2（后仍随机32runId、Owner+SYSTEM ACL），对应3个文件名和plan pin/digest；所有suite/lifecycle/observer/14项零skip/原句柄清理函数字节原样，source overlay c7e8与已独审QA853不改、不重derive。旧40f/62ab/853提案与旧GO均冻结。新plan默认ROOT_GO空HOLD、引用这次失败，独审逆差异/短路径长度与所有守卫后root另建新GO和runId才执行；不改系统长路径设置/浏览器安全参数/凭据权限，不新建外部资源/修改产品或数据库规则。同一长路径问题若再次失败则停止自动试错并报告基础设施阻塞。

短路径精确收敛（替代上条ae2位置，不增加重试）：预计算Q/v16-private/ae2的GPU最坏缓存路径仍277，不能采用；固定私有namespace改为../../../p/a，严格resolve为当前ROOT/artifacts/p/a，仍在项目根内。ROOT/artifacts/p经只读核对不存在，ROOT/artifacts非reparse。精确CREATE ROOT/artifacts/p/.gitignore仅一行*，隐藏该新隔离目录及后续所有私有内容，不改项目.gitignore或外部Git common exclude；CREATE R/private-root-preflight-short.json记录路径/长度/原件边界。新run32/profile/Crashpad/GPU最坏路径预计234<240。Node/PS仍只替换已硬编码privateNamespace literal，不改safeRelative/suite/ACL/NoReparse/realpath/私有子边界/停机函数；root先核ROOT及artifacts实际realpath再wx创建p与忽略文件，私有parent a/run只由原wrapper排他创建且原Owner+SYSTEM ACL不变。旧Q私有及所有旧日志不移动、不读取凭据、不清理；该父路径预备不启任何服务/数据库/浏览器。

管理员移动抽屉新问题（PRODUCT_ISSUE，精确模板偏差）：short run15d22592b1774cb9ab95f1d303e05db3完整14为12PASS/1FAIL/1cancelled，旧FAIL/HOLD保留且PG已停/保护未变。移动case前一drawer.x===0已过、width<=300失败，故确为width>300而非null；源码packages/brand-assets/workspace-standard.css两媒体覆盖为320，冻结已确认模板prototype/styles.css SHA D28E2A23315B1C81833765A5FE1C69AE15122C78A5B32831681491A788EE9490为280。精确MODIFY该CSS两值320→280，保留88vw、盒模型、焦点/关闭逻辑及所有原几何/overflow断言，不改测试阈值；root先wx保存旧4bce251f5cc3193c0d2e56d5716834f210b6e91538cb3332a43b294654736100到Q/admin-drawer-v19/originals。CREATE Q/admin-drawer-v19/**源逆差异/精确模板与red-green证明、Q/v19-layout-website/**与全新Linux /var/tmp/tongxin-a1652-v19-layout-website仅重建/封装既有655源码列表的双Next站（不install/依赖升级，V17原包冻结）。API2016/MiniC18的215/352/110全部不变。
精确后续CREATE Q/v19-e2e/**：由已审V4/short消费者派生，严格增加仅此第二个产品source override及同版V19 runtime proof，2814基线对应CSS原行精确before→after，其余源/compiled/依赖与资源守卫不动；root/web两个workspace该CSS的3份源复制需新独审+wx before journal，原V3/V4及所有FAIL证据不改。现有platform403 body超时归为INFRASTRUCTURE_ISSUE_PENDING_CAUSE，不再盲改；CREATE Q/admin-transport-r3/**仅增加白名单framing headers/选定request标识/upstream finish-close无正文见证的QA提案，不缩超时/跳过/吞错。源码诊断及确切因果后最多进行下一次有据修复；未闭合前各发布flag=false。新网站包/新匿名就绪proof完成后再更新C18环境两个website refs与prepare ENV pin；再做完整网站验证和独立110真机，不继承旧PASS。普通本地修复已授权，未进行任何远端写入。

V19双站已实际构建/归档/逐成员复核PASS，source979b5bbb611d061a151e5d66027dcedaf1f1ff0c8634e3ea4f8e1f9951d8effd，packaabd34cdfb5f413616a641144078f052dc0cffe1a3e517c83b154fc3c35f1862，readback206f61b171827ad72fe033818c8c44c591758f7e597ebc31eb873140f1e33f5f；仅本地工件，不计新网站就绪/E2E/发布。精确CREATE Q/v19-functional/**与Linux /var/tmp/tongxin-a1652-v19-local-preview/v19-attempt1/{user-web,admin-web}用于独立web-only source/contract/HOLD/preflight/后续held original Child+匿名就绪证明；沿V17最终成功持有/分段只读检查配方，V17包与原件不变。准备阶段不启动/停止/HTTP/Auth/DB/SDK；待独审新contract及全部元数据、root精确核旧holder41264/原Web30184/执行48ef原件及保护五服务后，只有root可向旧e14a holder写原协议STOP_RETAINED_ORIGINAL_CHILD，再以新保留Process启动V19 Web64655；不得发现PIDkill/递归kill。新runtime仅新路径reflink且先逐bytes/modes/23links验证，generated cache仍只owned runtime；V17 runtime保留回退、失败仍由原新句柄关闭，不新增付费或数据库变更。新readiness实际通过后再对C18环境website package/readiness两refs和prepare ENV pin精确重绑并保留旧原件；未完成前真机新会话与发布均未启动。

V19消费边界收口：新preview合同/匿名readiness明确activeMiniCandidate=C18 5ebd46da2073ead327137680111c57fc212066bafea4b7d3d2e8f69e7f7c6d4c/backend149，legacyWebE2ECandidate043a只为旧合成fixture/原package命令标签，不改写任何旧proof candidate、不计physical。回退精确追加CREATE Linux /var/tmp/tongxin-a1652-v19-local-preview/rollback-v17/{user-web,admin-web}，只从冻结V17包新reflink/逐hash核，旧运行树原件不跑不改。新64655 owner会改变，Q/v19-e2e额外CREATE observer元数据派生：仅最终新owner literal/新源pin，原监控/evaluator/namespace/零discovered-stop全文不改；真实新owner proof前HOLD，旧smoke仍仅八生命周期源码范围。
独审明确B702的user65原命令也访问admin站移动页面（staff-daily manager390/320、admin-staff-tasks withAdmin=true），故本CSS影响可达，不能只因用户源码无admin-sidebar而复用全部65。V19完整入口须恢复原V3全量 user65→admin14 两条原命令及原失败短路/cleanup编排，原B702仅历史证据，不计V19新PASS；suite/monitor/finalize/cleanEnv、原PG/PS8函数和finally保持相应全量原文，所有source/17patch/2814/2016/37/新包/owner/ENV/ROOT_GO当前仍NULL-HOLD。未满足的新矩阵阶段记NOT_RUN，未解决的403传输问题保留，不削弱等待或权限。

V19测试runtime精确路径补正（不改7源/verifier）：8个destination仅N=v16-next-e2e的两workspace×两prefix×两app原目标；8个beforeRoot仅Q/v19-e2e/before-runtime/{workspace}/...（冻结verifier已要求此处，替代先前工作消息中before也在N的过窄表达）；新payload stage仅Q/v19-e2e/runtime-sync-preparation/payload。均在ROOT/Q且同C卷，移动前逐项核绝对canonical路径/无reparse/原before不存在，原生fs.rename或单PowerShell Move-Item端到端，禁止跨shell拼删除和任何递归删除。保留整个旧8树包含已声明生成cache，不把cache当封存输入；新8payload只来自AABD新包/两raw manifest字节匹配。producer默认HOLD，root审查新source和实际只读inventory后才可绑定执行；与Linux preview四新树/旧原holder停止不交叉。

V19 actual preflight failed closed before resource start: frozen historicalV3 delta has exact runtime ref path+SHA+bytes14459, whereas new runner compared it with the valid two-field previous-runtime identity constant. Preserve old GO/failure/source. Narrow QA-only MODIFY Q/v19-e2e/run-full-web.mjs one deepEqual expected expression to {...BASE_V3_RUNTIME_REF,bytes:14459}; no normalization, removed fields, assertion weakening, business changes or old proof edits. New exact source hash/execution metadata, independent inverse review, HOLD and separate new root GO required before rerunning original guard; no PG/browser/Auth started.

V19 网站全量复验 run d658befa873fb71578a09747e6de1a4f：用户端原命令65/65 PASS（零失败/取消/跳过），原回执保留。管理端14项在Codex Desktop更新重启期间中断：仅6项有日志（5 PASS、普通机构管理员403请求正文超时1 FAIL），剩余8项及总汇总无最终回执；不当作PASS。复验后本机只读确认本次PG56548与测试服务4319已关闭，原保护服务56546/56547/58177/58178/64555仍在，V19预览64655原owner消失；不做发现PID停止。私有合成DB目录保留但不可用于新run；根证据Q/v19-e2e/runs/d658befa873fb71578a09747e6de1a4f/restart-interruption.json。要恢复整站复验需独立重建当前V19隔离预览/owner、重新绑定一份专属ROOT_GO与全新私有PG/run ID；普通403传输失败须先依据R3证据修复并独立复核，再运行完整两套原命令。所有发布旗标仍NO。

A1.652 V19管理端403正文收尾回修（2026-12-03）：原浏览器见证确认受限管理员接口返回403头，但响应正文未结束；代理对身份请求及业务请求的非2xx或意外成功状态直接返回本地错误回执，却未取消未使用的上游正文。这是待验证的因果假设，先在既有合成代理单测建立“身份与业务拒绝、状态不匹配响应的上游正文已取消且本地错误JSON可读”失败例，再做最小回修；不读入上游错误正文、不改变403/401/权限或页面文案。精确MODIFY：packages/brand-assets/website-platform-operations-proxy.ts、apps/admin-web/test/platform-operations-proxy.test.mjs；证据CREATE：artifacts/rc-a1652/run/mini-full-flow-107/v19-e2e/403-body-cleanup/**；同步此活动计划记录。若浏览器端同一90秒完整原断言仍不结束，不宣称根因已闭合，转回传输链分层诊断，不削弱断言/超时。该源码变化使既有V19包与user65/14证据不能作为新候选PASS；回修后须新包、独立复核、全量原命令以及Mini真机110验收，源层回修已独立只读复核PASS；浏览器因果及完整网站回归仍未验证，所有发布flag保持NO。

A1.652 website verification continuation: exact CREATE `artifacts/rc-a1652/run/mini-full-flow-107/v20-layout-website/**`, `.../v20-e2e/**`, and `/var/tmp/tongxin-a1652-v20-layout-website/**` (the latter is a new isolated build/preview tree; preserve V19 and all protected services). V20 source manifest must contain only the two previously approved V19 deltas plus the exact current SHA-pinned changes to `packages/brand-assets/website-platform-operations-proxy.ts` and `apps/admin-web/test/platform-operations-proxy.test.mjs`; baseline remains the frozen V17 655-file manifest. Keep the existing build, archive, preview, and browser gates/90-second assertions unchanged. Only if source/package/readback, independent package checks, new isolated preview ownership, and new browser evidence pass may this resolve the website portion; Mini physical checks remain NOT_RUN and all remote release flags remain NO.

V20 source preflight safely stopped before writing source/build artifacts: tracked `apps/admin-web/test/next-admin-shell-browser.mjs` has current SHA `DD206C5D23090F1575A93539F28B8828DAEA847E5DEAB8C30925223E72056C17`, while V19 pinned earlier `85301...`; its diff includes the requested class-list route and formatting, so classify this as the existing admin QA witness delta, not an unexplained runtime change. Preserve failed V20 and V20.1 derivations. V20.1 stopped before source artifacts because its derived delta list duplicated the same admin test path; no source pins were written. New exact CREATE `.../v20.2-layout-website/**` and `/var/tmp/tongxin-a1652-v20.2-layout-website/**`; V20.2 derives from immutable V19 recipes, replaces the existing admin QA witness pin with the current exact SHA (not a second path), and includes exactly four unique source deltas: admin QA witness, drawer CSS, A1.652 proxy source, and A1.652 proxy test. It retains frozen V17 as baseline and independent E2E paths `.../v20-e2e/**`. No source pin may be normalized or weakened.

V20.2 build/package/final readback are now PASS; exact CREATE continues with `.../v20.2-functional/**`, `/var/tmp/tongxin-a1652-v20.2-local-preview/**`, and `.../v20-e2e/**`. Derive preview contracts only from existing frozen V17 inputs and V20.2 package receipts; keep two-site package hashes, synthetic API/database identities, old V17 stop evidence, and prior interrupted run immutable. Full browser suites remain NOT_RUN until the new read-only bindings, owner observation and separate dynamic GO are created; do not use the stale V19 root GO or start the Mini. The V20.2 archive SHAs are user `264D00B6308EA7900602EE8A04239BAFFBD59513486677C97D055381D9768FA6`, admin `BD781CB7E118CA4C72A9AD4F580FB36BBF00B40A76CA8467D8DFA824731651E`; source manifest `33ABCBD2993092A4345E7DCB1406478464D947EA4BE6714199691B3A28CE9EBB`.

V20.2 preview derivation safely stopped at an input SHA mismatch before consuming environment data: the mutable current `v18-functional/environment-ready.json` is now SHA `1DD46159CC9A73F61A9BF6BABCB014340B990A0FE342828423BD83D7346975C3` and references V19, but frozen `v19-functional/inputs/original-environment.json` remains the exact prior V18 snapshot `C72BE5378A167B32052D4072C982C6B319D3992C98D317263310BCB294E8A4A4` and references V17; preserve the failed partial V20.2 preparation. New exact CREATE `.../v20.3-layout-website/**`, `.../v20.3-functional/**`, `/var/tmp/tongxin-a1652-v20.3-local-preview/**`; derive fresh preview metadata from the frozen V19 snapshot and V17 owners, but bind website archives/proof to the already verified V20.2 package (`v20.2-layout-website`). Do not recopy or rebuild package bytes. Keep preview owner and later E2E entirely new; no use of the stale V19 GO.

V20.3 preview source derivation bound the correct frozen V18 snapshot and verified V20.2 package, but read-only script parsing found invalid unquoted JavaScript object keys produced by the dotted `v20.3` runtime label; no preflight/service action ran. Preserve V20.3 as failed preparation. New exact CREATE `.../v20_4-layout-website/**`, `.../v20_4-functional/**`, `/var/tmp/tongxin-a1652-v20_4-local-preview/**`; derive directly from V19 recipes with a syntactically safe `v20_4` preview label, source the exact frozen V18 snapshot, and bind to the existing V20.2 package/archives without rebuild or copy.

V20_4 script syntax passed, but `prepare-web-preview.mjs --plan` rejected the generated contract because its expected sealed root followed the runtime label (`v20_4`) while the bound verified package lives at `v20.2`; no resource started. Preserve V20_4. New exact CREATE `.../v20_5-layout-website/**`, `.../v20_5-functional/**`, `/var/tmp/tongxin-a1652-v20_5-local-preview/**`; derive from V19 recipes with an explicit mapping that the v20_5 preview runtime consumes the V20.2 sealed package root, preserve rollback-v17 references, frozen V18 input and exact package proof. Run syntax, source hash and contract-plan checks before any stage/start action.

V20_5 2026-12-03 runtime preflight closed safely before any start. The original V17 Linux owners (bridge 6796, web 6851/6867) and ports 64656-64658 are absent; the old Windows web/holder PIDs 30184/36236 are also absent and port 64655 is free. WSL currently has unbound listeners 64556-64558 rooted under a separate workspace; they were neither adopted nor stopped. Preserve the old GO and owner snapshot. Pure guards passed (4/9/7); runtime staging remained plan-only with zero starts. Full website browser suites (user 65/admin 14) remain NOT_RUN, Mini physical acceptance remains NOT_RUN by user request, and RELEASE_READY remains NO. Evidence path: artifacts/rc-a1652/run/mini-full-flow-107/v20_5-functional/proofs/v20_5-runtime-preflight-diagnostic.json, SHA-256 f9ba938dbb801211a4d50f5e181fdbdc555aee2ef8da818fa4ed8493fe96f790.

Correction 2026-12-03: the admin archive SHA recorded in the preceding V20.2 summary had one missing “B”. The value in pack-verification.json and the archive file hash are both BD781CB7E118CA4C72A9AD4F580FB36BBBF00B40A76CA8467D8DFA824731651E. The archive bytes and package proof were not modified.


V20_6 website-only QA continuation was approved by the owner on 2026-12-03. Preserve all V20_5 failures and snapshots. Exact CREATE scope: `artifacts/rc-a1652/run/mini-full-flow-107/v20_6-functional/**` and `/var/tmp/tongxin-a1652-v20_6-local-preview/**`; exact MODIFY scope: `PLANS.md` and `docs/exec-plans/active/project-completion.md`. Reuse the hash-verified V20.2 user/admin site packages and the original complete user 65/admin 14 browser commands, with new run/private namespaces inside V20_6. Bind a fresh GO to current Windows owners and WSL listeners 64556–64558; preserve those identities and verify candidate ports 64655–64658 free before starting. Only the dedicated synthetic database fixture may be used. No Mini phone launch, push, upload, or deploy is included; release stays blocked until the deferred Mini acceptance and all remaining gates pass.

Per-run package staging uses `/var/tmp/tongxin-a1652-v20_6-local-preview/<runId>/{user-web,admin-web}`. This keeps runtime-generated Next.js route caches out of sealed package inputs and prevents one QA run from mutating another run's package copy.


V20_6 website browser QA result (run 7c3d35fc41bd72a7933f31ed77c3c3bb, candidate 5ebd46da2073ead327137680111c57fc212066bafea4b7d3d2e8f69e7f7c6d4c): package verification and local `/web/login` + `/admin/login` readiness passed. Full user suite exited 1: 60/64 passed, 4 failed against the expected 65; admin 14 was NOT_RUN because the runner stops after user failure. Failure evidence is `artifacts/rc-a1652/run/mini-full-flow-107/v20_6-functional/runs/7c3d35fc41bd72a7933f31ed77c3c3bb/v20_6/{suite-result.json,user-suite.json,user-suite.log,private-web-e2e-failure.json}`. The four failures are: (1) `tests/e2e/user-web-next-admin-staff-tasks.spec.mjs:316` applies the teacher-nav-above-content geometry assertion at desktop width; the captured 1365px screenshot shows the desktop side-navigation layout, while 390px stacks it above content, so this is an E2E assertion mismatch; (2) parent-fees-monthly and staff-monthly-invite cannot import the absent `artifacts/rc-a1652/run/api-dist/runtime/src/nest/api-app.js`; (3) staff-pickup Next exits before readiness (423ms, exit 1, last request ECONNREFUSED, 415 output bytes), root cause unresolved. No product source or out-of-scope test files were changed. Private synthetic PostgreSQL cleanup PASS: stopped, private DB removed, driver closed; candidate ports 56548 and 64655–64658 are free. Post-run owner snapshot `artifacts/rc-a1652/run/mini-full-flow-107/v20_6-functional/proofs/protected-owners-v20_6-post-e2e.json` SHA-256 `F1447964B44FB930B4D1CAAE5E9312A05DF6AAC725F6D1A86F7277608A79ECD9` confirms protected services retained and zero candidate listeners. The all-closed runtime verifier remains FAIL because the preserved `web-status.json` still says READY; that stale receipt was not overwritten. Overall website acceptance remains PARTIAL/FAIL; Mini phone QA was deferred by owner, and no push/deploy/upload occurred. Further full acceptance requires a separately scoped test-support/API-runtime repair and rerun; do not treat these results as release-ready.

V20_6 website QA repair and rerun (2026-12-03). Owner approved continued isolation checks, then upload, push and deployment after applicable release gates. Current action is local website QA. MODIFY only the staff desktop/mobile geometry in `tests/e2e/user-web-next-admin-staff-tasks.spec.mjs` and the plans and operational scripts under `artifacts/rc-a1652/run/mini-full-flow-107/v20_6-functional/` needed to stage the verified Windows test runtime, run the original user 65 and admin 14 suites serially and close the owned preview. CREATE proof and private runtime files only under that V20_6 namespace and its approved per-run WSL preview root. The existing candidate-mode API and Next paths will be satisfied inside the disposable QA workspace with individually verified bytes, avoiding changes to the fees, monthly and pickup assertions. Pickup's isolated Next startup diagnostic reproduced exit 1 with "Could not find a production build" for the exact missing directory. Preserve prior run receipts, full suite commands and counts, frozen website archives, Mini artifacts and protected listeners. Synthetic DB and test workspace are private and removed after the runs. Mini physical acceptance is pending from the owner's prior deferral. Website and Mini publish authorization remains conditional on required gates.

V20_6 diagnostic continuation. Run ffd9249fa0f1d0a0c6ed08b6925ae6b1 proved the supported paths recover parent fees/monthly and teacher one-time pickup, with user 59/64 and admin 1/7 due missing staged admin worker script and Windows ENAMETOOLONG. Private database/workspace removal and resource closure passed. Shorter evidence paths and the pinned admin worker were staged for f40f8132fa5bfa1fdd45d9a789beb534. That run reached user 65/65, but the original ordinary-admin platform-configuration assertion still times out after the browser receives 403 headers. Keep the original assertion and timeout. Diagnose using only CREATE v20_6-functional/platform-403-diagnostic.mjs and v20_6-functional/{runs/<new diagnostic ID>/v20_6/,q-<first 12 of that ID>/} after the full run and owned resource cleanup. The bounded comparison uses a fresh synthetic role fixture, UI status, normal HTTP body, and browser fetch body on the same local route, without accessing the protected database or changing platform permissions.

V20_6 f40f8132fa5bfa1fdd45d9a789beb534 closed: user 65/65 PASS, admin 12/14 PASS with one failure and one cancellation. Ordinary admin selected the 403 response but it did not finish within the original 90-second test. The shell regression reports four net::ERR_ABORTED fetches on staff operations, consent review and privacy requests. Private test data and owned listeners were cleared. Transport diagnosis 636a2a5e6ed84475b3dee624f0964f01 verified the denial UI and two complete explicit 403 JSON reads without data, with the original automatic fetch still unfinished. Additional CREATE only v20_6-functional/admin-transport-and-replay.mjs and its one fresh private diagnostic run to compare automatic body consumption in the browser and identify the exact cancelled GETs and any successful replacements. Original failures and strict assertions remain preserved. No production or permission changes.

V20_6 diagnostic conclusion and next repair scope. The complete rebuilt test setup ran user 65/65 and admin 12 passed, 1 failed, 1 cancelled out of 14. Suite receipt SHA-256 85012e5163924352f5d6c39c58cf63403e8ca88ab1e6e878e3d032b7db1b2aa1. The bounded browser comparison 071946c0379a4a9696d775f136e22b73 (receipt 2dd10cc0da94b0ad2df4f915c7f8f86475ffc717369faaf2c4a628b4d541caab) found: ordinary admins see the denial message; no platform links or records; direct HTTP and explicit browser read each return complete 403 JSON without data. The automatic request finishes when the diagnostic consumes its error body. The one generic form is method=dialog and not attached to a platform record. On each affected development-mode staff-operations, consent-review and privacy-requests page, one GET cancels and a same-path GET finishes 200 with the expected UI. Preserve original full-suite FAIL, counts and 90-second threshold. Proposed exact additional MODIFY paths pending scope approval: apps/admin-web/src/app/admin/platform-operations/persistent-platform-panel.tsx (c78f30ab0235337b275d657549e92be1552e8024516f07dbc8459ae8d4c1ebd7) to consume the local error body while retaining the current status and denial; apps/admin-web/test/next-admin-shell-browser.mjs (dd206c5d23090f1575a93539f28b8828daea847e5deab8c30925223e72056c17) to check the actual configuration forms and distinguish only witnessed development GET replays with a subsequent finished same-page 200. Approve neither broader changes nor test weakening. Rebuild/rebind the sites as needed and rerun all 65+14 after this repair. Full run test workspace/DB and final diagnostic workspace were removed; protected identities and tracked ports verified. First transport diagnostic recreated an empty pair of directories; automated review rejected removal with policy blocking and no test data remains there. Mini candidate physical checks 0/110 NOT_RUN by the user's deferral. No push/deploy/upload. All release-ready flags remain NO.

V20_7 platform response and management browser regression. Owner approved the two proposed files explicitly. Exact MODIFY: apps/admin-web/src/app/admin/platform-operations/persistent-platform-panel.tsx (before c78f30ab0235337b275d657549e92be1552e8024516f07dbc8459ae8d4c1ebd7), apps/admin-web/test/next-admin-shell-browser.mjs (before dd206c5d23090f1575a93539f28b8828daea847e5deab8c30925223e72056c17), PLANS.md and docs/exec-plans/active/project-completion.md. CREATE QA scripts, receipts, isolated build, and transient private fixture only under artifacts/rc-a1652/run/mini-full-flow-107/v20_7-functional/** and /var/tmp/tongxin-a1652-v20_7*/**. Retain precise denied 403, no platform data or controls, and require causal dev GET replay with finished 200 on the same visit. Do not alter privileges. Red evidence f40f8132fa5bfa1fdd45d9a789beb534 and 071946c0379a4a9696d775f136e22b73. Rebind and rebuild affected site artifact with hashes, run targeted proof then full original user 65/admin 14 suites and check closure. Exact Mini candidate and separate actual device and release gates remain applicable.

V20_7 real phone follow-through. Owner is available after website success. The two approved browser regressions passed their original targeted commands in Edge (6d8fef9ecc832bc9b530b97177f87d23, 2/2). User/admin fresh Linux archives have been sealed; full run 62846131cd79a8d4180ca023e9bf6b8a is in progress. Exact additional QA CREATE under v20_7-functional/phone/** (including isolated/**) to prepare a disposable local synthetic DB and candidate API, actual-device bridge, pinned fixture/migration and real device evidence outside prior receipts. Restrict originals to read-only, use exact new loopback endpoints and compare every required check and artifact before use; approved SQL is already part of this release. A real camera scan, actual PNG save and cancellation are still needed on this candidate. The old custom-supply QA module references the previous candidate constant; preserve original bytes, changing only exact QA input bindings with explicit proof. End current owned resources and dispose only the newly created synthetic test records on completion or failure, preserving the baseline. Release source and manifest preparation under v20_7-functional/release-prep/** is local. Push, upload and deployment remain conditional on complete validation.

V20_7 full run 62846131cd79a8d4180ca023e9bf6b8a exposes the stale desktop staff layout rule from the V20_6 QA change (user 64/65). The owner-approved prototype/app.js and styles.css explicitly put role navigation above content at all widths; checked-in product workspace-standard.css:362 implements the same grid. The previous Windows .next-a1652-final omitted these rules. Exact MODIFY after the current run releases the old pinned sources: tests/e2e/user-web-next-admin-staff-tasks.spec.mjs, restoring the approved above-content teacher navigation with visible controls, bounds and shared content edges on all three widths. No website product CSS change. Preserve original failed receipt and source fingerprint. Observe actual geometry at 1365/390/320 and run all 65+14 in a fresh run tied to the same two Linux artifacts. New diagnostics/proofs only under v20_7-functional.

2026-12-03 V20_7 网站回归通过。第二轮 aa2cbf6db4d5d6c85a65d0b8c13132d0 在同一 Linux 双站产物上完成用户端 65/65 和管理端 14/14，失败、取消和跳过均为 0。此前 62846131cd79a8d4180ca023e9bf6b8a 的 64/65、14/14 证据保留。老师任务页已按批准模板恢复原测试，在桌面 1365px、移动 390px 与 320px 各实测导航与内容间距 24px，左右偏差均为 0，无横向溢出。整站收据 v20_7-functional/proofs/website-acceptance-v20_7.json（fd7a472a9b7f44f16a962184cba327c1182a05dfa89957b47c671ca4b592c27e）；15 项矩阵 local-release-matrix.json（fb4b09cf95af61e77e92dab27c959a5587602bdf6a76c4fa30b2e4759164f6bf）。网站测试私有库与进程已清退。当前小程序 5ebd46da2073ead327137680111c57fc212066bafea4b7d3d2e8f69e7f7c6d4c 已启动独立 9443 自动化工程，在全新 56549 合成库上经网站确认老师身份，退出后 401。iPhone 实际功能判定尚为 0/110，上传、推送、部署待真机验收。

2026-12-03 首页最终调整（负责人当前指令）。MODIFY apps/mini-program-taro/src/pages/visitor/home/index.tsx、同目录 index.css、apps/mini-program-taro/test/home-header-navigation.test.mjs、PLANS.md、docs/exec-plans/active/project-completion.md。顶部「登录」保留原登录路由，底部「预约咨询、了解同芯学园、服务理念、联系我们」按原顺序逐行撑满同一内容区域，四项沿用大按钮尺寸和点击行为。CREATE 本次构建、测试、封包、真机及发布回执仅在 artifacts/rc-a1652/run/mini-full-flow-107/home-final/**，包含 isolated/**、phone/**、发布准备及隔离构建/调试/上传副本；必要的新校验代码使用当前测试范围。旧 v18 iPhone 本轮到校已实测，不计入新产物的 110 项。停止旧会话并回收其专用实例。新合成环境端口 56550/58180。复核未变的网站 65+14 和 API，重跑 Mini 类型、用例、构建、真机并另行目测真实输入框和首页四按钮尺寸，通过后按既有目标发布。

首页全量回归发现 apps/mini-program-taro/test/visitor-public-info.test.mjs 仍绑定旧双列类名。本轮追加 MODIFY 该测试的单条布局断言，改查实际页尾单列布局，继续保留公开介绍、日程和餐食入口的原断言。旧 v18 私有数据及专有监听端口已清退。

首页候选 37954792dc09779d83cdb2cbd3075542566ff925ad659de661920bd0a3d09b53 已完成 Mini 300/300、类型检查和 Taro 构建，四份工程各 176 文件相同，双站原版 65+14 回执复核通过，本地发布矩阵 e423511ad7a42e327757757aa17da659fddaaf633fb5b2ced460ccc700471166 为 15/15。iPhone 6579b4b1 本轮通过到校、真实扫码离校及家长回读、重复码 409 三项，随后查明测试工具的选图请求仍比较旧版本号。修订采集器后 38 个模块摘要 60fd16ae201e4abdb1d4a18e08f2c2f8c9ee51306dd5751ad77d31dd480cdc1e，34 项请求检查通过。原 7 个会话均退出后 401，原私有实例已清除；新合成实例 55 条迁移、零考勤零接送，身份集合与原实例无交集。三个已通过的真机检查按原会话留证，新会话独立验证。网站发布目标已只读核对。当前仍待本版完整真机验收、视觉回执及正式发布。

2026-12-03 真机扫码返回修复。iPhone 场次 4480bcea 的到校 K01 通过，K02 等待扫码结果失败，晚于扫码的只读页面显示查询禁用，未写入离校。离线复现同一老师与校区、页面持续可见时重复收到 didShow 会清掉已读取的扫码结果。此复现并不足以确定本次手机事件的精确顺序。按负责人“未通过的继续检查”处理，本轮产品及回归写集 MODIFY apps/mini-program-taro/src/pages/staff/pickup/index.tsx、apps/mini-program-taro/test/pickup-pages.test.mjs；同步 MODIFY PLANS.md、docs/exec-plans/active/project-completion.md。只在页面仍可见、扫码结果尚未查询且当前身份和校区均匹配时保留结果；真正隐藏、离开页面、退出、切换身份或校区继续清除。先执行最小失败回归再修复，同一候选重新构建，实际机扫码回读并确认同一凭证仅可离校一次。原失败回执原样保留，独立功能继续用专用合成数据排查，禁止提前发布。

接送页重复显示修复已通过小程序 303/303 项测试、类型检查及构建，新增回归 3 项。候选 80fd87b19e36846c2ff4b454e60e90708e21eed8828ccb08e6529400aa44304d，四份工程各 176 个业务文件，实际变化只在 pages/staff/pickup/index.js。本地 15 项回执 307b46c58786485f064728a7457703207a91d224d3b87942c936c393996b5b44。R2 的同芯 PNG 上传得到 201，撤下瞬时读 200、稍后读 404；隔离资料为 ARCHIVED。上传文件 22261 字节，桌面原件 20621 字节，摘要不同。R2 的 6 个合成会话均已退出并验证 401，专用服务已关，私有数据库目录已清退。新候选真机、四屏和发布验收另行计数。

### 2026-12-04 小程序物资名称输入提示

iPhone 已完成 42 个页面和五个重点场景的布局检查。真机原始截图显示，物资申请选择“自定义物资”后，名称输入框为空时没有示例提示。源组件已提供可见字段标题及 1 至 80 字限制，但该原生 Input 缺少 placeholder。

- MODIFY apps/mini-program-taro/src/components/supply-panel.tsx、apps/mini-program-taro/test/supply-workflow.test.mjs，沿用原生单行输入的左对齐与居中样式，在空白状态展示物资名称示例。
- CREATE artifacts/rc-a1652/run/mini-full-flow-107/supply-hint/**，用于提取封存输入、隔离构建、验证新候选与记录实际 iPhone 视觉检查。原 80fd87b1 候选和已归档回执保持可追溯。
- 用现有物资测试先复现提示缺失，再运行小程序测试、类型检查、构建和新候选发布门禁。真机截图保留设备输出的文件字节、格式与哈希。完成 110 项及其余既定门禁后按负责人授权上传、推送、部署。

### 2026-12-04 首页轮播与小程序登录按钮

按负责人当前指令，以已发布提交 2f57a3e83f09ef0c78922a314de63f22ab66266d 为基线，登录页工作台入口沿用退出登录尺寸，首页预约咨询移至四个入口的末位，双端首页去除照片轮播控制区。

- MODIFY: apps/mini-program-taro/src/pages/auth/login/index.css、apps/mini-program-taro/src/pages/visitor/home/index.tsx、apps/mini-program-taro/src/pages/visitor/home/index.css、apps/mini-program-taro/test/home-header-navigation.test.mjs。
- MODIFY: apps/user-web/src/app/web/visitor/campus-carousel.tsx、apps/user-web/src/styles/user-web.css、tests/e2e/user-web-next-visitor-public.spec.mjs、tests/e2e/website-community.spec.mjs、PLANS.md、docs/exec-plans/active/project-completion.md。
- CREATE: artifacts/rc-a1652/run/20261204-home-carousel/**，记录合成验证、两端构建、新产物的微信开发者工具复核和发布回执。代码改动前记录写集，沿用精确未变输入对应的 API 和管理端回执。

Web 构建在指定构建发行版的 /var/tmp/tongxin-20261204-home-carousel* 本轮隔离目录进行，继续校验旧封包中已授权的封面和开场影片。合同 JSON 的 LF 与 CRLF 字节差异按相同正文复核，生效配置和数据库无需迁移。

用户端生产包类型检查、Lint 与构建通过，Edge 回归 65/65。另以真实本机 API 和合成库通过社区回归 1/1，校验机构管理员收到平台资料接口的 403，且页面隐藏平台资料和入口。用户端改动在 1365、390、320 像素宽度核对轮播，保留自动播放、触屏滑动和键盘切换。小程序 306/306 和类型检查通过，42 路由、176 文件的新包在微信开发者工具测得两个登录按钮同宽同高，首页四个入口尺寸一致且预约咨询在末位。沿用输入完全一致的 API 和管理端发布检查。此前真机全流程证据对应先前产物，本候选的界面已由微信开发者工具复核。回执位于 artifacts/rc-a1652/run/20261204-home-carousel/。微信版本由负责人回报线上和最新开发均为 1.0.7，本次使用独立版本 1.0.8。

#### 2026-12-17 · TX-HOME-20261217 小程序专业陪护插画实机修复

在 e23b38099 上复现 iPhone 本地 title.png 可读、noon、supper、sunset 三份 WebP 均返回 image not found。仅改小程序，保留已核准画面、网站与视频。修改范围如下。

- MODIFY `PLANS.md`、`docs/exec-plans/active/project-completion.md`、`apps/mini-program-taro/config/index.ts`、`apps/mini-program-taro/src/pages/visitor/day-flow/index.tsx`、`apps/mini-program-taro/test/home-header-navigation.test.mjs`。
- CREATE `apps/mini-program-taro/src/assets/school-day/{noon,supper,sunset}.jpg`。原尺寸转码，不改网站文件。复核脚本及证据保存在既有忽略目录 `artifacts/tx-home-service-20261217/`。
- 先检查三时段图片及失败状态，再重跑小程序类型、全套测试和正式构建，核对 15 项检查、清单、应用及同包模拟器、iPhone 图片解码和加载回执、轮播、点播、作息与返回。未改动的非小程序检查沿用相同文件的已有证据。全部通过且核对后台版本后上传、提审、回读，不改线上版本、网站、权限、网关或数据库。失败保留旧包。

## TX-MINI-ALBUMS-20261217 ｜ 学园的一天改用照片（本地）

依据负责人 2026-12-17 最新要求，在 739414783 上仅更换小程序展示。原六段各提取 10 个不同画面，清理旧装饰与黑边，附件原框独立复用。默认培优、趣味、书写，四入口按送学、辅导、用餐、送学循环。访客活动详情只展示图文，网站播放器及其原片保留。

- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、.gitignore、apps/mini-program-taro/src/pages/visitor/{home,activity-detail}/index.{tsx,css}、apps/mini-program-taro/src/pages/visitor/activities/index.tsx（与详情统一只选图片）、apps/mini-program-taro/test/{home-header-navigation,visitor-activities,visitor-day-flow}.test.mjs。
- CREATE apps/mini-program-taro/src/assets/school-day/album-frame.jpg、scripts/stage-mini-albums.mjs。照片、抽帧参数、离线预览、核验和构建在本地私有 artifacts/tx-home-albums-20261217/，其中静态资源为 assets/day-photos-v1/{enrich,fun,writing,escort,class,meal}-{01..10}.jpg。仅在明确准备发布时才从已核对的资源包单独安装到 apps/user-web/public/assets/day-photos-v1/；不提交照片到 Git。
- 先跑失败用例，再验证自动循环、按钮、失败恢复、页面生命周期、无视频、60 张逐张解码与散列、原框、类型、全套小程序测试、构建和可用模拟器。只在本地用已提供的素材，不连接业务数据，不上传、不部署、不改审核。保留原片与已上传包。发布前仍需核准照片、静态路径上线核验、同包真机及原发布门禁。
- 追加边界要求：相框保留上下的品牌内容，照片紧贴标识和标语区域，按 960 像素框的 y=156 到 716 等比铺满，清除额外白边。
- 更正相框验收口径（2026-12-17）：绿框内不得有白色背景，替代上一条仅填至标识与标语的要求。相片覆盖整个内框，品牌和人物浮在照片上方。仅 MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、apps/mini-program-taro/src/pages/visitor/home/index.{tsx,css}、apps/mini-program-taro/test/{visitor-day-flow,home-header-navigation}.test.mjs。更新既有本地预览、验证脚本与截图（artifacts/tx-home-albums-20261217/），核查上下区域真实叠放、四组切换、图片加载、完整测试与构建。不改原图、网站和发行状态。

#### TX-ALBUM-RELEASE-17 · 2026-12-17 照片部署与首页自动重试

负责人已确认 60 张照片、无白底相框和本次部署、实机复核、通过后上传提审及回读。沿用上项完整写集，追加 MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、apps/mini-program-taro/src/pages/visitor/home/index.{tsx,css}、apps/mini-program-taro/test/home-header-navigation.test.mjs。CREATE apps/user-web/public/assets/day-photos-v1/{enrich,fun,writing,escort,class,meal}-{01..10}.jpg（仅本地暂存及既有腾讯云静态路径，绝不提交照片到 Git），验证及发布凭据摘要仅在忽略目录 artifacts/tx-home-albums-20261217/release23/ 和 artifacts/txal17r*/ 记录。
- 三个首页重读入口改为失败每 10 秒自动重试，含照片组全失败时按原主题恢复。成功、离页、卸载时停止，防止并发。先复现，再测试，核对 15 项本地矩阵、同包开发者工具检查及身份。未改变模块可在文件一致时复用已通过的证据。
- 仅在本地发布检查满足后部署新增 60 张静态照片，线上逐张比对后验证同包模拟器、iPhone 解码、轮播、主题和返回。遇到错误修复复测，已有审核不撤销不重复，核对后台版本后上传新包并核实审核中。保留旧包，不更改数据库、权限、网关、网站播放器或现有线上小程序。
- 已部署后发现微信 wx.getImageInfo 对远程照片附加 downloadFile 域名要求。首页展示使用原生 Image，保留域名校验。原写集内增加 onLoad 逐张核对已核准照片的 800 × 450 尺寸和成功状态，异常时沿用跳过及重试。既有开发者工具诊断失败记录保留，额外核验页面全部 60 张真实加载回调，专业陪护包内 JPEG 仍双重验证。

#### TX-ALBUM-QUALITY-17 · 2026-12-17 清晰度和整张显示复核

负责人退回首批清晰度，要求照片全部显示并允许调整窗口。暂停旧候选上传提审。MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、.gitignore、apps/mini-program-taro/src/pages/visitor/home/index.tsx、apps/mini-program-taro/src/pages/visitor/home/index.css、apps/mini-program-taro/test/home-header-navigation.test.mjs、apps/mini-program-taro/test/visitor-day-flow.test.mjs、scripts/stage-mini-albums.mjs。CREATE 仅本地忽略路径 artifacts/tx-home-albums-20261217/quality/ 下检测与复核代码、日记、缩略预览页及 assets/day-photos-v2/{enrich,fun,writing,escort,class,meal}-{01..10}.jpg，沿用原 verification.md 记录。
- 回到已指定的六段视频本地逐帧择优，保留真实内容，不生成五官，不记录人脸位置或身份。只去原片外围贴纸、文字边条，成片按其比例完整显示，品牌元素避开照片。对照同源帧与旧版、核验全部 60 张、轮播、错图、按比例布局、类型和构建。照片不得加入 Git。
- 本轮仅制作待确认本地候选，不覆盖首批、不上传提审。保留原路径、原包及验证证据以供回退。

#### TX-ALBUM-V2-RELEASE-17 · 2026-12-17 全幅照片部署和小程序 1.0.23 提审

负责人确认新版 60 张并授权仅部署该批、真机自动复核与修复，全部通过后上传 1.0.23 并提交审核，读回后台。MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、artifacts/tx-home-albums-20261217/verification.md。CREATE apps/user-web/public/assets/day-photos-v2/{class,enrich,escort,fun,meal,writing}-{01..10}.jpg（仅本地暂存和既有腾讯云增量，原版保留）、忽略目录 artifacts/tx-home-albums-20261217/quality/release/ 下核验脚本、证据、独立开发者工具工程与 artifacts/txal17r4/ 矩阵产物。复核前序 SHA，复用未改的 12 项，重跑小程序 3 项、校验同包开发工具和目标身份。仅增量部署核准照片，必要时刷新访客站服务，核验原路由和公网逐张 SHA。真机以 iOS 设备身份及页面回传为准。失败先定位修复，禁止凭据或照片入库，禁止重复提审或撤回其他版本。不动数据库、网关、既有网站播放器和小程序线上版。

#### TX-VISITOR-ART-17 · 2026-12-17 访客网站首页与学园介绍

按负责人本轮五项要求调整公开访客页面。MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、apps/user-web/src/app/web/visitor/{school-day.tsx,campus-choice.tsx,route-view.tsx}、apps/user-web/src/styles/user-web.css、apps/user-web/test/tx-upgrade.test.mjs、tests/e2e/{user-web-next-visitor-public.spec.mjs,user-web-next-public-institution.spec.mjs,website-contact-inbox.spec.mjs}。CREATE artifacts/tx-visitor-art-20261217/ 下本地检查脚本、报告、日志及模拟截图、apps/user-web/.next-txart17-user-web/ 与 apps/user-web/next.txart17.tsconfig.json 临时构建配置，构建生成的 next-env.d.ts 用后还原。复用已跟踪插图，不新增依赖。
- 先验证旧视觉和入口不满足新要求。移除访客分隔线、首页三按钮与意向控件，所有已发布校区资料正常显示。学园介绍改图文版，取消教师入口和下方校区分布。导航与面包屑常规字重。保留可聚焦状态、独立教师页、专业服务筛选、咨询表单及原授权边界。
- 验证目标测试、类型、Lint、Next 构建和本地模拟浏览器，检查桌面与移动宽度、图片解码、无溢出和 Git 差异。仅本地修改，不推送、不部署、不改小程序、生产数据库、网关或审核状态。

#### TX-VISITOR-ART-17-RELEASE · 2026-12-17 访客网站单站发布

负责人在本地验收稿后明确要求“推送部署”，取代上一段本地限制。只提交 TX-VISITOR-ART-17 八个网站与对应测试文件及两份计划中本轮网站条目，保留其余工作区修改。远端沿用 origin 的 feature/phase-1b-task-19-final-delivery-acceptance，基线 739414783。既有腾讯云访客网站独立切换和回退，保留原管理站、平台 API、小程序、专用入口、业务数据库与权限。核准视频和两批照片在本地独立装包校验，不进 Git。
- MODIFY PLANS.md、docs/exec-plans/active/project-completion.md、上段列明的页面和测试（仅必要修复）；CREATE artifacts/tx-visitor-art-20261217/release/ 下的发布脚本、验证记录和产物，artifacts/txva17r1/run/ 及本批独立 .dist-txva17r1-api、.next-txva17r1-{user,admin}-web 构建。复用已验证 WSL 独立 Linux 构建和同站受控切换流程。局部迁移只在随机口令的本机临时合成测试库进行。
- 复核 15 项，核对未变部分源代码、既有回执和 1.0.23 同包开发工具结果，重跑网站及受影响的交叉检查。核验 Linux 产物清单、目标与回退点，通过后精确推送、远端核对、切换，复验网页、媒体及既有服务。禁止发布无关改动或操作微信审核。
