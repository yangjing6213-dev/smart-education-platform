# 同芯学园多机构授权实施记录

## 三阶段

1. 核实现状、业务归属、分支与授权。网站和小程序在同一 Git 仓库但各有 12 月 10 日的稳定提交，二者共祖 51710a760。独立本地集成基线 42d1da6a8，正式小程序工程逐文件沿用 1.0.12，网站共享类型已含相同五个小程序契约。本地根工作区存在历史未提交内容，保留原现场。
2. 在独立工作区实现与验证。既有 PostgreSQL 的 tenants.id 为组织标识，memberships 表达机构身份，campuses 使用 (tenant_id,id) 主键。users 和 invite_auth_accounts 是全局账号，invite_auth_sessions 为会话。保留账号与原业务标识。只有显式绑定的平台所有者有授权操作权。Nest 校验、Next 网站、Taro 小程序共用一个后端；真实环境凭据、机构数据和线上收款均不用于测试。
3. 用新建的本机隔离数据库做两个机构的授权、并发、原业务范围、备份和恢复核对，分别记录网站、微信工具和真机结果。生产迁移、权限变更、商业初值根据具体清单申请。

## 本地写集

集成范围包含 apps/api/src/nest/{api.module.ts,api-tokens.ts,api-app.ts,production-api-options.ts,public-campus-scope.ts,identity.controller.ts,invite-auth.service.ts,prisma-invite-account.store.ts,licensing.module.ts,licensing-guard.ts}、apps/api/src/modules/licensing/{store.ts,types.ts}、apps/api/prisma/schema.prisma、apps/api/prisma/migrations/202612100010_multi_org_licensing/migration.sql、apps/api/test/{organization-licensing,organization-licensing-http}.test.ts、scripts/licensing、docs/multi-org-licensing/implementation.md 及两个活动计划索引。网页与小程序分别在独立工作区先列具体客户端文件，再落代码。实际差异在验收后核对。

## 接口约定

JSON 成功响应为 `{data:...}`，错误为 `{error:{code,message}}`。后端既有 API 根下相对路径，无新域名。选择头 `x-organization-selection` 只接受经当前登录账号验证的机构 UUID；公开入口按 slug 定位，校区继续使用既有 public_ref。授权使用时钟为服务器 UTC，在界面显示北京时间。

- GET /licensing/context → {owner, organizations:[{id,slug,name,role,publicRef}], selectedId}。POST /licensing/select {organizationId}。GET /licensing/public/:slug → {id,slug,name,publicRef,available,brand}。
- GET /licensing/status → {organizationId,name,status,plan,features,startsAt,endsAt,remainingDays,contact,brand}；GET /licensing/history → 事件数组。POST /licensing/redeem {code,requestId}。POST /licensing/invites/accept {token,requestId} 使用已有登录；新用户可附 username,password,displayName 在受限邀请内注册。
- GET /licensing/owner/organizations?q= → 机构数组，POST 同一路径 {name,slug,contact,requestId}；GET /licensing/owner/organizations/:id → 授权及品牌详情。POST 后缀 /invites {requestId}，POST /invites/:inviteId/void {requestId}。一次性返回 {token,id}；邀请由用户自行传达。
- 平台机构路径后缀 /codes GET → 码数组，POST {kind,days,redeemBy,features,requestId} → {code,id}；POST /codes/:codeId/void {requestId}；POST /state {action,reason,requestId,features?}，GET /history。POST /licensing/brand {name?,logo?,color?,phone?,address?,hero?,shareText?}。品牌资源只接纳已获准公开资源。
- 机构状态 UNACTIVATED/ACTIVE/EXPIRED/SUSPENDED/REVOKED；kind ACTIVATE/RENEW；动作 SUSPEND/RESUME/REVOKE/REAUTHORIZE/CONFIGURE；标准套餐按现有功能分 core,fees,attendance；可选额度首版须以所有成员增长入口能有效执行为准，否则不展示。代码与数据库对齐后的字段、路径和权限将在此更新。网页写集（web 独立工作区）：apps/user-web/src/app/organization/{licensing-api.ts,licensing-client.ts,context-panel.tsx,workbench-access.tsx,organization.module.css}，apps/user-web/src/app/web/{organizations,organization-invite}/page.page.tsx、web/organization-invite/invite-form.tsx、org/[[...slug]]/page.page.tsx，apps/admin-web/src/app/admin/{owner,licensing}/page.page.tsx、admin/owner/owner-panel.tsx、admin/licensing/license-panel.tsx，两个前端 BFF handler、网站登录、website-session、admin-shell 与工作台/老师/家长 layout，tests/e2e/{organization-licensing-web.test.mjs,organization-licensing-browser.spec.mjs}。
网页共享透传另含 packages/contracts/src/website-campus.ts、packages/brand-assets/website-campus-proxy.ts、apps/user-web/src/local-synthetic/invite-session.ts。API 集成补充 apps/api/src/nest/licensed-database.ts、apps/api/src/modules/directory/prisma-campus-directory.ts 及账号会话读写相关测试。
追加写集：apps/api/src/generated/prisma（仓库已跟踪，由现有 schema 生成器产生）、apps/api/src/nest/prisma-managed-account-editor.ts（校区调动与成员唯一约束）、scripts/web-campus-gateway.mjs、docs/operations/trial-web-backend.nginx.conf 和相应网关回归；本地验证报告位于本记录同目录。
网页补充 web/visitor/site-header.tsx、web/account/page.page.tsx、原 Model Providers 的机构白名单转发校验；机构独立路由落在 /web/org/{slug}，复用既有网关。后端保留旧平台运营角色的锚点限制，涉及 platform-operations.module.ts 和 prisma-platform-operations.service.ts。
文件读取凭证的过期上限同步到 FileService（apps/api/src/modules/files/file.service.ts），原受保护读取路径保留。网关用 scripts/web-campus-gateway.test.mjs 验证原有私网转发和新机构头。
联调用例和本机入口：apps/api/test/organization-licensing-fixture.ts、scripts/licensing/local-preview.mjs。仅限单独建立的合成数据库与环回监听，登录资料不写入仓库。小程序网关模板 docs/operations/trial-mini-api.nginx.conf 随同校验。
补充切换保护与验证写集：apps/api/src/nest/{licensing-cutover,wechat-organization-code}.ts、apps/api/test/licensing-entry-and-cutover.test.ts、scripts/licensing/cutover-check.sql、运维说明及验收索引。旧 /、/home 与 visitor 的入口页和布局仅在后端明确匹配原机构时加载旧内容，网站 proxy 负责显式机构参数的分流。
真实 PostgreSQL 回归发现，统计、操作审计和员工资质三个既有只读事务会与写入前的行锁冲突。修正在 apps/api/src/modules/{statistics/prisma-campus-statistics.service,audit/prisma-operation-audit.service,staff-credentials/prisma-staff-credentials.service}.ts 复用同一只读快照入口，保留 PostgreSQL 只读限制并在返回前重新验证。
小程序网关的生产差异合并工具与检查位于 scripts/licensing/mini-gateway.mjs 和 scripts/licensing/mini-gateway.test.mjs，仅修改现有规则副本，保留已部署业务路由。
验收入口复用 tests/e2e/helpers/organization-licensing-site.mjs 与 scripts/licensing/local-web-preview.mjs，允许用浏览器在隔离的模拟环境体验同一生产构建。正式操作说明及32项验收对照记录在同目录。
