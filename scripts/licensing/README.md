# 多机构授权数据库操作

本目录用于核对旧机构、在已有账号上绑定平台所有者、写入经批准的初次正式授权，以及在独立本机 PostgreSQL 集群演练恢复。生产角色变更、正式机构身份、授权期限和功能需要负责人逐项指定。运行模板由承担对应权限的数据库管理员执行。

## 迁移与回填

1. 记录目标环境、库名、数据库角色、应用版本和不可用时段。准备可恢复的数据库备份、附件存储备份及所需的既有解密材料，在独立目标试恢复。进入已批准的短维护窗口，暂停旧程序的写入和任务消费，并保留拒绝机构业务的维护入口。
2. 使用 `psql -X -v ON_ERROR_STOP=1 -f scripts/licensing/preflight.sql`。输出包括重复机构 slug、同机构同用户多条当前成员、缺少角色及歧义的公开校区标识；异常键经过摘要处理。用既有受保护的数据归属资料核实对应行。每用户、每机构只可有一条未撤销的成员关系；已撤销历史记录及历史业务外键保留。对要切换的机构记录下述 `reconcile.sql` 结果及校验摘要。
3. 使用项目已批准的迁移机制应用 `202612100010_multi_org_licensing`。迁移在一个事务中扩展结构，每个已知机构获得一条未激活记录。已有账号、成员、校区、学生、账单及文件标识原样保留。使用 `runtime-grants.sql` 核对既有 API 数据库角色并授予需要的表和列操作。平台所有者绑定表仅会授予运行角色查询权。如果检测到公共权限、角色继承、表所有权或既存可写的所有者绑定权限，脚本会中止，需由数据库管理员审核实际角色。正式发布须使用应用角色验证读写与锁。
4. 通过 `bind-owner.sql` 将一个已存在的活动全局登录账号绑定为平台所有者。该操作不创建机构成员，所有者管理日常业务还需要单独的明确机构成员关系。旧活动成员角色为空时，可通过 `map-legacy-role.sql` 准确指定机构、成员、用户和经核实的角色，账号标识和已撤销历史保持原值。角色只接受 `INSTITUTION_ADMIN`、`STAFF`、`GUARDIAN`。归属未获证实的旧记录可通过前一步的异常键定位并留待确认。
5. 通过 `initial-grant.sql` 为确认为同芯的机构写入明确的 UTC 或带时区起止日期及功能集合。脚本检查所有者、原租户 UUID、原 slug、成员角色和授权世代；同一请求重复执行仅生效一次。已有商业授权通过正常签发、兑换与平台操作维护。再次运行核对，按已批准的角色回填差异核实成员表，其余业务范围、金额、文件和关系应一致。先验证旧网站入口和旧客户端接口，再开通第二家并分别检查两家业务。

以下模板使用 PowerShell 和 PostgreSQL 自带工具。会话通过数据库管理员既有的安全连接配置定位目标。替换占位符后，先核实 `current_database()`、`current_user`、`inet_server_addr()` 与 `inet_server_port()`。口令由现有安全凭据机制提供。

```powershell
psql -X -v ON_ERROR_STOP=1 -f scripts/licensing/preflight.sql
psql -X -qAt -v ON_ERROR_STOP=1 -v tenant_id="<已核实的机构UUID>" -f scripts/licensing/reconcile.sql
psql -X -v ON_ERROR_STOP=1 -v runtime_role="<既有API运行角色>" -f scripts/licensing/runtime-grants.sql
psql -X -v ON_ERROR_STOP=1 -v actor_id="<指定已有账号UUID>" -v request_id="<本次绑定请求UUID>" -f scripts/licensing/bind-owner.sql
psql -X -v ON_ERROR_STOP=1 -v tenant_id="<机构UUID>" -v membership_id="<原成员UUID>" -v user_id="<对应的原账号UUID>" -v owner_id="<指定所有者UUID>" -v verified_role="<已核实角色>" -v request_id="<本次映射请求UUID>" -f scripts/licensing/map-legacy-role.sql
psql -X -v ON_ERROR_STOP=1 -v tenant_id="<机构UUID>" -v expected_slug="<原机构slug>" -v owner_id="<指定所有者UUID>" -v request_id="<本次授权请求UUID>" -v starts_at="<已批准开始时间，含时区>" -v ends_at="<已批准到期时间，含时区>" -v features="<已批准英文功能代码，逗号分隔>" -f scripts/licensing/initial-grant.sql
psql -X -v ON_ERROR_STOP=1 -v tenant_id="<原机构UUID>" -v public_ref="<原公开校区标识>" -v owner_id="<指定所有者UUID>" -f scripts/licensing/cutover-check.sql
```

