# 同芯学园微信小程序逐项全流程验收

2026-12-02，北京时间。当前软件业务验收 PASS（微信开发者工具）；手机摄像头和微信文件选择 NOT_RUN，已准备专用真机调试二维码，等待负责人手机扫码。整体真机验收尚未闭合。

修复候选：`1bac5df5061bbdeef1ad72f9b93aeca7a24c2e14186d96eb03c6c67cacb1e6d4`，42页面、176个产物文件，AppID `wxd504f4d0eba35411`。版本号与微信审核状态另行记录，本报告不把本地包当作线上版本。

## 实际验证方式

在官方微信开发者工具中通过输入、按钮、Picker、Checkbox等真实界面事件操作，连接同一隔离Nest/Prisma/PostgreSQL数据库。网页审批由已部署同源Linux双站封包连接该数据库执行。仅临时替换网络传输和测试存储以指向合成环境，不返回预制业务成功数据。扫码结果和聊天文件选择在开发者工具中使用受控合成输入；真实二维码像素和实际PNG字节已分别经解码验证。

未使用生产数据库、真实儿童或家庭资料；现网业务写入0。由同一代理执行及单独一轮复查，不称独立第三方验收。

先在6b8ec99f候选完成业务链；最后发现跨上下文文件缓冲区问题后构建1bac5df5，两包只改变common.js。最终包已重新检查42个页面、全部5校区切换/调岗、角色拒绝、各修复路径、新合成孩子完整到离校链、二维码解码、PNG解码与撤回。保留前版业务证据并明确候选关联，不声称所有历史场景都重新创建了一遍。

## 修复并复验的产品问题

| 编号 | 实际问题 | 修复及复验 |
|---|---|---|
| MINI-01 | 零来源月报显示可提交，服务器409 | 显示前置说明并禁用、处理函数也拦截；零请求及补来源后可提交均通过 |
| MINI-02 | 审计页已展示账号安全事件但页尾说不包含 | 文案与真实范围一致，保留无历史校区限制；原生复验通过 |
| MINI-03 | 凭证接口200，但小程序仍按旧两字段解析，二维码不出现 | 严格核对四字段及当前授权ID/版本；二维码、老师离校、唯一回执、重复409和真实画布解码通过 |
| MINI-04 | 实际提示层0–3，按钮显示1–4 | 统一0–3；最后候选实际逐层到完成读回通过 |
| MINI-05 | wx文件读取的跨上下文ArrayBuffer被instanceof误拒绝 | 使用原生byteLength getter校验真实缓冲区及尺寸；伪造对象拒绝、真实PNG上传/发布/原生解码/撤回404通过 |

## 42页面逐项结果

