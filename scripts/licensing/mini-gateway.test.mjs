import { URL } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { withMiniLicensingRoutes } from "./mini-gateway.mjs";

const current = await readFile(
  new URL("../../docs/operations/trial-mini-api.nginx.conf", import.meta.url),
  "utf8",
);
const original = current
  .split(/\r?\n/)
  .filter(
    (line) =>
      !line.includes("/licensing/") &&
      !line.includes("@organization-public") &&
      !line.includes("X-Organization-Selection"),
  )
  .join("\n");

test("adds only the exact Mini recovery and public controls to a copy of an installed gateway, preserving existing business routes", () => {
  const installed = original.replace(
    "    default denied;",
    '    default denied;\n    "~^GET:/existing-business$" session;',
  );
  const patched = withMiniLicensingRoutes(installed);
  assert.match(patched, /existing-business/);
  assert.equal(withMiniLicensingRoutes(patched), patched);
  assert.equal(withMiniLicensingRoutes(current), current);
  assert.match(patched, /X-Organization-Selection \$http_x_organization_selection;/);
  assert.ok(!patched.includes("/licensing/owner"));
  assert.ok(!patched.includes("invites/accept"));
  assert.ok(patched.includes('"~^POST:/licensing/(?:select|redeem|entry-code)$" session;'));
  assert.ok(patched.includes("~^POST:/licensing/entry-code:$ 1;"));
  const deployed = installed.replaceAll("X-Campus-Selection $http_x_campus_selection;", "X-Campus-Selection $trial_mini_campus_selection;");
  const upgraded = withMiniLicensingRoutes(deployed);
  assert.equal(withMiniLicensingRoutes(upgraded), upgraded);
  assert.equal(upgraded.split("X-Campus-Selection $trial_mini_campus_selection;").length, 4);
  assert.equal(upgraded.split("X-Organization-Selection $http_x_organization_selection;").length, 4);
  assert.throws(() => withMiniLicensingRoutes(deployed.replace("$trial_mini_campus_selection;", "fixed;")));
  assert.ok(upgraded.includes('"~^POST:@public-contact$" public;'));
  assert.throws(() =>
    withMiniLicensingRoutes(
      installed.replace("map $request_uri $trial_mini_shape {", "map $uri $other {"),
    ),
  );
  assert.throws(() =>
    withMiniLicensingRoutes(
      installed.replace(
        "proxy_set_header Host $server_name;",
        "proxy_set_header Host $server_name;\n        proxy_set_header X-Organization-Selection fixed;",
      ),
    ),
  );
});
