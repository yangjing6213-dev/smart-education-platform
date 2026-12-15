import { spawnSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  copyFileSync,
  globSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

// Run from the repository with node scripts/tx-upgrade-verification.mjs --isolated.
// stdout is a credential-free JSON receipt. No existing database is accepted.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const api = join(root, "apps/api");
const dist = join(api, "dist");
const shared = ["contracts", "validation", "tenant", "auth"];
const required = [
  ["prisma-attendance.integration", 55434, "attendance", 1],
  ["prisma-leave.integration", 55435, "leave_test", 1],
  ["prisma-student-transfer.integration", 55434, "transfer", 1, "TRANSFER_TEST_DATABASE_URL"],
  ["prisma-parent-pickup.integration", 55432, "pickup", 2],
  ["prisma-guardian-binding.integration", 55432, "bindings", 2],
  ["class-directory.integration", 56545, "class_directory", 1],
  ["campus-directory.integration", 56448, "directory", 3],
  ["prisma-notice.integration", 55437, "synthetic", 1, "TASK20_NOTICE_DATABASE_URL"],
  [
    "teacher-attendance",
    56549,
    "teacher_attendance_test",
    7,
    "TEST_TEACHER_ATTENDANCE_DATABASE_URL",
  ],
  ["prisma-staff-learning-review.integration", 56540, "learning", 1],
  ["tx-contact.integration", 56540, "contact", 1],
  ["prisma-campus-gallery.integration", 56598, "licensing_synthetic_gallery", 2, "LICENSING_TEST_DATABASE_URL"],
  ["prisma-campus-media.integration", 56532, "media", 1],
  ["campus-introductions.integration", 56543, "introductions", 1, "ACCOUNT_EDIT_DATABASE_URL"],
];
const receipt = {
  status: "BLOCKED",
  started: new Date().toISOString(),
  node: process.version,
  builds: {},
  suites: required.map(([name, port, , minimum]) => ({ name, port, minimum, status: "NOT_RUN" })),
  cleanup: "NOT_NEEDED",
};
const environment = { NODE_ENV: "test", PRISMA_HIDE_UPDATE_MESSAGE: "1", CHECKPOINT_DISABLE: "1" };
for (const key of [
  "PATH",
  "PATHEXT",
  "SYSTEMROOT",
  "WINDIR",
  "COMSPEC",
  "HOME",
  "HOMEDRIVE",
  "HOMEPATH",
  "USERPROFILE",
  "APPDATA",
  "LOCALAPPDATA",
  "TEMP",
  "TMP",
  "PROGRAMFILES",
  "PROGRAMFILES(X86)",
]) {
  if (process.env[key]) environment[key] = process.env[key];
}

let stage = "arguments";
function run(command, args, extra = {}, cwd = root) {
  return spawnSync(command, args, {
    cwd,
    env: { ...environment, ...extra },
    encoding: "utf8",
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 240000,
    maxBuffer: 8 * 1024 * 1024,
  });
}
function checked(command, args, extra, cwd) {
  const child = run(command, args, extra, cwd);
  if (child.status !== 0 || child.error) {
    // Never echo a connection URL, login, command arguments or child diagnostic text.
    receipt.childFailure = child.error?.code ?? child.signal ?? child.status;
    throw new Error(stage);
  }
  return child.stdout.trim();
}

function digest(base, paths) {
  const hash = createHash("sha256");
  for (const path of [...new Set(paths)].sort()) {
    hash.update(path.replaceAll("\\", "/")).update("\0");
    hash.update(
      createHash("sha256")
        .update(readFileSync(join(base, path)))
        .digest(),
    );
  }
  return hash.digest("hex");
}
function sources() {
  const files = checked("git", [
    "ls-files",
    "-z",
    "--",
    "tsconfig.base.json",
    "pnpm-lock.yaml",
    "package.json",
    ...shared.flatMap((name) =>
      ["src", "test", "package.json", "tsconfig.json"].map((p) => "packages/" + name + "/" + p),
    ),
    "apps/api/src",
    "apps/api/test",
    "apps/api/tsconfig.json",
    "apps/api/package.json",
    "apps/api/prisma/schema.prisma",
    "apps/api/prisma7.config.ts",
  ])
    .split("\0")
    .filter(Boolean);
  return digest(root, [
    ...files,
    "scripts/tx-upgrade-verification.mjs",
    "apps/api/src/modules/attendance/service-day.ts",
    "apps/api/src/modules/transaction-conflict.ts",
    "apps/api/test/tx-service-contracts.test.ts",
    "apps/api/test/prisma-student-day-consistency.test.ts",
    ...required.map(([name]) => "apps/api/test/" + name + ".test.ts"),
    ...globSync("apps/api/prisma/migrations/*/migration.sql", { cwd: root }),
  ]);
}

function build(name, source, output) {
  stage = "build:" + name;
  checked(process.execPath, [
    join(root, "node_modules/typescript/bin/tsc"),
    "-p",
    join(source, "tsconfig.json"),
    "--outDir",
    output,
  ]);
  const emitted = globSync("**/*.js", { cwd: output });
  if (!emitted.length) throw new Error(stage);
  receipt.builds[name] = { files: emitted.length, sha256: digest(output, emitted) };
}

function verifySuite(index, folder, databaseUrl) {
  const [name, , , minimum, variable = "DATABASE_URL"] = required[index];
  const row = receipt.suites[index];
  const privateRoot = join(dirname(folder), "account-edit-private");
  if (variable === "ACCOUNT_EDIT_DATABASE_URL") mkdirSync(privateRoot);
  const child = run(
    process.execPath,
    [
      "--test",
      "--test-reporter=tap",
      "--test-concurrency=1",
      join(folder, "test", name + ".test.js"),
    ],
    { [variable]: databaseUrl, ...(variable === "ACCOUNT_EDIT_DATABASE_URL" ? { ACCOUNT_EDIT_PRIVATE: privateRoot } : {}) },
  );
  const counters = {};
  for (const match of (child.stdout ?? "").matchAll(
    /^# (tests|pass|fail|skipped|cancelled|todo) (\d+)\r?$/gm,
  )) {
    counters[match[1]] = Number(match[2]);
  }
  Object.assign(row, counters, { exit: child.status, status: "FAIL" });
  if (child.error) row.error = child.error.code;
  if (child.status !== 0) {
    // Only report code locations. Never record assertion values or response data.
    row.locations = [...new Set((child.stdout ?? "").match(/[a-z0-9.-]+\.js:\d+:\d+/gi) ?? [])].slice(0,12);
    row.http = [...(child.stdout ?? "").matchAll(/^\s*(?:expected|actual): ([1-5]\d{2})\s*$/gm)].map(m=>m[1]);
    row.codes = [...new Set((child.stdout ?? "").match(/\b(?:P\d{4}|ERR_[A-Z_]+)\b/g) ?? [])].slice(0,8);
  }
  if (
    child.status === 0 &&
    !child.error &&
    counters.tests >= minimum &&
    counters.pass === counters.tests &&
    counters.fail === 0 &&
    counters.skipped === 0 &&
    counters.cancelled === 0 &&
    counters.todo === 0
  ) {
    row.status = "PASS";
  } else if (counters.skipped > 0 || counters.todo > 0 || counters.tests < minimum) {
    row.status = "INCOMPLETE";
  }
}

async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== "--isolated") {
    receipt.reason = "REQUIRES_EXPLICIT_ISOLATED_MODE";
    return;
  }
  stage = "local Docker";
  const endpoint = checked("docker", [
    "context",
    "inspect",
    "--format",
    "{{.Endpoints.docker.Host}}",
  ]);
  if (!/^(?:unix:\/\/\/|npipe:\/\/\/\/\.\/pipe\/)/u.test(endpoint)) throw new Error(stage);
  const docker = (args, env) => checked("docker", ["--host", endpoint, ...args], env);
  const image = "postgres:16-alpine";
  receipt.image = docker(["image", "inspect", "--format", "{{.Id}}", image]);
  const label = "tx-verification=" + randomUUID();
  const password = randomBytes(32).toString("hex");
  const url = (port, name) =>
    "postgresql://postgres:" + password + "@127.0.0.1:" + port + "/" + name;
  let temp,
    zod,
    attempted = false;
  try {
    stage = "input digest";
    receipt.inputSha256 = sources();
    receipt.typescript = checked(process.execPath, [
      "node_modules/typescript/bin/tsc",
      "--version",
    ]);
    stage = "temporary build";
    mkdirSync(dist, { recursive: true });
    if (lstatSync(dist).isSymbolicLink()) throw new Error(stage);
    temp = mkdtempSync(join(dist, "tx-verify-"));
    const modules = join(temp, "node_modules");
    mkdirSync(modules);
    // The validation package depends on zod. Only link the already installed dependency.
    const link = join(modules, "zod");
    symlinkSync(realpathSync(join(root, "packages/validation/node_modules/zod")), link, "junction");
    zod = link;
    for (const name of shared) {
      const source = join(root, "packages", name);
      const pkg = join(modules, "@student-care", name);
      build(name, source, join(pkg, "dist"));
      copyFileSync(join(source, "package.json"), join(pkg, "package.json"));
    }
    const compiled = join(temp, "compiled");
    build("api", api, compiled);
    stage = "start disposable PostgreSQL";
    const ports = [...new Set(required.map(([, port]) => port))];
    attempted = true;
    const id = docker(
      [
        "run",
        "--rm",
        "--pull=never",
        "-d",
        "--label",
        label,
        "--tmpfs",
        "/var/lib/postgresql/data",
        "-e",
        "POSTGRES_PASSWORD",
        ...ports.flatMap((port) => ["-p", "127.0.0.1:" + port + ":5432"]),
        image,
      ],
      { POSTGRES_PASSWORD: password },
    );
    if (!/^[a-f0-9]{64}$/u.test(id)) throw new Error(stage);
    stage = "wait for local PostgreSQL";
    for (let n = 0; ; n++) {
      const ready = run("docker", [
        "--host",
        endpoint,
        "exec",
        id,
        "pg_isready",
        "-U",
        "postgres",
        "-h",
        "127.0.0.1",
      ]);
      if (ready.status === 0) break;
      if (n >= 29) throw new Error(stage);
      await delay(500);
    }
    stage = "migrate disposable template";
    docker(["exec", id, "createdb", "-U", "postgres", "tx_template"]);
    checked(
      process.execPath,
      ["node_modules/prisma/build/index.js", "migrate", "deploy", "--config", "prisma7.config.ts"],
      { DATABASE_URL: url(55434, "tx_template") },
      api,
    );
    for (const [index, [name, port, database]] of required.entries()) {
      stage = "database:" + name;
      docker(["exec", id, "createdb", "-U", "postgres", "-T", "tx_template", database]);
      stage = "test:" + name;
      verifySuite(index, compiled, url(port, database));
    }
    stage = "unchanged input digest";
    if (sources() !== receipt.inputSha256) throw new Error(stage);
    receipt.status = receipt.suites.every((row) => row.status === "PASS") ? "PASS" : "FAIL";
  } finally {
    cleanup();
  }

  function cleanup() {
    try {
      if (attempted) {
        const owned = () => docker(["ps", "-aq", "--no-trunc", "--filter", "label=" + label]);
        const id = owned();
        if (id) {
          if (!/^[a-f0-9]{64}$/u.test(id)) throw new Error("ownership");
          docker(["stop", "--time", "5", id]);
          if (owned()) throw new Error("container remains");
        }
      }
    } catch {
      receipt.cleanup = "FAILED_CONTAINER";
    }
    try {
      if (temp) {
        if (dirname(temp) !== dist || lstatSync(temp).isSymbolicLink()) throw new Error("path");
        if (zod) unlinkSync(zod);
        rmSync(temp, { recursive: true, maxRetries: 3 });
      }
    } catch {
      receipt.cleanup = "FAILED_BUILD_DIRECTORY";
    }
    if (receipt.cleanup === "NOT_NEEDED") receipt.cleanup = "PASS";
    else receipt.status = "BLOCKED";
  }
}

try {
  await main();
} catch {
  receipt.status = "BLOCKED";
  receipt.reason = stage;
}
receipt.finished = new Date().toISOString();
process.stdout.write(JSON.stringify(receipt, null, 2) + "\n");
process.exitCode = receipt.status === "PASS" ? 0 : 1;