| 页面 | 实际覆盖 | 结果 |
|---|---|---|
| 首页、轮播、菜单（`pages/visitor/home/index`） | 自动轮播/标题、暂停恢复、原生LOGO解码、真实导航 | PASS |
| 学园介绍（`pages/visitor/institution/index`） | 内容加载与站内导航 | PASS |
| 教师团队（`pages/visitor/teachers/index`） | 新增/编辑/公开/撤下、真实PNG上传和原生解码、旧链接404 | PASS |
| 预约咨询（`pages/visitor/contact/index`） | 授权开关、空输入拒绝、提交、管理站收件读回 | PASS |
| 家校共育（`pages/visitor/home-school/index`） | 公开说明与入口，不把示例当真实消息 | PASS |
| 服务方向（`pages/visitor/day-flow/index`） | 公开内容与导航 | PASS |
| 活动列表（`pages/visitor/activities/index`） | 已发布可见、日期空态、清筛选、进入详情 | PASS |
| 活动详情（`pages/visitor/activity-detail/index`） | 实际发布活动详情与返回 | PASS |
| 餐食安排（`pages/visitor/meals/index`） | 网页草稿不公开/发布后原生读回/日期切换/下架隐藏，校区隔离 | PASS |
| 受邀登录（`pages/auth/login/index`） | 三角色登录/退出、错误角色与匿名拒绝、新账号登录、旧凭据失效 | PASS |
| 我的账号（`pages/account/index`） | 家长更名、老师更名审核、改用户名/密码、全设备退出、五校区切换 | PASS |
| 家长首页（`pages/parent/home/index`） | 已批准孩子、设置保存、联系意向立即成功与刷新、限定人工发布摘要 | PASS |
| 我的评价（`pages/parent/reviews/index`） | 提交、管理员审核不展示/展示、家长撤回后公开消失 | PASS |
| 教师和评价管理（`pages/admin/community/index`） | 教师保存/公开/撤下、评价审核、文件上传、管理导航 | PASS |
| 管理与复核（`pages/admin/operations/index`） | 三用途授权留存复核、隐私受理反馈、老师支持材料/人工复核/招聘、独立平台支持事项 | PASS |
| 班级清单（`pages/admin/classes/index`） | 创建、修改显示名、人数与名单联动、切校区 | PASS |
| 校区人员与账号（`pages/admin/campus-people/index`） | 新增/编辑/退园/恢复、转班独立审批、三角色账号创建、老师调岗跨端失效 | PASS |
| 班级学生名单（`pages/staff/students/index`） | 负责班级范围、转班后消失、到校登记、离校后不可重复到校、调岗新范围 | PASS |
| 站内通知（`pages/parent/notices/index`） | 独立审核和发布、家长已读/确认、刷新、撤回隐藏 | PASS |
| 费用记录（`pages/parent/fees/index`） | 网页0元保存、原生读回、撤回隐藏 | PASS |
| 孩子个人月报（`pages/parent/child-monthly/index`） | 负责人审核与单独发布、家长确认、来源变化重审后新回执 | PASS |
| 学习与监督（`pages/parent/learning/index`） | 固定练习、0至3层提示、巩固、完成读回、撤回后原会话不可继续 | PASS |
| 绑定与用途授权（`pages/parent/binding/index`） | 申请/审核/解除/重新申请、三用途独立授权撤回、留存说明仅本人 | PASS |
| 隐私申请（`pages/parent/privacy/index`） | 删除申请受理/反馈并明确未删除、复制申请撤回、业务记录保持 | PASS |
| 接送授权与记录（`pages/parent/pickup/index`） | 授权草稿/启用/签发、真实画布解码、老师核验离校、家长唯一回执 | PASS |
| 成长记录（`pages/parent/care-record/index`） | 用途授权后可见、打开标记已读/知悉、撤回隐藏、重新发布需新回执 | PASS |
| 请假申请（`pages/parent/leave/index`） | 提交/退回/修改重提/老师批准/家长确认；已确认记录无撤回入口 | PASS |
| 健康消息（`pages/parent/health-notices/index`） | 有效健康授权、审核与单独发布、已读知悉、撤回隐藏 | PASS |
| 老师工作台（`pages/staff/workbench/index`） | 岗位能力一致的入口、正常老师和健康作者入口、无班级反例 | PASS |
| 学习跟进与复核（`pages/staff/learning/index`） | 班级联系意向和教学摘要、老师人工发布、家长限定摘要 | PASS |
| 物资申请（`pages/staff/supplies/index`） | 草稿/修改/提交/退回重提/可领/本人领取/刷新、缺货与取消、非法数量 | PASS |
| 物资审核（`pages/admin/supplies/index`） | 退回、确认可领、缺货、老师领取回读 | PASS |
| 运营统计（`pages/admin/statistics/index`） | 日期/班级筛选、非零四类合计、空态、刷新稳定与同API一致 | PASS |
| 老师资格证照（`pages/admin/staff-credentials/index`） | 登记/修改/历史版本、到期信息、角色拒绝 | PASS |
| 审计日志（`pages/admin/audit/index`） | 真实账号事件、翻页、非法日期不请求、断网中文提示与刷新恢复、页尾真实边界 | PASS |
| 接送核验与异常（`pages/staff/pickup/index`） | 扫码结果进表单、查询、三项核对、确认离校、凭证重放409、异常登记/重复409/网站跟进结案/原生回读 | PASS |
| 成长记录填写（`pages/staff/care-record/index`） | 草稿提交、网页退回、原生修改重提、网页审核/发布、家长知悉 | PASS |
| 工作日报（`pages/staff/daily-report/index`） | 草稿/修改/提交/退回/重提/确认/原生读回、来源变化需重审 | PASS |
| 班级月度总结（`pages/staff/monthly/index`） | 草稿/修改/提交/负责人确认/内部发布、来源变化重审，家长不开放内部总结 | PASS |
| 孩子个人月报填写（`pages/staff/child-monthly/index`） | 无来源禁交、有来源草稿/修改/提交、退回重提、审核单独发布 | PASS |
| 请假审核（`pages/staff/leave/index`） | 仅负责班级、退回及批准、家长回读和确认 | PASS |
| 健康事项上报（`pages/staff/health-report/index`） | 专用被授权作者草稿/提交，另一审核人确认/发布，家长知悉；普通岗位不额外补权 | PASS |

完整用例编号及原始证据见 [验收矩阵](acceptance-matrix.json)、[最后候选原生记录](native-progress-v3.json) 和 [前候选完整业务记录](native-progress-final.json)。

## 检查和证据

- 自动回归：284/284通过，无跳过；TypeScript检查exit 0，Taro构建exit 0。
- 15项本地发布门禁：12项API/双站源码、依赖及既有证据哈希重新核对后复用，3项小程序重新执行；见 [门禁回执](gates-v3.json)。
- [同包运行证明](runtime-attestation.json)、[源码输入哈希](source-inputs-v3.json)、[完整包清单](artifact-v3.json)、[两包差异](artifact-v3-delta.json)。
- [真实二维码画布解码](native-qr-decoding.json)：222×222，解码值等于真实签发值；凭证和像素未存盘。
- [PNG真实字节及原生解码](native-photo-decoding.json)：image/png、70字节、1×1，旧 instanceof=false但真实缓冲区成立；公开撤回404。此证据使用临时原生文件解码，未把合成图片网址伪装成公网已加载成功。
- [LOGO原生解码](brand-logo-native-decode.json)：766×226 PNG。
- [非零统计及班级口径](native-statistics-nonzero.json)、[原餐单校区诊断](meal-scope-probe.json)。

原始记录中的定位、采样时序和夹具校区不一致错误均保留，没有改成产品成功：B01定位到旧解除关系卡、V03单点轮播采样、K02最初硬件stub未返回Promise、K04未重选必填项、D01选到授权开关、U03夹具字段student误用id、V3-V01网站仍在滨海而公开引用为四小、媒体解码最初未限定目标卡。分别通过正确定位/明确校区/实际读回或复跑关闭；这些不计入5个产品缺陷。

## 尚未完成的边界

- 手机摄像头扫码、手机微信聊天文件选择、不同手机系统的实际表现尚未通过；正在等待专用调试项目扫码，不能将模拟器当真机。
- 固定题练习使用合成规则，不调用真实或付费模型；模型供应商配置、长内容资源编辑等网站专属工作不伪称存在小程序页面。
- 当前审核中的1.0.6和线上1.0.5为负责人最后提供的状态，本轮不据此撤回、覆盖或发布审核版本。新修复包的推送/上传回执须另行核实。
- 测试数据和会话将在真机补验完成或明确不测后清理；合成业务历史保留。

验收矩阵SHA-256：`cd4497acb523de0ee3e0d77b7825affaa0293dbe4ac029a56ead1983439fab92`。
