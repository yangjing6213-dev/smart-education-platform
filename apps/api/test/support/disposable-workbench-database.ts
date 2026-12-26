import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { TestContext } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client.js";

// Reconnect tests need committed rows, including immutable audit entries.
// Give the test its own empty database and discard it as a unit after every client closes.
export async function disposableWorkbenchDatabase(t: TestContext, url: string, port: string) {
  const base = new URL(url);
  assert.equal(base.hostname, "127.0.0.1");
  assert.equal(base.port, port);
  assert.match(base.protocol, /^postgres(?:ql)?:$/u);
  const api = [resolve("apps/api"), process.cwd()].find((dir) => existsSync(resolve(dir,"prisma/schema.prisma")));
  if (!api) throw new Error("Cannot locate the API migrations");
  const name = "workbench_test_" + randomUUID().replaceAll("-", "");
  const admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: base.href }) });
  const target = new URL(base);
  target.pathname = "/" + name;
  let created = false;
  t.after(async () => {
    try {
      if (created) await admin.$executeRawUnsafe(`DROP DATABASE "${name}" WITH (FORCE)`);
    } finally {
      await admin.$disconnect();
    }
  });
  await admin.$executeRawUnsafe(`CREATE DATABASE "${name}" TEMPLATE template0`);
  created = true;
  const migrated = spawnSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy", "--config", "prisma7.config.ts"], {
    cwd: api, env: { ...process.env, DATABASE_URL: target.href }, stdio: "pipe", windowsHide: true,
  });
  assert.equal(migrated.status, 0, "Migrate the disposable workbench database");
  return () => new PrismaClient({ adapter: new PrismaPg({ connectionString: target.href }) });
}
