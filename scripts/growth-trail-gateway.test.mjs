import { URL } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { withCampusFileRoutes } from "./campus-file-gateway.mjs";
import { withGrowthTrailRoutes } from "./growth-trail-gateway.mjs";
import { trailActions } from "../packages/contracts/src/growth-trail.ts";
const config = (key) =>
  readFileSync(new URL("../docs/operations/trial-" + key + ".nginx.conf", import.meta.url), "utf8");
const mini = config("mini-api"),
  backend = config("web-backend");

test("reapplying either gateway update preserves all file and classroom routes", () => {
  for (const [kind, config] of [
    ["web", backend],
    ["mini", mini],
  ]) {
    for (const lineEnding of ["\n", "\r\n"]) {
      const source = config.replace(/\r?\n/gu, lineEnding);
      assert.equal(withGrowthTrailRoutes(source, kind), source);
      assert.equal(withCampusFileRoutes(source, kind), source);
    }
  }
});

function lookup(key, input) {
  const section = mini.split(key + " {")[1].split(/\r?\n}/)[0];
  for (const line of section.split(/\r?\n/u)) {
    const m = line.trim().match(/^"?~(\^.+\$)"?\s+"?([^";]+)"?;$/u);
    if (!m) continue;
    const match = new RegExp(m[1]).exec(input);
    if (match)
      return m[2]
        .replace("$request_uri", input)
        .replace(/\$(mini_path_before|mini_path_after)/g, (_, k) => match.groups?.[k] ?? "");
  }
  return "";
}
const policy = (method, path) =>
  lookup("$trial_mini_access", method + ":" + lookup("$trial_mini_shape", path));
const media = "/growth-trail/media/8d3153ef-c08d-49bc-beb5-bb3b6f5743fd";
test("growth trail uses session only, exact verbs and media routes, bounded binary chunks only", () => {
  for (const name of trailActions) {
    const path = "/growth-trail/" + name;
    assert.equal(policy("POST", path), "session");
    assert.equal(policy("GET", path), "");
    assert.equal(policy("POST", path + "?other=1"), "");
  }
  assert.equal(policy("GET", media), "session");
  assert.equal(policy("POST", media), "");
  assert.equal(policy("GET", media + "/parts/0"), "");
  assert.equal(policy("POST", media + "/parts/0"), "session");
  assert.equal(policy("POST", media + "/parts/000"), "");
  assert.equal(policy("POST", media + "/parts/1?admin=true"), "");
  const shape = lookup("$trial_mini_shape", media + "/parts/1");
  assert.equal(lookup("$trial_mini_media_ok", "POST:" + shape + ":application/octet-stream"), "1");
  assert.equal(lookup("$trial_mini_media", "POST:" + shape), "application/octet-stream");
  for (const config of [mini, backend]) {
    const rx = [
      ...config.matchAll(/location ~ "([^"]+)" \{([^}]+(?:\}[^\n}]+)?[\s\S]*?)\n {4}\}/gu),
    ].find((m) => new RegExp(m[1]).test(media + "/parts/4"));
    assert.ok(rx);
    assert.match(rx[2], /client_max_body_size 512k;/u);
    assert.match(rx[2], /proxy_set_header X-Campus-Selection /u);
    assert.match(rx[2], /proxy_set_header Authorization /u);
  }
  assert.match(backend, /proxy_set_header Range /u);
});

test("monthly display and private leave explanations survive header stripping on both gateways", () => {
  const display = "/guardian-relationships?include=display";
  assert.equal(policy("GET", display), "session");
  for (const target of [
    display + "&student=unused",
    display + "#extra",
    display.replace("?", "%3f"),
    display.toUpperCase(),
  ])
    assert.equal(policy("GET", target), "");
  assert.equal(policy("POST", display), "");
  assert.equal(policy("GET", "/guardian-relationships"), "session");
  for (const [kind, config] of [
    ["web", backend],
    ["mini", mini],
  ]) {
    const general = config.split("    location / {")[1].split(/\r?\n {4}\}/)[0];
    assert.match(general, /proxy_pass_request_headers off;/u);
    for (const [field, key] of [
      ["X-Leave-Note", "note"],
      ["X-Leave-Intervals", "intervals"],
    ]) {
      const variable = "$trial_" + kind + "_leave_" + key;
      assert.ok(general.includes("proxy_set_header " + field + " " + variable + ";"));
      const block = config.split(variable + " {")[1].split(/\r?\n\}/)[0];
      assert.match(block, /default "";/u);
      const rules = [...block.matchAll(/"~(\^.*\$)" 1;/gu)].map((m) => new RegExp(m[1]));
      const accepted = (value) => rules.some((rx) => rx.test(value));
      const id = media.split("/").at(-1);
      for (const path of [
        "GET:/parent/leave-requests",
        "GET:/staff/leave-requests",
        "POST:/parent/leave-requests",
        "POST:/parent/leave-requests/" + id + "/resubmit",
        "POST:/staff/leave-requests/" + id + "/review",
      ]) {
        assert.equal(accepted(path + ":1"), true);
        assert.equal(accepted(path + ":0"), false);
        assert.equal(accepted(path + "?other=1:1"), false);
      }
      assert.equal(accepted("GET:/me:1"), false);
    }
  }
});

test("deployed leave and guardian display mappings are forwarded exactly once", () => {
  for (const [kind, source] of [
    ["mini", mini],
    ["web", backend],
  ]) {
    const oldHeader =
      "        proxy_set_header X-Leave-Intervals $trial_" + kind + "_x_leave_intervals;";
    const display = '    "~^/guardian-relationships\\?include=display$" /guardian-relationships;';
    const original = source.replaceAll("\r\n", "\n");
    const combined = original
      .replace(/( *proxy_set_header X-Leave-Note [^;]+;)/u, (line) => oldHeader + "\n" + line)
      .replace("map $request_uri $trial_mini_shape {", (line) => line + "\n" + display);
    const merged = withGrowthTrailRoutes(combined, kind);
    assert.equal(merged, original);
    assert.equal(merged.match(/proxy_set_header X-Leave-Intervals /gu)?.length, 1);
    assert.equal(withGrowthTrailRoutes(merged, kind), merged);
  }
});

test("upgrade an existing publication map in place without duplicating protected paths",()=>{
  const old=mini.replace("report|upload|discard|review)", "report|upload|discard)");
  assert.notEqual(old,mini);
  assert.equal(withGrowthTrailRoutes(old,"mini"),mini);
  assert.equal(policy("POST","/growth-trail/review"),"session");
  assert.equal(policy("GET","/growth-trail/review"),"");
});
