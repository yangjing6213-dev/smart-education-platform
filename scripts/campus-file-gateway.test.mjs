import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { withCampusFileRoutes, withPublicCredentialRoutes } from "./campus-file-gateway.mjs";

const template = kind => readFileSync(new URL(
  "../docs/operations/trial-" + (kind === "mini" ? "mini-api" : "web-backend") + ".nginx.conf",
  import.meta.url,
), "utf8");

for (const kind of ["mini", "web"]) {
  test(kind + " file gateway retains private authorization and limits each upload route", () => {
    const config = template(kind);
    const output = withCampusFileRoutes(config, kind);
    assert.equal(output, config, "Checked-in templates must carry the released rules.");
    assert.equal(withCampusFileRoutes(output, kind), output);
    assert.equal((output.match(/client_max_body_size 64k;/g) ?? []).length, 1);
    assert.equal((output.match(/client_max_body_size 512k;/g) ?? []).length, kind === "web" ? 2 : 1);
    assert.equal((output.match(/client_max_body_size 10m;/g) ?? []).length, 1);
    assert.equal((output.match(/proxy_pass_request_headers off;/g) ?? []).length, kind === "web" ? 4 : 3);
    assert.equal((output.match(/proxy_set_header Authorization /g) ?? []).length, kind === "web" ? 4 : 3);
    assert.match(output, /proxy_set_header X-File-Campus \$trial_campus_\w+_scope;/);
    assert.match(output, /proxy_set_header X-Credential-Draft \$trial_campus_\w+_draft;/);
    assert.match(output, /proxy_set_header X-Photo-Version \$trial_campus_\w+_version;/);
  });
}
test("existing Mini gateway receives just the missing library rules exactly once", () => {
  const expected = template("mini");
  const before = expected.split("\n").filter(line => !line.includes("@library-") &&
    !line.includes("/staff/library/(?:resources|guides)(?:/@)?") &&
    !line.includes("/staff/content/library/@/attachments") &&
    !line.includes("/admin/library/items")).join("\n");
  assert.notEqual(before, expected);
  assert.equal(withCampusFileRoutes(before, "mini"), expected);
  assert.equal(withCampusFileRoutes(expected, "mini"), expected);
});

test("Mini restricts access by method, literal path, and MIME", () => {
  const mini = template("mini");
  assert.match(mini, /GET:@campus-managed-accounts session;/);
  assert.match(mini, /PATCH:@campus-managed-account-status session;/);
  assert.doesNotMatch(mini, /(?:GET|PATCH):\/identity\/managed-accounts/);
  assert.match(mini, /GET:\/admin\/learning-institution-setting\$/);
  assert.match(mini, /POST:\/admin\/learning-institution-setting\$/);
  assert.match(mini, /~\^POST:\/admin\/content\/files\/\(\?:guides\|resources\)\/@\/parts\/@:application\/octet-stream\$/);
  assert.match(mini, /~\^POST:\/admin\/content\/files\/\(\?:guides\|resources\)\/@\/parts\/@:" 0;/);
  assert.match(mini, /~\^POST:\/admin\/content\/files\/\(\?:guides\|resources\)\/@\/finish:\$" 1;/);
  assert.match(mini, /~\^POST:\/admin\/staff-credentials\/@\/photo:" 0;/);
  assert.doesNotMatch(mini, /@organization-public.*(?:credential|files)/);
});
test("public website forwards larger certificate photos through precisely the two certificate routes", () => {
  const baseline = "server {\n" +
    "    client_max_body_size 1m;\n" +
    "    location ^~ /api/admin/ {\n" +
    "        include /etc/nginx/website-proxy.inc;\n" +
    "        proxy_pass http://127.0.0.1:18522;\n" +
    "    }\n}\n";
  const staged = withPublicCredentialRoutes(baseline);
  assert.equal(withPublicCredentialRoutes(staged), staged);
  assert.equal((staged.match(/client_max_body_size 10m;/g) ?? []).length, 2);
  assert.equal((staged.match(/proxy_pass http:\/\/127\.0\.0\.1:18522;/g) ?? []).length, 3);
  assert.equal((staged.match(/include \/etc\/nginx\/website-proxy\.inc;/g) ?? []).length, 3);
  assert.match(staged, /location = \/api\/admin\/staff-credentials \{/);
  assert.match(staged, /location ~ "\^\/api\/admin\/staff-credentials\/.*\/photo\$" \{/);
  assert.throws(() => withPublicCredentialRoutes("server {}"), /public admin proxy/i);
  const template = readFileSync(new URL("../docs/operations/trial-web.nginx.conf", import.meta.url), "utf8");
  assert.equal(withPublicCredentialRoutes(template), template, "The public template must contain the matching rules.");
});

test("uncertain upload gateway layouts fail before modifying existing routes", () => {
  for (const kind of ["mini", "web"]) {
    const source = template(kind);
    assert.throws(() => withCampusFileRoutes(source.replace("client_max_body_size 512k;", ""), kind),
      /partial file gateway/i);
  }
});

test("only the private Logo upload location forwards the validated request ID and 512 KB body", () => {
  const config = withCampusFileRoutes(template("web"), "web");
  const logo = config.match(/location = \/licensing\/brand\/logo \{([\s\S]*?)\n    \}/u)?.[1] ?? "";
  assert.match(logo, /client_max_body_size 512k;/u);
  assert.match(logo, /proxy_pass_request_headers off;/u);
  assert.match(logo, /proxy_set_header X-Brand-Request-Id \$trial_campus_brand_logo_request;/u);
  assert.equal((config.match(/proxy_set_header X-Brand-Request-Id /gu) ?? []).length, 1);
});
test("Mini authorizes the dedicated UTF-8 text preview by its literal path", () => {
  assert.match(template("mini"), /~\^GET:\/admin\/content\/files\/\(\?:guides\|resources\)\(\?:\/@\/\(\?:file\|text\)\)\?\$" session;/u);
});
