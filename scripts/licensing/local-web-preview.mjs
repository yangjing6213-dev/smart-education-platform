import process from "node:process";
import { log } from "node:console";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { URL } from "node:url";
import { localProductionSite } from "../../tests/e2e/helpers/organization-licensing-site.mjs";

const directory = process.env.LICENSING_FIXTURE_DIR ?? join(tmpdir(), "student-care-licensing-preview");
const fixturePath = process.env.LICENSING_WEB_SYNTHETIC_FIXTURE ?? join(directory, "preview-login.json");
const api = new URL(process.env.LICENSING_WEB_TEST_API ?? "http://127.0.0.1:18769");
if (api.protocol !== "http:" || api.hostname !== "127.0.0.1" || !api.port ||
    api.username || api.password || api.pathname !== "/" || api.search || api.hash) {
  throw new Error("请选择独立的本机测试 API。");
}
const fixture = JSON.parse(await readFile(fixturePath, "utf8"));
if (!fixture.a?.publicRef || !fixture.b?.publicRef || !fixture.owner?.id) {
  throw new Error("需要本次合成测试账号文件。");
}

const cleanup = [];
let closing = false;
async function stop() {
  if (closing) return;
  closing = true;
  for (const dispose of cleanup.reverse()) {
    try { await dispose(); }
    catch { process.exitCode = 1; }
  }
}

try {
  const site = await localProductionSite({ after(dispose) { cleanup.push(dispose); } }, api.origin, fixture.a.publicRef);
  log("本机模拟机构体验站", site);
  log("平台所有者后台", site + "/admin/owner");
  log("账号登录", site + "/admin/login");
  log("模拟账号仅保存在本地测试文件，关闭体验站请按 Ctrl+C。");
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
} catch (error) {
  await stop();
  throw error;
}
