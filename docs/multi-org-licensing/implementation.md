# 同芯学园多机构授权实施记录

## 三阶段

1. 核实现状、业务归属、分支与授权。网站和小程序在同一 Git 仓库但各有 12 月 10 日的稳定提交，二者共祖 51710a760。独立本地集成基线 42d1da6a8，正式小程序工程逐文件沿用 1.0.12，网站共享类型已含相同五个小程序契约。本地根工作区存在历史未提交内容，保留原现场。
2. 在独立工作区实现与验证。既有 PostgreSQL 的 tenants.id 为组织标识，memberships 表达机构身份，campuses 使用 (tenant_id,id) 主键。users 和 invite_auth_accounts 是全局账号，invite_auth_sessions 为会话。保留账号与原业务标识。只有显式绑定的平台所有者有授权操作权。Nest 校验、Next 网站、Taro 小程序共用一个后端；真实环境凭据、机构数据和线上收款均不用于测试。
3. 用新建的本机隔离数据库做两个机构的授权、并发、原业务范围、备份和恢复核对，分别记录网站、微信工具和真机结果。生产迁移、权限变更、商业初值根据具体清单申请。

本轮按 Superpowers 选择测试驱动、故障定位和独立分工复核。本机没有可读取的 `long-horizon-development` 技能，沿用上述三阶段以及项目原有的共享计划、验收与回退记录。

## 本地写集

集成范围包含 apps/api/src/nest/{api.module.ts,api-tokens.ts,api-app.ts,production-api-options.ts,public-campus-scope.ts,identity.controller.ts,invite-auth.service.ts,prisma-invite-account.store.ts,licensing.module.ts,licensing-guard.ts}、apps/api/src/modules/licensing/{store.ts,types.ts}、apps/api/prisma/schema.prisma、apps/api/prisma/migrations/202612100010_multi_org_licensing/migration.sql、apps/api/test/{organization-licensing,organization-licensing-http}.test.ts、scripts/licensing、docs/multi-org-licensing/implementation.md 及两个活动计划索引。网页与小程序分别在独立工作区先列具体客户端文件，再落代码。实际变更路径可用文末的 Git 命令核对。

## 接口约定

JSON 成功响应为 `{data:...}`，错误为 `{error:{code,message}}`。后端既有 API 根下相对路径，无新域名。选择头 `x-organization-selection` 只接受经当前登录账号验证的机构 UUID；公开入口按 slug 定位，校区继续使用既有 public_ref。授权使用时钟为服务器 UTC，在界面显示北京时间。

