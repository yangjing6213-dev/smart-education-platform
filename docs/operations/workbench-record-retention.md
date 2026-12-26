# 工作记录到期清理

每天北京时间 03:30 按办结时间计算期限。已办结的日常记录保留六个自然月，缴费单与账目保留一年。缴费单必须已经办结、没有未结余额，最后一笔账目和确认也必须满一年。班级作业和成长轨迹以业务日期、发布或最近修改三者中最晚的时间计算。到期比较使用北京时间的自然月，月底按目标月份的最后一天计算。

清理会保留账号、班级、在用的监护关系、联系资料、配置、有效授权、未办结的申请、仍在展示的资料，以及其他保留记录需要的附件。仍有家长需要确认的通知和健康消息会保留。确认按当前校区、接收人和消息版本核对。对于缺少历史收件人快照、且没有本版确认的已发布通知，继续保留至机构撤下或有足够的办结记录。最近才有回复、收悉或交易的旧记录随其记录明细一并保留。已撤下的活动和轮播满半年后可清理旧快照，仍被其他内容使用的图片继续保留。已有积分先按最后一次更正累计到孩子的期初积分，再移除到期明细，积分榜和可兑换余额继续按累计值计算。用于确认账号权限、服务许可及当前设置的凭据和安全记录依原业务规则管理。

## 部署与预览

在既有 PostgreSQL 环境应用 `202612260003_workbench_retention` 和 `workbench-record-retention-privileges.sql`。日常应用账号只需查询期初积分与积分视图的权限。将同一发布包内的下列文件以管理员所有、普通用户只读的方式安装到既有数据库主机。

| 仓库文件 | 安装位置 |
| --- | --- |
| `scripts/maintenance/run-workbench-record-retention.py` | `/opt/enhe-workbench-maintenance/run-workbench-record-retention.py` |
| `scripts/maintenance/workbench-record-retention.sql` | `/opt/enhe-workbench-maintenance/workbench-record-retention.sql` |
| `docs/operations/student-care-record-retention.service` | `/etc/systemd/system/student-care-record-retention.service` |
| `docs/operations/student-care-record-retention.timer` | `/etc/systemd/system/student-care-record-retention.timer` |

先运行预览。脚本检查容器、镜像和数据卷，使用容器内现有凭据。只输出表名及符合条件的行数，预览结束时事务回滚。

```sh
/usr/bin/python3 -I /opt/enhe-workbench-maintenance/run-workbench-record-retention.py
```

在负责人批准生产清理范围、核对预览并验证原有备份可恢复后，启用定时器。首次启用持久定时器可能补跑当日任务。服务以单次事务清理，遇到业务写入占用、并行清理或数据依赖异常时整体回滚。日志仅含数量和结果。

```sh
systemctl daemon-reload
systemctl enable --now student-care-record-retention.timer
systemctl list-timers student-care-record-retention.timer
journalctl -u student-care-record-retention.service
```

如需暂停后续清理，执行 `systemctl disable --now student-care-record-retention.timer`。已经提交的历史删除只能通过相应备份恢复。服务调整、预览和实执行均需使用已经核对的发布目标。
