import process from "node:process";
import { URL } from "node:url";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const template = await readFile(
  new URL("../../docs/operations/trial-mini-api.nginx.conf", import.meta.url),
  "utf8",
);
const rows = template.split(/\r?\n/);
const shape = rows.filter(
  (x) => x.includes("/licensing/public/") || x.includes("/licensing/public-ref/"),
);
const access = rows.filter(
  (x) => x.includes("/licensing/public-entry") || x.includes("/licensing/(?:"),
);
const media = rows.filter((line) => line.trim() === "~^POST:/licensing/entry-code:$ 1;");
assert.equal(media.length, 1);
const headers = [...new Set(rows.filter((x) =>
  /^\s*proxy_set_header X-(?:Organization|Campus)-Selection /.test(x),
))];
assert.equal(shape.length, 2);
assert.equal(access.length, 3);
assert.equal(headers.length, 2);

export function withMiniLicensingRoutes(config) {
  const newline = config.includes("\r\n") ? "\r\n" : "\n";
  const lines = config.split(/\r?\n/);
  function anchor(text) {
    const matches = lines.flatMap((line, index) => (line.trim() === text ? [index] : []));
    assert.equal(matches.length, 1, "Unexpected Mini gateway anchor: " + text);
    return matches[0];
  }
  const validRules = new Set([...shape, ...access, ...media].map((x) => x.trim()));
  for (const line of lines) {
    if (
      !line.trimStart().startsWith("#") &&
      /\/licensing\/|@organization-(?:reference|public)/.test(line)
    )
      assert.ok(
        validRules.has(line.trim()),
        "An existing licensing rule requires manual reconciliation.",
      );
  }
  function insert(after, additions) {
    const position = anchor(after) + 1;
    const missing = additions.filter((expected) => {
      const matches = lines.filter((line) => line.trim() === expected.trim());
      assert.ok(matches.length <= 1, "Duplicate Mini gateway rule or header.");
      return !matches.length;
    });
    lines.splice(position, 0, ...missing);
  }
  insert("map $request_uri $trial_mini_shape {", shape);
  insert('map "$request_method:$trial_mini_shape" $trial_mini_access {', access);
  insert('map "$request_method:$trial_mini_shape:$http_content_type" $trial_mini_media_ok {', media);
  const proxies = lines.flatMap((line, i) => line.trim() === "proxy_set_header Host $server_name;" ? [i] : []);
  assert.ok(proxies.length, "Missing Mini proxy location.");
  for (const start of proxies.reverse()) {
    const end = lines.findIndex((line, i) => i > start && !/^\s*proxy_set_header /.test(line));
    assert.ok(end > start, "Incomplete Mini proxy location.");
    const existing = lines.slice(start + 1, end);
    const missing = headers.filter(expected => {
      const name = expected.trim().split(/\s+/)[1].toLowerCase();
      const matches = existing.filter(row => row.trim().split(/\s+/)[1]?.toLowerCase() === name);
      assert.ok(matches.length <= 1 && matches.every(row =>
          row.trim() === expected.trim() ||
          (name === "x-campus-selection" &&
            row.trim() === "proxy_set_header X-Campus-Selection $trial_mini_campus_selection;")
        ),
        "Unexpected scope header forwarding.");
      return !matches.length;
    });
    lines.splice(start + 1, 0, ...missing);
  }
  return lines.join(newline);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [source, destination] = process.argv.slice(2);
  if (process.argv.length !== 4)
    throw new Error("Usage: node scripts/licensing/mini-gateway.mjs CURRENT_COPY NEW_COPY");
  const patched = withMiniLicensingRoutes(await readFile(source, "utf8"));
  await writeFile(destination, patched, { flag: "wx", mode: 0o600 });
}