- GET /licensing/context → {owner, organizations:[{id,slug,name,role,publicRef}], selectedId}。POST /licensing/select {organizationId}。GET /licensing/public/:slug → {id,slug,name,publicRef,available,brand}。
- GET /licensing/status → {organizationId,name,status,plan,features,startsAt,endsAt,remainingDays,contact,brand}；GET /licensing/history → 事件数组。POST /licensing/redeem {code,requestId}。POST /licensing/invites/accept {token,requestId} 使用已有登录；新用户可附 username,password,displayName 在受限邀请内注册。
- GET /licensing/owner/organizations?q= → 机构数组，POST 同一路径 {name,slug,contact,requestId}；GET /licensing/owner/organizations/:id → 授权及品牌详情。POST 后缀 /invites {requestId}，POST /invites/:inviteId/void {requestId}。一次性返回 {token,id}；邀请由用户自行传达。
- 平台机构路径后缀 /codes GET → 码数组，POST {kind,days,redeemBy,features,requestId} → {code,id}；POST /codes/:codeId/void {requestId}；POST /state {action,reason,requestId,features?}，GET /history。POST /licensing/brand {name?,logo?,color?,phone?,address?,hero?,shareText?}。品牌资源只接纳已获准公开资源。
- 机构状态 UNACTIVATED/ACTIVE/EXPIRED/SUSPENDED/REVOKED；kind ACTIVATE/RENEW；动作 SUSPEND/RESUME/REVOKE/REAUTHORIZE/CONFIGURE；标准套餐按现有功能分 core,fees,attendance；首版提供按功能和期限授权，未启用席位配额。机构管理员能查看套餐与期限，老师和家长只获取本人所属机构的可用状态。网页写集（web 独立工作区）：apps/user-web/src/app/organization/{licensing-api.ts,licensing-client.ts,context-panel.tsx,workbench-access.tsx,organization.module.css}，apps/user-web/src/app/web/{organizations,organization-invite}/page.page.tsx、web/organization-invite/invite-form.tsx、org/[[...slug]]/page.page.tsx，apps/admin-web/src/app/admin/{owner,licensing}/page.page.tsx、admin/owner/owner-panel.tsx、admin/licensing/license-panel.tsx，两个前端 BFF handler、网站登录、website-session、admin-shell 与工作台/老师/家长 layout，tests/e2e/{organization-licensing-web.test.mjs,organization-licensing-browser.spec.mjs}。
网页共享透传另含 packages/contracts/src/website-campus.ts、packages/brand-assets/website-campus-proxy.ts、apps/user-web/src/local-synthetic/invite-session.ts。API 集成补充 apps/api/src/nest/licensed-database.ts、apps/api/src/modules/directory/prisma-campus-directory.ts 及账号会话读写相关测试。
追加写集：apps/api/src/generated/prisma（仓库已跟踪，由现有 schema 生成器产生）、apps/api/src/nest/prisma-managed-account-editor.ts（校区调动与成员唯一约束）、scripts/web-campus-gateway.mjs、docs/operations/trial-web-backend.nginx.conf 和相应网关回归；本地验证报告位于本记录同目录。
网页补充 web/visitor/site-header.tsx、web/account/page.page.tsx、原 Model Providers 的机构白名单转发校验；机构独立路由落在 /web/org/{slug}，复用既有网关。后端保留旧平台运营角色的锚点限制，涉及 platform-operations.module.ts 和 prisma-platform-operations.service.ts。
文件读取凭证的过期上限同步到 FileService（apps/api/src/modules/files/file.service.ts），原受保护读取路径保留。网关用 scripts/web-campus-gateway.test.mjs 验证原有私网转发和新机构头。
联调用例和本机入口：apps/api/test/organization-licensing-fixture.ts、scripts/licensing/local-preview.mjs。仅限单独建立的合成数据库与环回监听，登录资料不写入仓库。小程序网关模板 docs/operations/trial-mini-api.nginx.conf 随同校验。
补充切换保护与验证写集：apps/api/src/nest/{licensing-cutover,wechat-organization-code}.ts、apps/api/test/licensing-entry-and-cutover.test.ts、scripts/licensing/cutover-check.sql、运维说明及验收索引。旧 /、/home 与 visitor 的入口页和布局仅在后端明确匹配原机构时加载旧内容，网站 proxy 负责显式机构参数的分流。
真实 PostgreSQL 回归发现，统计、操作审计和员工资质三个既有只读事务会与写入前的行锁冲突。修正在 apps/api/src/modules/{statistics/prisma-campus-statistics.service,audit/prisma-operation-audit.service,staff-credentials/prisma-staff-credentials.service}.ts 复用同一只读快照入口，保留 PostgreSQL 只读限制并在返回前重新验证。
小程序网关的生产差异合并工具与检查位于 scripts/licensing/mini-gateway.mjs 和 scripts/licensing/mini-gateway.test.mjs，仅修改现有规则副本，保留已部署业务路由。
验收入口复用 tests/e2e/helpers/organization-licensing-site.mjs 与 scripts/licensing/local-web-preview.mjs，允许用浏览器在隔离的模拟环境体验同一生产构建。正式操作说明及 32 项验收对照记录在同目录。

## 实际改动与数据归属

| 层次 | 现有结构以及本次处理 |
|---|---|
| 全局账号 | users 与 invite_auth_accounts 保留原 ID、登录名和密码摘要。登录仍是原受邀账号体系。会话增加服务端机构选择。既有账号可以在不同机构担任不同角色，没有引入 OpenID 自动合并。 |
| 机构与成员 | tenants.id 作为统一的机构标识；memberships 和 membership_campuses 联合决定机构角色与可用校区。一个用户在一个机构只能有一条未撤销成员记录，撤销历史继续保留。机构内原有业务仍以 tenant_id 与 campus_id 限定。 |
| 商业授权 | 六张新表为 licensing_platform_owners、organization_licenses、organization_license_codes、organization_admin_invitations、organization_authorization_events、licensing_request_receipts。商业开通权限通过单独的已有用户绑定取得，日常机构管理使用原角色。每机构一份当前许可；一次性凭证、许可更新、审计及重试记录在同一事务内提交。 |
| 机构业务 | 人员/班级/老师、家长关系、考勤与接送、成长记录、餐食、费用与积分、内容及资质、统计和审核等请求统一先校验当前机构、成员、授权、功能，再由原模块约束校区与角色。从 API 查询、写入、批量到私有下载复用统一校验，关键数据库事务提交前再次核对。已核对的 113 张 public 业务表中 105 张有 tenant_id，账号、机构主表、平台所有者、平台运营锚点、登录安全与幂等凭证等 8 张表使用专门的访问路径。合成库复建后已有表使用数据库行级安全策略（RLS）的数量为 0；隔离由可信服务端、限定条件、复合关联、事务和数据库角色共同实施。 |
| 文件、缓存与任务 | 保留原私有文件引用、机构路径和读权限。私有请求与凭证禁止缓存；每次下载重新鉴权，链接时限不超过 60 秒和许可剩余时长。网站和小程序切换机构时清理旧界面和请求状态，读回旧响应时核对上下文。原站内通知、统计和现有操作审计继续按机构。 |
| 公开与品牌 | 平台身份和机构品牌分别管理。机构公开入口使用 slug 或明确的校区公开标识解析；旧首页需与已批准的原校区匹配。隐私与帮助沿用现有公共页面。品牌允许公开显示的图片受后端白名单约束，学生照片等私有文件沿用业务权限。 |
| 已有收费与外部能力 | 现有账单、收款配置、手工确认和到账记录按原机构作用域保留，新商业授权不接入支付。正式小程序码接入已有微信官方接口形式，只有后端配置有效令牌时才发请求；系统保留不依赖官方码图片的机构入口。 |

