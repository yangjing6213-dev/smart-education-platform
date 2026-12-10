/* global process, URL */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { access, mkdtemp, mkdir, writeFile, symlink, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { startRoleSites } from "./website-role-fixture.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url));
export async function localProductionSite(t, api, publicRef) {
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
  for (const role of ["user", "admin"]) {
    const app = resolve(root, "apps", role + "-web");
    await access(join(app, ".next", "BUILD_ID"));
    const alias = join(app, dist);
    await symlink(join(app, ".next"), alias, win ? "junction" : "dir");
    t.after(() => unlink(alias));
  }
  return startRoleSites(t, backend.origin, {
    root,
    run,
    publicRef,
    distDirs: { admin: dist, user: dist },
  });
}
