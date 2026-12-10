/* global process, URL, navigator, document */
import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import {
  access,
  mkdtemp,
  mkdir,
  readFile,
  writeFile,
  symlink,
  unlink,
  rmdir,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { startRoleSites } from "./helpers/website-role-fixture.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const credentialFile = process.env.LICENSING_WEB_SYNTHETIC_FIXTURE;
const localApi = process.env.LICENSING_WEB_TEST_API;
const require = createRequire(new URL("../../apps/admin-web/package.json", import.meta.url));
const { chromium } = require("playwright");

async function localProductionSite(t, api, publicRef) {
  const run = await mkdtemp(join(tmpdir(), "org-browser-local-")),
    tls = join(run, "tls");
  await mkdir(tls);
  const key = join(tls, "local-test.key"),
    cert = join(tls, "local-test.crt"),
    dns = join(tls, "dns.mjs");
  const win = process.platform === "win32";
  const setup = win
    ? spawnSync(
        "pwsh.exe",
        [
          "-NoProfile",
          "-Command",
          [
            "$rsa=[System.Security.Cryptography.RSA]::Create(2048)",
            '$req=[System.Security.Cryptography.X509Certificates.CertificateRequest]::new("CN=a1652-api.test",$rsa,[System.Security.Cryptography.HashAlgorithmName]::SHA256,[System.Security.Cryptography.RSASignaturePadding]::Pkcs1)',
            "$san=[System.Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()",
            '$san.AddDnsName("a1652-api.test")',
            "$req.CertificateExtensions.Add($san.Build())",
            "$req.CertificateExtensions.Add([System.Security.Cryptography.X509Certificates.X509BasicConstraintsExtension]::new($true,$false,0,$true))",
            "$cert=$req.CreateSelfSigned([DateTimeOffset]::UtcNow.AddMinutes(-2),[DateTimeOffset]::UtcNow.AddDays(1))",
            "[IO.File]::WriteAllText($env:TEST_TLS_CERT,$cert.ExportCertificatePem())",
            "[IO.File]::WriteAllText($env:TEST_TLS_KEY,$rsa.ExportPkcs8PrivateKeyPem())",
          ].join("\n"),
        ],
        {
          stdio: "ignore",
          windowsHide: true,
          env: { ...process.env, TEST_TLS_CERT: cert, TEST_TLS_KEY: key },
        },
      )
    : spawnSync(
        "openssl",
        [
          "req",
          "-x509",
          "-newkey",
          "rsa:2048",
          "-nodes",
          "-days",
          "1",
          "-subj",
          "/CN=a1652-api.test",
          "-addext",
          "subjectAltName=DNS:a1652-api.test",
          "-keyout",
          key,
          "-out",
          cert,
        ],
        { stdio: "ignore" },
      );
  assert.equal(setup.status, 0, "local-only TLS fixture must be generated");
  await writeFile(
    dns,
    [
      'import dns from "node:dns"; import {syncBuiltinESMExports} from "node:module";',
      'const before=dns.lookup; dns.lookup=function(host,...args){return before.call(dns,host==="a1652-api.test"?"127.0.0.1":host,...args)};syncBuiltinESMExports();',
    ].join("\n"),
  );
  t.after(async () => {
    for (const file of [key, cert, dns]) await unlink(file);
    await rmdir(tls);
    await rmdir(run);
  });
  const dist = ".next-licensing-" + randomUUID().slice(0, 8);
  for (const role of ["user", "admin"]) {
    const app = resolve(root, "apps", role + "-web");
    await access(join(app, ".next", "BUILD_ID"));
    const alias = join(app, dist);
    await symlink(join(app, ".next"), alias, win ? "junction" : "dir");
    t.after(() => unlink(alias));
  }
  return startRoleSites(t, api, { root, run, publicRef, distDirs: { admin: dist, user: dist } });
}

test(
  "real browser and local Nest: owner invitation, activation, renewal, branding, switching and revocation",
  {
    skip:
      (!credentialFile || !localApi) &&
      "Set LICENSING_WEB_SYNTHETIC_FIXTURE and LICENSING_WEB_TEST_API to a disposable local fixture",
    timeout: 240000,
  },
  async (t) => {
    const backend = new URL(localApi);
    assert.equal(backend.hostname, "127.0.0.1");
    assert.equal(backend.protocol, "http:");
    const users = JSON.parse(await readFile(credentialFile, "utf8"));
    const origin = await localProductionSite(t, backend.origin, users.a.publicRef);
    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());
    const ownerContext = await browser.newContext({
        permissions: ["clipboard-read", "clipboard-write"],
      }),
      owner = await ownerContext.newPage();
    const adminContext = await browser.newContext(),
      admin = await adminContext.newPage();
    const slug = "web-" + randomUUID().slice(0, 8),
      name = "模拟机构 " + slug;
    const visible = (locator) => locator.first().waitFor({ state: "visible", timeout: 20000 });
    const issue = (page, requestPath) =>
      page.waitForResponse(
        (r) => r.request().method() === "POST" && new URL(r.url()).pathname.endsWith(requestPath),
      );
    const login = async (page, who) => {
      await page.goto(origin + "/admin/login");
      const field = page.getByLabel("账号", { exact: true });
      await visible(field);
      await field.fill(who.username);
      await page.getByLabel("密码", { exact: true }).fill(who.password);
      await page.getByRole("button", { name: "登录", exact: true }).click();
    };
    await login(owner, users.owner);
    await visible(owner.getByRole("heading", { name: "平台所有者后台" }));
    await owner.locator("summary").filter({ hasText: "新建机构" }).click();
    await owner.getByLabel("机构名称", { exact: true }).fill(name);
    await owner.getByLabel("网址标识").fill(slug);
    await owner.getByLabel("开通联系人").fill("模拟开通联系人");
    await owner.getByRole("button", { name: "创建机构", exact: true }).click();
    await visible(owner.getByRole("heading", { name, exact: true }));
    await owner.getByRole("button", { name: "签发管理员邀请" }).click();
    await visible(owner.getByRole("button", { name: "完成并隐藏" }));
    await owner.getByRole("button", { name: "完成并隐藏" }).click();
    owner.once("dialog", (dialog) => dialog.accept());
    await owner.getByRole("button", { name: "作废邀请", exact: true }).click();
    await visible(owner.getByText("邀请已作废。", { exact: true }));
    await owner.getByRole("button", { name: "签发管理员邀请" }).click();
    const copyInvite = owner.getByRole("button", { name: "复制管理员邀请链接" });
    await visible(copyInvite);
    await copyInvite.click();
    const invitation = await owner.evaluate(() => navigator.clipboard.readText());
    assert.ok(invitation.startsWith(origin + "/web/organization-invite#token="));
    await owner.getByRole("button", { name: "完成并隐藏" }).click();
    await owner.getByRole("button", { name: "授权码", exact: true }).click();
    async function issueCode() {
      await owner.getByRole("button", { name: "生成授权码" }).click();
      const copy = owner.getByRole("button", { name: "复制授权码" });
      await visible(copy);
      await copy.click();
      const code = await owner.evaluate(() => navigator.clipboard.readText());
      assert.ok(code.length >= 30);
      await owner.getByRole("button", { name: "完成并隐藏" }).click();
      return code;
    }
    const activation = await issueCode();
    const invitee = { username: "orgweb" + slug.slice(4), password: "Te5t" + randomUUID() };
    await admin.goto(invitation);
    await admin.getByRole("button", { name: "受邀注册", exact: true }).click();
    await admin.getByLabel("账号", { exact: true }).fill(invitee.username);
    await admin.getByLabel("显示名称").fill("模拟机构测试管理员");
    await admin.getByLabel("密码", { exact: true }).fill(invitee.password);
    await admin.getByRole("button", { name: "注册并接受邀请" }).click();
    await visible(admin.getByRole("heading", { name: "授权码管理", exact: true }));
    await visible(admin.getByText("未激活", { exact: true }));
    assert.equal(new URL(admin.url()).hash, "");
    const redeem = async (code) => {
      await admin.getByLabel("激活码 / 续期码").fill(code);
      await admin.getByRole("button", { name: "提交授权码" }).click();
      await visible(admin.getByText("兑换成功，机构授权已更新。", { exact: true }));
    };
    await redeem(activation);
    await admin.getByLabel("公开机构名称").fill("模拟新品牌 " + slug);
    await admin.getByLabel("分享文案").fill("本机构独立的公开课程");
    await admin.getByRole("button", { name: "保存品牌资料" }).click();
    await visible(admin.getByText("品牌资料已保存，公开页面已更新。"));
    const publicPage = await adminContext.newPage();
    await publicPage.goto(origin + "/web/org/" + slug);
    await visible(publicPage.getByRole("heading", { name: "模拟新品牌 " + slug }));
    await publicPage.close();
    await owner.reload();
    await owner.getByLabel("搜索机构").fill(slug);
    await owner.getByRole("button", { name: "搜索", exact: true }).click();
    await owner.getByRole("button", { name: "管理" + name, exact: true }).click();
    await owner.getByRole("button", { name: "授权码", exact: true }).click();
    await owner.getByLabel("筛选状态").selectOption("REDEEMED");
    await visible(owner.getByText(/激活码 ····/));
    assert.equal(await owner.getByRole("button", { name: "作废码", exact: true }).count(), 0);
    const renewal = await issueCode();
    await admin.reload();
    await redeem(renewal);
    await visible(admin.getByText("60 天", { exact: true }));
    await issueCode();
    await owner.getByLabel("筛选状态").selectOption("UNUSED");
    owner.once("dialog", (dialog) => dialog.accept());
    await owner.getByRole("button", { name: "作废码", exact: true }).click();
    await visible(owner.getByText("授权码已作废。", { exact: true }));
    await owner.getByRole("button", { name: "管理员邀请", exact: true }).click();
    await visible(owner.getByText(/已接受/));
    await owner.getByRole("button", { name: "授权调整", exact: true }).click();
    await visible(owner.getByRole("heading", { name: "调整机构授权" }));
    async function state(action, label) {
      await owner.getByRole("combobox", { name: /操作/ }).selectOption(action);
      if (action === "CONFIGURE") await owner.getByLabel("费用管理", { exact: true }).uncheck();
      await owner.getByLabel("操作原因").fill("模拟验收记录");
      owner.once("dialog", (d) => d.accept());
      const wait = issue(owner, "/state");
      await owner.getByRole("button", { name: "确认" + label, exact: true }).click();
      assert.equal((await wait).status(), 200);
      await visible(owner.getByText("机构授权已更新。", { exact: true }));
    }
    await state("CONFIGURE", "调整套餐");
    await admin.reload();
    await visible(
      admin
        .locator("dt")
        .filter({ hasText: "已开通功能" })
        .locator("+ dd")
        .filter({ hasText: "基础业务、教师上下班考勤" }),
    );
    await state("SUSPEND", "暂停");
    const legacy = await adminContext.newPage();
    await legacy.goto(origin + "/home?slug=" + slug);
    await visible(legacy.getByText("机构服务暂不可用，请联系机构负责人。"));
    assert.equal(new URL(legacy.url()).searchParams.get("slug"), slug);
    assert.equal(
      (
        await legacy.goto(
          origin + "/web/visitor/contact?slug=" + slug + "&public_ref=" + users.a.publicRef,
        )
      ).status(),
      404,
    );
    await legacy.goto(origin + "/?public_ref=" + users.b.publicRef);
    await visible(legacy.getByRole("heading", { name: users.b.name }));
    await legacy.goto(origin + "/home");
    await legacy.waitForURL("**/home");
    await legacy.close();
    await admin.reload();
    await visible(admin.getByText("已暂停", { exact: true }));
    assert.equal(await admin.getByLabel("激活码 / 续期码").count(), 0);
    await state("RESUME", "恢复");
    await admin.reload();
    await visible(admin.getByText("使用中", { exact: true }));
    await state("REVOKE", "撤销");
    await state("REAUTHORIZE", "重新授权");
    await admin.reload();
    await visible(admin.getByText("未激活", { exact: true }));
    await owner.getByRole("button", { name: "授权审计", exact: true }).click();
    await visible(owner.getByText(/原因 模拟验收记录/));
    const multiContext = await browser.newContext(),
      multi = await multiContext.newPage();
    await login(multi, users.multi);
    await visible(multi.getByRole("heading", { name: "选择机构" }));
    await multi.getByRole("listitem").filter({ hasText: users.a.name }).getByRole("button").click();
    await visible(multi.getByRole("link", { name: "授权码管理", exact: true }));
    const oldPage = await multiContext.newPage();
    await oldPage.goto(origin + "/admin/institution");
    await oldPage.goto(origin + "/admin/licensing");
    await multi.getByRole("link", { name: "选择机构", exact: true }).click();
    await multi.getByRole("listitem").filter({ hasText: users.b.name }).getByRole("button").click();
    await oldPage.waitForURL("**/web/parent/home", { timeout: 20000 });
    await multi.waitForURL("**/web/parent/home");
    await visible(multi.locator('[data-workspace-role="parent"]'));
    await oldPage.goBack();
    await visible(oldPage.locator('[data-workspace-role="parent"]'));
    assert.equal(await oldPage.getByLabel("激活码 / 续期码").count(), 0);
    assert.equal(await multi.getByRole("link", { name: "平台所有者后台" }).count(), 0);
    assert.equal(await multi.getByRole("link", { name: "授权码管理" }).count(), 0);
    await multi.goto(origin + "/admin/owner");
    await visible(multi.getByRole("heading", { name: "选择机构" }));
    await multi.goto(origin + "/web/org");
    assert.ok(await multi.locator("main h1").count());
    const teacherContext = await browser.newContext(),
      teacher = await teacherContext.newPage();
    await login(teacher, users.teacher);
    await visible(teacher.locator('[data-workspace-role="staff"]'));
    assert.equal(await teacher.getByRole("link", { name: "授权码管理" }).count(), 0);
    assert.equal(await teacher.getByRole("link", { name: "平台所有者后台" }).count(), 0);
    await teacher.goto(origin + "/admin/licensing");
    await visible(teacher.locator('[data-workspace-role="staff"]'));
    assert.equal(await teacher.getByLabel("激活码 / 续期码").count(), 0);
    await owner.setViewportSize({ width: 390, height: 844 });
    const search = owner.getByLabel("搜索机构");
    await search.fill(slug);
    await search.press("Enter");
    await visible(owner.getByRole("button", { name: "管理" + name, exact: true }));
    assert.ok(
      await owner.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
      "owner controls fit a narrow screen",
    );
    await owner.goto(origin + "/admin/owner");
    const secondSlug = slug + "-two";
    const secondName = "模拟机构 " + secondSlug;
    await owner.locator("summary").filter({ hasText: "新建机构" }).click();
    await owner.getByLabel("机构名称", { exact: true }).fill(secondName);
    await owner.getByLabel("网址标识").fill(secondSlug);
    await owner.getByRole("button", { name: "创建机构", exact: true }).click();
    await visible(owner.getByRole("heading", { name: secondName, exact: true }));
    await owner.getByRole("button", { name: "签发管理员邀请" }).click();
    await copyInvite.click();
    const secondInvitation = await owner.evaluate(() => navigator.clipboard.readText());
    assert.ok(secondInvitation.startsWith(origin + "/web/organization-invite#token="));
    await owner.getByRole("button", { name: "完成并隐藏" }).click();

    const returning = await (await browser.newContext()).newPage();
    await returning.goto(secondInvitation);
    await returning.getByRole("button", { name: "使用已有账号" }).click();
    await returning.getByLabel("账号", { exact: true }).fill(invitee.username);
    await returning.getByLabel("密码", { exact: true }).fill(invitee.password);
    await returning.getByRole("button", { name: "登录并接受邀请" }).click();
    await visible(returning.getByRole("heading", { name: "授权码管理", exact: true }));
    await visible(returning.getByText(secondName, { exact: true }));
    await returning.getByRole("link", { name: "选择机构", exact: true }).click();
    const institutions = returning.getByRole("listitem");
    await visible(institutions.filter({ hasText: secondName }));
    assert.equal(await institutions.count(), 2);
  },
);
