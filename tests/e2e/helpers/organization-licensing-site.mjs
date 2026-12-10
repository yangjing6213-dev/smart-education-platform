/* global process, URL */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { access, mkdtemp, mkdir, readFile, rm, writeFile, symlink, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { startRoleSites } from "./website-role-fixture.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url));
async function readOptionalFile(path) {
  try { return await readFile(path, "utf8"); }
  catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

export async function localProductionSite(t, api, publicRef, { legacyAdmin = false, distDirs = {} } = {}) {
  const backend = new URL(api);
  if (
    backend.protocol !== "http:" ||
    backend.hostname !== "127.0.0.1" ||
    backend.username ||
    backend.password ||
    backend.pathname !== "/" ||
    backend.search ||
    backend.hash
  )
    throw new Error("A loopback-only synthetic API origin is required.");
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
  let cleanupPreview;
  for (const role of ["user", "admin"]) {
    const app = resolve(root, "apps", role + "-web");
    const alias = join(app, dist);
    if (role === "admin" && legacyAdmin) {
      const types = join(app, "next-env.d.ts");
      const previous = await readOptionalFile(types);
      await mkdir(alias);
      cleanupPreview = async () => {
        const current = await readOptionalFile(types);
        if (current?.includes(dist + "/dev/types/")) {
          if (previous === null) await unlink(types);
          else await writeFile(types, previous);
        }
        await rm(alias, { recursive: true, maxRetries: 3, retryDelay: 200 });
      };
      try {
        await writeFile(join(alias, "preview.tsconfig.json"), JSON.stringify({ extends: "../next.tsconfig.json" }));
      } catch (error) {
        await cleanupPreview();
        throw error;
      }
      continue;
    }
    const configuredBuild = role === "admin"
      ? process.env.TASK20_ADMIN_NEXT_DIST_DIR || process.env.TASK20_NEXT_ADMIN_DIST_DIR
      : process.env.TASK20_NEXT_USER_DIST_DIR;
    const build = distDirs[role] || configuredBuild || ".next";
    if (build !== ".next" && !/^\.next-[A-Za-z0-9_-]+$/u.test(build)) throw new Error("Invalid local Next build directory.");
    await access(join(app, build, "BUILD_ID"));
    await symlink(join(app, build), alias, win ? "junction" : "dir");
    t.after(() => unlink(alias));
  }
  try {
    return await startRoleSites(t, backend.origin, {
      root, run, publicRef, legacyAdmin,
      adminTsconfig: legacyAdmin ? dist + "/preview.tsconfig.json" : "next.tsconfig.json",
      distDirs: { admin: dist, user: dist },
    });
  } finally {
    if (cleanupPreview) t.after(cleanupPreview);
  }
}
