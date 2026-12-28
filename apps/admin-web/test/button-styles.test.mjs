import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { URL } from "node:url";
import test from "node:test";
import { chromium } from "playwright";

const css = (path) => readFileSync(new URL("../../../" + path, import.meta.url), "utf8");

test("shared web actions preserve intent, keyboard focus and narrow layouts", async () => {
  const browser = await chromium.launch();
  try {
    for (const app of ["apps/user-web/src/styles/user-web.css", "apps/admin-web/src/app/admin-shell.css"]) {
      const page = await browser.newPage({ offline: true, reducedMotion: "reduce" });
      // Some Windows hosts take longer to start the renderer than the click budget.
      // Check readiness on about:blank, before loading the fixture or its styles.
      await page.evaluate(() => new Promise((resolve, reject) => {
        const timeout = globalThis.setTimeout(() => reject(new Error("Blank page did not paint")), 16000);
        globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(() => {
          globalThis.clearTimeout(timeout);
          resolve();
        }));
      }));
      await page.setContent('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><body data-tongxin-web>' +
        '<a href="#profile" class="button banner-home-button">走进同芯</a>' +
        '<div class="workspace-standard"><div class="workspace-actions">' +
        '<button type="submit">保存</button><a class="workspace-button" href="#list">查看名单<svg class="tongxin-direction" aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><path fill="currentColor" d="M6 1 11 11H1Z"/></svg></a>' +
        '<button data-action-kind="create">创建班级</button>' +
        '<button class="primaryButton" data-action-kind="danger">删除</button>' +
        '<button data-action-kind="destructive">确认撤回</button>' +
        '<button aria-pressed="true">我的记录</button><button disabled type="submit">提交中</button>' +
        '<button hidden>隐藏</button></div>' +
        '<section class="workspace-card">审核</section><article class="directory-person">资料</article></div></body></html>');
      for (const file of [app, "packages/brand-assets/web-interface.css", "packages/brand-assets/workspace-standard.css"]) {
        await page.addStyleTag({ content: css(file) });
      }
      for (const width of [320, 390, 1280]) {
        await page.setViewportSize({ width, height: 850 });
        // Wait for the admin shell's initial margin transition before measuring the controls.
        await page.evaluate(() => Promise.all(globalThis.document.getAnimations().map(animation => animation.finished)));
        const values = await page.locator("a,button").evaluateAll((actions) => actions.map((a) => {
          const s = globalThis.getComputedStyle(a), r = a.getBoundingClientRect();
          return { fill: s.backgroundColor, ink: s.color, width: r.width, right: r.right, height: r.height,
            edge: s.borderRadius, family: s.fontFamily, motion: s.transitionDuration,
            decoration: globalThis.getComputedStyle(a, "::after").backgroundImage };
        }));
        const [entry, save, list, add, danger, confirm, active, disabled, hidden] = values;
        for (const v of values.slice(0,-1)) {
          assert.ok(v.height >= 44 && v.right <= width && v.width > 0, JSON.stringify(v));
          assert.equal(v.edge, "8px");
          assert.match(v.family, /^"Microsoft YaHei"/);
          assert.equal(v.motion, "0s");
        }
        assert.deepEqual(await page.locator(".workspace-card, .directory-person").evaluateAll((cards) =>
          cards.map((card) => globalThis.getComputedStyle(card).borderRadius)), ["12px", "12px"]);
        assert.equal(entry.fill, "rgb(16, 97, 73)");
        assert.match(entry.decoration, /image\/svg\+xml/);
        assert.equal(save.fill, entry.fill);
        assert.equal(add.fill, save.fill);
        assert.equal(list.ink, entry.fill);
        assert.equal(danger.ink, "rgb(158, 46, 39)");
        assert.equal(confirm.fill, danger.ink);
        assert.notEqual(active.fill, list.fill);
        assert.notEqual(disabled.fill, save.fill);
        assert.equal(hidden.width, 0);
      }
      assert.equal(await page.locator(".tongxin-direction").evaluate(el => globalThis.getComputedStyle(el).rotate), "90deg");
      await page.keyboard.press("Tab");
      assert.equal(await page.locator("a").first().evaluate(el => el.matches(":focus-visible") && globalThis.getComputedStyle(el).outlineStyle !== "none"), true);
      if (app.includes("user-web")) {
        await page.evaluate(() => {
          const doc = globalThis.document;
          doc.body.innerHTML = '<section class="public-vertical-hero visitor-home-intro banner-hero banner-home">' +
            '<div class="hero-actions"><a class="button banner-home-button" href="#visit">走进同芯</a></div></section>' +
            '<header class="site-header" data-visitor><a class="mobile-signin" href="#login">登录</a></header>' +
            '<div class="workspace-standard" data-workspace-role="staff"><nav class="school-day-actions"><a href="#service">登记到校</a></nav></div><div style="height:200px"></div>';
        });
        await page.addStyleTag({ content: css("apps/user-web/src/app/web/staff/roles.css") });
        assert.deepEqual(await page.locator(".mobile-signin, .school-day-actions a").evaluateAll((links) =>
          links.map((link) => globalThis.getComputedStyle(link).borderRadius)), ["8px", "8px"]);
        for (const width of [320, 390, 600, 601, 1366]) {
          await page.setViewportSize({ width, height: 800 });
          await page.locator(".banner-home-button").click({ trial: true, timeout: 1800 });
        }
      }
      if (app.includes("admin-web")) {
        await page.locator("body").evaluate((body) => {
          body.innerHTML = '<div class="workspace-standard"><details>' +
            '<summary data-action-kind="primary">登记资格材料</summary><form>材料</form></details>' +
            '<button data-action-kind="primary">提交授权码</button></div>';
        });
        for (const width of [320, 390, 1365]) {
          await page.setViewportSize({ width, height: 800 });
          const [register, redeem] = await page.locator("summary, button").evaluateAll((controls) =>
            controls.map((control) => {
              const s = globalThis.getComputedStyle(control);
              const rect = control.getBoundingClientRect();
              const text = globalThis.document.createRange();
              text.selectNodeContents(control);
              return {
                height: rect.height, inset: Math.round(rect.width - text.getBoundingClientRect().width),
                font: s.font, padding: s.padding, radius: s.borderRadius,
                border: s.border, color: s.color, background: s.backgroundColor,
              };
            }));
          assert.deepEqual(register, redeem);
          assert.ok(register.height >= 44);
        }
        for (const control of ["summary", "button"]) {
          const action = page.locator(control);
          await action.hover();
          assert.equal(await action.evaluate((el) => globalThis.getComputedStyle(el).filter), "brightness(0.95)");
          await page.mouse.move(0, 0);
        }
        await page.locator("summary").focus();
        await page.keyboard.press("Enter");
        assert.equal(await page.locator("form").isVisible(), true);
        await page.keyboard.press("Space");
        assert.equal(await page.locator("form").isVisible(), false);
      }
      await page.close();
    }
  } finally { await browser.close(); }
});
