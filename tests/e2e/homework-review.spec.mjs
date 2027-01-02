// Run via growth-trail.spec.mjs with HOMEWORK_E2E=1, TRAIL_E2E=1 and its loopback fixture.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, mkdtempSync, rmSync, rmdirSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

// Opt in with the path to a local ffmpeg executable. Generate a new synthetic
// clip instead of reading or sending a video from someone's photo library.
function syntheticClip() {
  const exe = process.env.HOMEWORK_E2E_FFMPEG;
  if (!exe) return null;
  const directory = mkdtempSync(join(process.cwd(), "hw-e2e-"));
  const file = join(directory, "sample.mp4");
  try {
    execFileSync(
      exe,
      [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "testsrc2=duration=3:size=320x180:rate=10",
        "-an",
        "-c:v",
        "libx264",
        "-threads",
        "1",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        file,
      ],
      { windowsHide: true },
    );
    return readFileSync(file).toString("base64");
  } finally {
    rmSync(file, { force: true });
    rmdirSync(directory);
  }
}

test("homework is reachable from the existing editor and inbox, without exposing student work on the class feed", () => {
  const web = (file) =>
    readFileSync(new URL("../../apps/user-web/src/app/web/" + file, import.meta.url), "utf8");
  assert.match(web("growth-trail/trail-panel.tsx"), /<HomeworkReview\b/u);
  assert.match(web("growth-trail/trail-panel.tsx"), /role !== "admin"/u);
  assert.match(web("growth-trail/trail-editor.tsx"), /需要交回/u);
  assert.match(web("operation-messages.tsx"), /receipt/u);
});

async function submitFromGuardian(page, clip) {
  // Same public contract as the Mini Program. A local canvas supplies synthetic homework.
  return page.evaluate(async (movie) => {
    const post = async (action, body) => {
      const binary = body instanceof Blob;
      const r = await fetch("/api-local/growth-trail/" + action, {
        method: "POST",
        headers: { "Content-Type": binary ? "application/octet-stream" : "application/json" },
        body: binary ? body : JSON.stringify(body),
      });
      if (!r.ok) throw new Error(action.split("/")[0] + " " + r.status);
      return (await r.json()).data;
    };
    const feed = await post("feed", { kind: "homework", offset: 0 });
    const base = { scope: feed.scope, id: feed.records[0].id };
    const board = await post("review", { op: "board", ...base });
    if (board.rows.length !== 1) throw Error("expected one eligible child");
    const { slot, version } = board.rows[0],
      target = { slot, version, ...base };
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 600;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fcfaf3";
    ctx.fillRect(0, 0, 900, 600);
    ctx.fillStyle = "#274936";
    ctx.font = "34px sans-serif";
    ctx.fillText("模拟数据    数学练习", 54, 84);
    ctx.font = "48px sans-serif";
    ctx.fillText("26 + 17 = 33", 120, 255);
    ctx.fillText("54 − 28 = 26", 120, 375);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    const { fileId } = await post("review", { ...target, op: "file", size: blob.size, mime: blob.type });
    await post("media/" + fileId + "/parts/0", blob);
    const files = [fileId];
    if (movie) {
      const video = new Blob([Uint8Array.from(atob(movie), (s) => s.charCodeAt(0))], { type: "video/mp4" });
      const allocation = await post("review", { ...target, op: "file", size: video.size, mime: video.type });
      await post("media/" + allocation.fileId + "/parts/0", video);
      files.push(allocation.fileId);
    }
    const sent = await post("review", {
      ...target,
      op: "submit",
      files,
      message: "模拟数据 · 两道练习",
      authorized: true,
      confirmed: true,
      request: crypto.randomUUID(),
    });
    return sent.rows[0].state;
  }, clip);
}

