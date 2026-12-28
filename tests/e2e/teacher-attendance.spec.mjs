/* global process, URL, fetch */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import test from "node:test";
import { startRoleSites } from "./helpers/website-role-fixture.mjs";
import { browserApiModuleUrl, resolveReleaseBrowserPaths } from "./helpers/release-browser-paths.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const builds = process.env.TASK20_BROWSER_ARTIFACT_ROOT ? resolveReleaseBrowserPaths(root) : undefined;
const database = process.env.TEST_TEACHER_ATTENDANCE_DATABASE_URL;
const dayAt = (date) => new Date(date.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
test(
  "a teacher clocks in through the browser, reads the mobile entry and sees the manager's correction",
  { skip: !database, timeout: 180000 },
  async (t) => {
    const url = new URL(database);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.port, "56549");
    assert.equal(url.pathname, "/teacher_attendance_test");
    const { PrismaPg } = createRequire(resolve(root, "apps/api/package.json"))(
      "@prisma/adapter-pg",
    );
    const { PrismaClient } = await import(browserApiModuleUrl(root, "generated/prisma/client.js"));
    const { TeacherAttendanceService } =
      await import(browserApiModuleUrl(root, "modules/teacher-attendance/service.js"));
    const { createApiApp } = await import(browserApiModuleUrl(root, "nest/api-app.js"));
    const { createInvitePasswordHash } =
      await import(browserApiModuleUrl(root, "nest/invite-auth.service.js"));
    const { managedAccountCapabilities } =
      await import(browserApiModuleUrl(root, "nest/invite-account.store.js"));
    const { chromium } = createRequire(resolve(root, "apps/admin-web/package.json"))("playwright");
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: database }) });
    t.after(() => db.$disconnect());
    const tenant = randomUUID(),
      campus = randomUUID(),
      staff = randomUUID(),
      manager = randomUUID();
    const a = randomUUID(),
      b = randomUUID(),
      now = new Date(),
      today = dayAt(now),
      yesterday = dayAt(new Date(now.getTime() - 86400000));
    const old = new Date(now.getTime() - 4 * 86400000);
    await db.tenant.create({
      data: { id: tenant, slug: "qa-" + tenant, name: "模拟考勤机构", status: "ACTIVE" },
    });
    await db.campus.create({
      data: { tenantId: tenant, id: campus, name: "模拟考勤校区", status: "ACTIVE" },
    });
    await db.user.createMany({ data: [staff, manager].map((id) => ({ id, status: "ACTIVE" })) });
    await db.membership.createMany({
      data: [
        [a, staff, "STAFF"],
        [b, manager, "INSTITUTION_ADMIN"],
      ].map(([id, userId, role]) => ({
        id,
        userId,
        tenantId: tenant,
        role,
        status: "ACTIVE",
        createdAt: old,
      })),
    });
    await db.membershipCampus.createMany({
      data: [a, b].map((membershipId) => ({
        tenantId: tenant,
        membershipId,
        campusId: campus,
        createdAt: old,
      })),
    });
    let configuring = true;
    const service = new TeacherAttendanceService(db, () => (configuring ? old : new Date()));
    const adminScope = { tenant, campus, actor: manager, manager: true };
    await service.write(adminScope, "rules", {
      point_name: "模拟中心点",
      effective_date: yesterday,
      radius_m: 100,
      latitude: 0,
      longitude: 0,
      accuracy: 10,
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      slots: ["AM_IN", "AM_OUT", "PM_IN", "PM_OUT"].map((slot, i) => ({
        slot,
        enabled: i === 0,
        target: "23:59",
        open: "00:00",
        close: "23:59",
        grace: 0,
      })),
    });
    await service.write(adminScope, "enroll", { teacher_id: staff, start_date: yesterday });
    configuring = false;
    const password = "Synthetic12345";
    const hash = await createInvitePasswordHash(password);
    const actors = [
      [staff, "teacher.qa", "STAFF"],
      [manager, "admin.qa", "INSTITUTION_ADMIN"],
    ];
    await db.organizationLicense.create({
      data: { tenantId: tenant, features: ["core", "fees", "attendance"],
        startsAt: new Date(Date.now() - 60_000), endsAt: new Date(Date.now() + 3_600_000) },
    });
    const { createProductionApiOptions } = await import(browserApiModuleUrl(root, "nest/production-api-options.js"));
    const accounts = actors.map(([id, username, role]) => ({
      username,
      password_hash: hash,
      identity: { actor_id: id, display_name: "模拟" + role },
      memberships: [
        {
          tenant_id: tenant,
          campus_ids: [campus],
          status: "ACTIVE",
          capabilities: managedAccountCapabilities(role),
        },
      ],
    }));
    const app = await createApiApp({ ...createProductionApiOptions(db, accounts), teacherAttendance: service });
    await app.listen(0, "127.0.0.1");
    t.after(() => app.close());
    const api = "http://127.0.0.1:" + app.getHttpServer().address().port;
    const site = await startRoleSites(t, api, {
      root,
      run: builds?.artifactRoot ?? resolve(root, "artifacts/rc-a1652/run"),
      ...(builds ? {adminTsconfig: "next.tsconfig.json"} : {}),
      distDirs: {
        user: process.env.TASK20_NEXT_DIST_DIR ?? ".next-attendance",
        admin: process.env.TASK20_NEXT_ADMIN_DIST_DIR ?? ".next-attendance",
      },
    });
    const browser = await chromium.launch({
      headless: true,
      executablePath: process.env.USER_WEB_BROWSER,
    });
    t.after(() => browser.close());
    const tc = await browser.newContext({
      permissions: ["geolocation"],
      geolocation: { latitude: 0, longitude: 0.0012, accuracy: 10 },
      viewport: { width: 390, height: 844 },
    });
    const ac = await browser.newContext();
    const teacher = await tc.newPage(),
      admin = await ac.newPage();
    for (const [p, user] of [
      [teacher, "teacher.qa"],
      [admin, "admin.qa"],
    ]) {
      p.setDefaultTimeout(15000);
      await p.goto(site + "/web/login");
      await p.getByLabel("账号", { exact: true }).fill(user);
      await p.getByLabel("密码", { exact: true }).fill(password);
      const keepLogin = p.getByRole("checkbox", { name: "在此设备保持登录" });
      assert.equal(await keepLogin.isChecked(), false);
      if (user === "teacher.qa") await keepLogin.check();
      await p.locator("[data-invite-submit]").click();
      await p.locator("[data-invite-state=READY]").waitFor();
      const sessionCookie = (await p.context().cookies()).find((item) => item.name === "student_care_session");
      assert.equal(sessionCookie.httpOnly, true);
      assert.equal(sessionCookie.expires > 0, user === "teacher.qa");
    }
    await teacher.goto(site + "/web/staff/attendance");
    await teacher.getByText(/核对是否在校区 100 米内/).waitFor();
    const correction = teacher.getByRole("button", { name: "申请补卡", exact: true });
    const pending = teacher.getByRole("listitem").filter({ hasText: "待打" });
    assert.ok(await pending.count() > 0);
    assert.equal(await correction.count(), 0);
    await teacher.getByRole("button", { name: "上午上班打卡" }).click();
    await teacher.getByRole("alert").filter({ hasText: "超出校区 100 米打卡范围" }).waitFor();
    assert.equal(await correction.count(), 1);
    assert.equal(await pending.getByRole("button", { name: "申请补卡" }).count(), 0);
    await tc.setGeolocation({ latitude: 0, longitude: 0, accuracy: 86 });
    await teacher.getByRole("button", { name: "上午上班打卡" }).click();
    await teacher.getByRole("alert").filter({ hasText: "精度约 86 米" }).waitFor();
    assert.equal(await correction.count(), 1);
    await tc.setGeolocation({ latitude: 0, longitude: 0, accuracy: 10 });
    await teacher.getByRole("button", { name: "上午上班打卡" }).click();
    await teacher.getByText("本时段已打卡。", { exact: true }).waitFor();
    await teacher.getByRole("button", { name: "申请纠错", exact: true }).waitFor();
    assert.equal(await correction.count(), 0);
    const login = await fetch(api + "/identity/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "teacher.qa", password }),
    });
    assert.ok(login.ok);
    const token = (await login.json()).data.access_token;
    assert.ok(token);
    const mobileHeaders = { authorization: "Bearer " + token };
    const mobileRead = () =>
      fetch(api + "/staff/teacher-attendance?month=" + today.slice(0, 7), {
        headers: mobileHeaders,
      });
    let result = await mobileRead();
    assert.equal(result.status, 200);
    assert.equal((await result.json()).data.summary.onsite_days, 1);
    const repeated = await fetch(api + "/staff/teacher-attendance/punch", {
      method: "POST",
      headers: { ...mobileHeaders, "content-type": "application/json" },
      body: JSON.stringify({
        date: today,
        slot: "AM_IN",
        source: "MINI",
        latitude: 0,
        longitude: 0,
        accuracy: 10,
        located_at: new Date().toISOString(),
      }),
    });
    assert.ok(repeated.ok);
    await teacher.getByRole("button", { name: "我的记录" }).click();
    const normalDay = teacher.getByRole("button", { name: today + " 正常", exact: true });
    await normalDay.waitFor({ timeout: 5000 });
    const calendar = teacher.getByRole("region", { name: "考勤日历" });
    assert.equal(await calendar.evaluate((el) => el.scrollWidth <= el.clientWidth), true);
    await teacher.getByLabel("月份").fill(yesterday.slice(0, 7));
    const missedDay = teacher.getByRole("button", { name: yesterday + " 异常", exact: true });
    await missedDay.click();
    const details = teacher.getByRole("region", { name: "班次明细" });
    await details.getByRole("button", { name: "申请补卡" }).click();
    await teacher.getByLabel("实际打卡时间").fill("08:30");
    await teacher.getByLabel("申请原因").fill("合成班次交接时间已核对");
    await teacher.getByRole("button", { name: "提交申请", exact: true }).click();
    await teacher.getByText("补卡申请已提交。", { exact: true }).waitFor();
    await admin.goto(site + "/admin/teacher-attendance");
    await admin.getByRole("button", { name: "异常审核" }).click();
    await admin.locator("input[type=month]").fill(yesterday.slice(0, 7));
    await admin.getByLabel("处理原因").fill("已核对合成班次");
    await admin.getByRole("button", { name: "通过申请" }).click();
    await admin.getByText("复核结果已保存，月报已更新。").waitFor();
    await teacher.getByRole("button", { name: "刷新", exact: true }).click();
    await teacher.getByText("处理意见：已核对合成班次").waitFor();
    result = await fetch(api + "/staff/teacher-attendance?month=" + yesterday.slice(0, 7), {
      headers: mobileHeaders,
    });
    assert.equal((await result.json()).data.summary.manual_count, 1);
    await teacher.getByRole("button", { name: "我的请假", exact: true }).click();
    const tomorrow = dayAt(new Date(now.getTime() + 86400000));
    await teacher.getByLabel("开始时间", { exact: true }).fill(tomorrow + "T10:20");
    await teacher.getByLabel("结束时间", { exact: true }).fill(tomorrow + "T12:30");
    await teacher.getByLabel("请假事由", { exact: true }).fill("模拟老师事假");
    const leaveForm = teacher.locator('form:has([name="start_at"])');
    assert.equal(await leaveForm.evaluate(form => form.scrollWidth <= form.clientWidth + 1), true);
    await teacher.getByRole("button", { name: "提交请假申请" }).click();
    await teacher.getByText("请假申请已提交给机构管理员。").waitFor();
    const mobileLeaves = async () => {
      const response = await fetch(api + "/staff/teacher-attendance/leaves", { headers: mobileHeaders });
      assert.equal(response.status, 200);
      return (await response.json()).data.leaves;
    };
    assert.equal((await mobileLeaves())[0]?.status, "PENDING");
    await admin.getByRole("button", { name: "站内消息", exact: true }).click();
    const queue = admin.getByRole("dialog", { name: "站内消息" });
    await queue.getByText(/请假待审批/).waitFor();
    await queue.getByRole("link", { name: "查看全部请假审批" }).click();
    await admin.getByText("请假事由：模拟老师事假").waitFor();
    await admin.getByLabel("请假审批意见").fill("模拟管理员已核准");
    await admin.getByRole("button", { name: "同意请假" }).click();
    await admin.getByText("审批结果已反馈给申请老师。").waitFor();
    const finished = await mobileLeaves();
    assert.equal(finished[0]?.status, "APPROVED");
    assert.equal(finished[0]?.review_reason, "模拟管理员已核准");
    await teacher.getByRole("button", { name: "刷新", exact: true }).click();
    await teacher.getByText("审批意见：模拟管理员已核准").waitFor();
    await teacher.goto(site + "/web/staff/workbench");
    await teacher.getByRole("button", { name: "站内消息", exact: true }).click();
    const inbox = teacher.getByRole("dialog", { name: "站内消息" });
    await inbox.getByText("请假已通过", { exact: true }).waitFor();
    await inbox.getByText("审批意见：模拟管理员已核准").waitFor();
    await inbox.getByRole("link", { name: "查看全部请假记录" }).click();
    await teacher.getByRole("region", { name: "请假记录" }).getByText("审批意见：模拟管理员已核准").waitFor();
    await admin.getByRole("button", { name: "考勤规则" }).click();
    const createRule = admin.locator("details").filter({has:admin.locator("summary", {hasText:"新增考勤规则"})});
    assert.equal(await createRule.getAttribute("open"), null);
    await createRule.locator(":scope > summary").click();
    const radius = admin.getByRole("group", { name: "考勤点", exact: true })
      .getByRole("combobox", { name: /打卡范围/ });
    await radius.waitFor();
    assert.deepEqual(await radius.locator("option").allTextContents(), ["50 米", "100 米", "200 米"]);
    assert.equal(await radius.inputValue(), "100");
    assert.equal(await radius.locator("option[value=__manage]").count(), 0);
    assert.equal(await admin.getByRole("button", {name:"自定义选项", exact:true}).count(), 0);
    await radius.selectOption("50");
    await admin.getByRole("button", { name: "保存规则" }).click();
    await admin.getByText("校区考勤规则已保存。", { exact: true }).waitFor();
    const scheduled = admin.getByRole("region", { name: "已保存考勤规则" })
      .getByRole("article").filter({ hasText: "待生效" });
    await scheduled.locator("summary").click();
    await scheduled.getByText("打卡范围", { exact: true }).waitFor();
    await scheduled.getByText("50 米", { exact: true }).waitFor();
    await createRule.locator(":scope > summary").click();
    await createRule.getByRole("alert").filter({ hasText: /已有规则.*范围 50 米/ }).waitFor();
    assert.ok(await createRule.getByRole("button", { name: "保存规则" }).isDisabled());
    const activeRule = await scheduled.getAttribute("data-attendance-rule-id");
    await createRule.getByRole("button", { name: "编辑已有规则" }).click();
    await admin.getByRole("heading", { name: "编辑考勤规则" }).waitFor();
    assert.equal(await radius.inputValue(), "50");
    await radius.selectOption("200");
    await scheduled.getByRole("button", { name: "编辑规则", exact: true }).click();
    assert.equal(await radius.inputValue(), "200", "再次定位到当前考勤规则时应保留未保存的改动");
    await admin.getByRole("button", { name: "保存规则" }).click();
    assert.ok(activeRule);
    await admin.locator('[data-attendance-rule-id="' + activeRule + '"]').waitFor({ state: "detached" });
    await scheduled.locator("summary").click();
    await scheduled.getByText("200 米", { exact: true }).waitFor();
    assert.equal(await scheduled.count(), 1);
    assert.notEqual(await scheduled.getAttribute("data-attendance-rule-id"), activeRule);
    const todayReadback = await mobileRead();
    assert.equal((await todayReadback.json()).data.radius_m, 100);
    assert.equal(await admin.getByText("考勤日历例外", {exact:true}).count(), 0);
    assert.equal(await admin.getByRole("button", {name:"保存日历例外"}).count(), 0);
  },
);