实际交付包含两套 Next 页面及请求转发、Taro 的机构状态与切换、Nest 的全局请求与数据校验、Prisma 迁移与生成代码、网站及小程序的网关模板、隔离演练和测试夹具。锁文件未改动。授权与恢复行为测试另含 `apps/api/test/organization-licensing-race.test.ts`。完整路径清单可从本地集成基线运行 `git diff --name-status 42d1da6a8..HEAD` 获取。

[32 项行为核对与未验证事项](acceptance.md) · [按角色的使用方法及正式切换确认清单](operations.md) · [SQL 脚本、备份恢复与最小权限](../../scripts/licensing/README.md)


预览生成的两个网站临时构建目录由根 .gitignore 精确排除。正式门禁使用独立检出目录并依照现有锁文件离线安装，不会动到日常开发目录。


正式浏览器回归的旧模拟服务未提供授权上下文，合法机构页面和中性入口需要分别覆盖。检查范围含 tests/e2e/helpers/{user-web-next-browser,user-web-organization-fixture,website-role-fixture}.mjs，tests/e2e/user-web-next-{startup,public-institution,visitor-public,staff-workbench,staff-monthly-invite}.spec.mjs 以及 apps/admin-web/test/next-admin-shell-browser.mjs。另含 `apps/user-web/test/next-user-web-account-browser.mjs` 和 `tests/e2e/user-web-next-parent-staff-leave.spec.mjs`，以有授权的原机构检查访客入口、点击统一工作台后的实际家长归属和角色权限。另核对 `tests/e2e/user-web-next-{admin-staff-tasks,care-review-parent-confirmation,staff-daily}.spec.mjs` 的双端同机构配置与家长品牌入口。配对生产构建名称通过本来已有的 `scripts/local-release-preflight.mjs` 提供给管理浏览器，并在 `scripts/local-release-preflight.test.mjs` 校验。生产授权校验与旧业务断言均须保留。

正式浏览器回归在现有受邀账号直达业务页时触发了 Next 请求代理与 Node 24 原生 Request 的兼容性错误。本次修复写集为 `apps/user-web/src/app/organization/licensing-api.ts` 及 `tests/e2e/organization-licensing-web.test.mjs`。验证包含已登录账号的受保护读写、机构变更和失权情况。

在新机构的首页编辑器检测到历史同芯预设标题和照片选项。本次隔离修复写集为 `apps/api/src/modules/campus-content/{prisma-campus-gallery.service,prisma-campus-media.service}.ts`、`apps/api/src/nest/{campus-content.module,production-api-options}.ts`、`apps/api/test/prisma-campus-gallery.integration.test.ts`、`apps/admin-web/src/app/admin/content/gallery-panel.tsx`、`apps/admin-web/src/app/admin/home-content/home-content-panel.tsx` 及其近邻测试，管理端网页只转发已验证的预设许可字段，写集为 `packages/brand-assets/website-campus-content-proxy.ts` 及 `apps/admin-web/test/campus-content-proxy.test.mjs`。原同芯的受权预设和既有媒体记录须保留，新机构通过自己的校区素材配置。正式浏览器复用 `tests/e2e/helpers/organization-licensing-site.mjs` 的临时证书，由开发模式用例单独验证仅开发场景。四个新增授权测试通过 `apps/api/package.json` 的既有测试命令与 `scripts/local-release-api-tests.test.mjs` 纳入日常检查；真实库另外在明确指定的隔离环境逐项执行。

同一机构内从原任务页前往另一个路由时，核对挂起请求的原有断言。检查写集限 `apps/user-web/src/app/organization/context-panel.tsx` 和 `tests/e2e/user-web-next-admin-staff-tasks.spec.mjs`。同机构已经开始的读取可以结束传输，离开的页面不得采纳旧响应；真正切换机构时继续中止旧请求及拒绝旧操作。

真实月报回归需要区分机构成员权限被撤回与授权服务故障。写集限 `apps/admin-web/src/app/api/admin/[...path]/handler.ts` 以及 `apps/admin-web/test/monthly-feedback-invite-proxy.test.mjs`、月报端到端测试。真实双机构用例 `tests/e2e/organization-licensing-browser.spec.mjs` 补充换机构时正在读取的请求被取消及新机构的角色页面验证。明确的权限拒绝保持 403，服务不可用才输出故障状态。