export async function exerciseReview({ staff, parent, origin, button, text, frame }) {
  await staff.goto(origin + "/web/staff/homework");
  await staff.getByRole("textbox", { name: "作业内容" }).fill("模拟数据 · 两位数加减法");
  await staff.getByLabel("需要交回", { exact: true }).check();
  await button(staff, "发布").click();
  await button(staff, "确认发布").click();
  await text(staff, "未提交");
  await parent.goto(origin + "/web/parent/homework");
  await text(parent, "模拟数据 · 两位数加减法");
  const clip = syntheticClip();
  assert.equal(await submitFromGuardian(parent, clip), "pending");
  await button(staff, "站内消息").click();
  const link = (page, fragment) =>
    page
      .getByRole("dialog", { name: "站内消息" })
      .getByRole("listitem")
      .filter({ hasText: fragment })
      .getByRole("link", { name: "查看相关记录" });
  await link(staff, "家长已交回作业").click();
  await staff.locator('[aria-label="筛选学生"]').waitFor();
  assert.equal(await button(staff, "待批阅").getAttribute("aria-pressed"), "true");
  await staff.setViewportSize({ width: 1536, height: 970 });
  await staff.locator("[data-student]").first().click();
  await button(staff, "开始批阅").click();
  const canvas = staff.locator("[data-review-canvas]").first();
  await canvas.scrollIntoViewIfNeeded();
  await button(staff, "蓝色").click();
  if (clip) await staff.waitForFunction(() => document.querySelector("video")?.readyState >= 1);
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  assert.equal(
    await canvas.evaluate((c) => {
      const r = c.getBoundingClientRect();
      return document.elementFromPoint(r.x + r.width * 0.52, r.y + r.height * 0.39) === c;
    }),
    true,
    "画笔起点位于批注图层",
  );
  assert.ok(box.width > 180 && Math.abs(box.width / box.height - 1.5) < 0.03);
  const roster = await staff.locator("[data-student]").first().boundingBox();
  assert.ok(roster.x + roster.width <= box.x, "宽屏批阅时名单在作品左侧");
  for (let j = 0; j <= 32; j++) {
    await staff.mouse.move(
      box.x + box.width * (0.43 + 0.09 * Math.cos((j * Math.PI) / 16)),
      box.y + box.height * (0.39 + 0.07 * Math.sin((j * Math.PI) / 16)),
    );
    if (!j) await staff.mouse.down();
  }
  await staff.mouse.up();
  assert.equal(await canvas.getAttribute("data-marks"), "1", "圈画后已保存一笔");
  await button(staff, "撤销批注").click();
  await button(staff, "重做批注").click();
  await button(staff, "文字").click();
  // The bottom-right anchor must wrap and stay editable on the visible second line.
  const wrapped = "模拟数据请再次核对这里的答案".repeat(3);
  await staff.getByLabel("图片文字").fill(wrapped);
  await canvas.click({ position: { x: box.width * 0.985, y: box.height * 0.985 } });
  assert.equal(await canvas.getAttribute("data-marks"), "2");
  const secondLine = { position: { x: box.width * 0.241, y: box.height * 0.974 } };
  await canvas.click(secondLine);
  assert.equal(await staff.getByLabel("图片文字").inputValue(), wrapped);
  await button(staff, "橡皮").click();
  await canvas.click(secondLine);
  assert.equal(await canvas.getAttribute("data-marks"), "1", "擦除换行文字应保留圈画");
  await button(staff, "文字").click();
  await staff.getByLabel("图片文字").fill("留意进位");
  await canvas.click({ position: { x: box.width * 0.55, y: box.height * 0.37 } });
  if (clip) {
    const video = staff.locator("video").first();
    await video.scrollIntoViewIfNeeded();
    await staff.waitForFunction(() => document.querySelector("video")?.readyState >= 1);
    assert.equal(await video.evaluate((v) => v.duration), 3);
    await video.evaluate((v) => {
      v.currentTime = 1.25;
    });
    await staff.getByLabel("视频评语").fill("模拟批阅 · 在此停下检查进位。");
    await button(staff, "添加到 00:01").click();
    await text(staff, "模拟批阅 · 在此停下检查进位。");
  }
  await button(staff, "需订正").click();
  await staff.getByLabel("批阅总评").fill("模拟批阅 · 请再看看第一题的进位。");
  await text(staff, "草稿已保存");
  await frame(staff, "teacher-review");
  await parent.reload();
  await text(parent, "批阅中");
  assert.equal(await parent.getByText(/请再看看第一题/u).count(), 0);
  await staff.reload();
  await button(staff, "作业批阅").click();
  await staff.locator("[data-student]").first().click();
  await staff.getByLabel("批阅总评").waitFor();
  assert.match(await staff.getByLabel("批阅总评").inputValue(), /第一题/u);
  await button(staff, "预览批阅").click();
  await button(staff, "发布批阅").click();
  await text(staff, "批阅已发布，家长可从学园消息查看。");
  await parent.bringToFront();
  await button(parent, "站内消息").click();
  await link(parent, "作业批阅 · 需订正").click();
  await text(parent, "模拟批阅 · 请再看看第一题的进位。");
  await parent.locator("[data-review-canvas]").first().waitFor();
  assert.equal(await parent.locator("[data-review-canvas]").first().getAttribute("data-marks"), "2");
  await frame(parent, "parent-feedback");
  await parent.getByText(/请再看看第一题/u).scrollIntoViewIfNeeded();
  await button(parent, "看原图").click();
  assert.equal(await parent.locator("[data-review-canvas]:visible").count(), 0);
  await button(parent, "看批注").click();
  if (clip) {
    await text(parent, "模拟批阅 · 在此停下检查进位。");
    const clipPlayer = parent.locator("video").first();
    await clipPlayer.scrollIntoViewIfNeeded();
    await parent.waitForFunction(() => document.querySelector("video")?.readyState >= 1);
    await button(parent, "00:01").click();
    await parent.waitForFunction(() => document.querySelector("video")?.currentTime > 1);
    await clipPlayer.evaluate((v) => v.pause());
  }
  await button(staff, "刷新作业").click();
  await staff.locator("[data-student]").filter({ hasText: "家长已读" }).first().waitFor();
  await staff.setViewportSize({ width: 360, height: 900 });
  await frame(staff, "teacher-narrow");
}