`reconcile.sql` 在同一个只读快照中按表核对本机构的记录数量、包含标识与关联的内容摘要，以及每币种费用金额。它仅输出汇总信息。大库应在经过恢复的独立快照内运行；与源库比较时要采用相同数据时点。

## 合成备份与回退演练

先编译 `apps/api`。准备仅监听 `127.0.0.1` 的全新专用 PostgreSQL 集群，在其中创建空的 `licensing_synthetic` 数据库。演练脚本要求该库有下列标识，并使用传入的测试数据库连接。每次创建三个新的随机命名数据库及独立证据目录。程序在本机生成模拟账号、口令和媒体加密材料，输出只包含核对结果。请预留保存测试库和两份自定义格式备份的空间。

```sql
COMMENT ON DATABASE licensing_synthetic IS 'SYNTHETIC_ONLY: dedicated licensing rehearsal';
```

```powershell
$env:PGHOST = '127.0.0.1'
$env:PGPORT = '<新建专用集群端口>'
$env:PGUSER = '<专用测试角色>'
$env:PGDATABASE = 'licensing_synthetic'
node scripts/licensing/rehearse.mjs --synthetic-rehearsal --pg-bin "<PostgreSQL的bin目录>" --api-output "apps/api/dist" --output "<本机专用证据目录>" --runtime-role "<既有的专用测试应用角色>"
```

程序运行过往迁移，写入两种历史成员关系、学生、账单、账本以及加密的模拟草稿图片和文件引用。它备份单机构数据，执行新迁移并开通第二家，再备份双机构数据。两份备份分别恢复到全新的目的库，核对所有旧业务摘要、原公开入口、文件解密、跨机构拒绝及暂停状态。结果见新证据目录中的 `result.json`，恢复后的旧数据库维持未激活的隔离状态。

正式回退应先关闭受保护业务入口与写入，在新数据库恢复候选备份并核对。如果系统已经产生第二家机构或新业务写入，使用可保留当时全部机构的备份、变更归档及支持机构隔离的应用版本，在维护状态下核对后切换。原单机构备份适合回溯核查；各机构产生的新数据须单独保留并核实。旧程序缺少机构授权守卫时，维持拒绝访问的维护页直至恢复受保护的应用。修复单个客户数据优先在隔离副本中核对并制定定向方案。`pg_restore --clean`、清库或把旧快照覆盖到共享生产库均不在这些操作模板内。

## 运行约定

正式切换的最后一条检查使用既有 API 运行角色执行，同时核实所有者、旧机构的唯一活动公开校区、明确批准过的初始授权，以及当前有效期与基础功能。演练将开通前、开通后、错误校区、两种备份恢复后的检查结果逐项记录在 `result.json.cutoverChecks`。

- 数据库存储 UTC 时刻，守卫与授权事务使用数据库可信时钟。校验区间为开始时刻包含、到期时刻不包含，宽限期为零。业务请求直接查库；暂停、撤销与兑换按机构行互斥，关键业务事务可持共享锁并在提交前复核。
- 一次性凭证使用 20 个密码学随机字节，商业码与邀请使用不同前缀。支持忽略大小写、连字符和首尾空白。持久存储仅含 SHA-256 摘要和末六位。签发重试只返回记录标识，丢失明码后由平台作废并重发。邀请默认 48 小时，可显式指定 7 天内的截止，接受首位管理员后其余未使用的初始邀请自动作废。
- 续期保留当前功能。首版 `core` 必选，`fees` 为收费，`attendance` 为老师上下班考勤。员工席位额度暂未开放。`LICENSING_SUPPORT_CONTACT` 提供管理员看到的产品方联系信息。`LICENSING_PUBLIC_BRAND_ASSETS` 可配置由运营事先审核的同源 `/assets/` 图片路径，逗号分隔。手机号只有机构明确写入公开品牌电话时才出现在公开机构入口。
- 一份码可签发 1 至 36,500 个完整日，每日按 24 小时计算。界面快捷期限和正式机构的最终购买时长由平台所有者选择。
- 授权数据库测试使用 `LICENSING_TEST_DATABASE_URL` 指向 `127.0.0.1/licensing_synthetic…`；可再提供指向同一临时库的 `LICENSING_TEST_RUNTIME_DATABASE_URL` 验证受限运行角色。用 `node --test apps/api/dist/test/organization-licensing.test.js` 执行。运行角色由专用集群的数据库管理员建立，再套用本目录的 `runtime-grants.sql`。审计和重试记录含账号标识，应按现有后台数据保护规则访问。
