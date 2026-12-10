import assert from "node:assert/strict";
import test from "node:test";
import { withWebsiteCampusSelection, withWebsiteOrganizationSelection } from "./web-campus-gateway.mjs";
test("organization gateway forwards the original selection exactly once", () => {
  const after=withWebsiteOrganizationSelection(before);
  assert.match(after,/X-Organization-Selection \$http_x_organization_selection;/u);
  assert.equal(withWebsiteOrganizationSelection(after),after);
  assert.throws(()=>withWebsiteOrganizationSelection(after.replace("$http_x_organization_selection","fixed")));
});
const before = "server {\n    location / {\n        proxy_pass_request_headers off;\n        proxy_set_header Host $server_name;\n        proxy_set_header Authorization $http_authorization;\n        proxy_pass http://127.0.0.1:14646;\n    }\n}\n";
test("private website gateway forwards the chosen campus while preserving every existing directive", () => {
  const after = withWebsiteCampusSelection(before);
  assert.equal(after.replace("        proxy_set_header X-Campus-Selection $http_x_campus_selection;\n", ""), before);
  assert.equal(withWebsiteCampusSelection(after), after);
});
test("gateway repair refuses unknown targets, duplicate scope headers or a forged source", () => {
  for (const text of [before.replace("14646", "12345"), before.replace("headers off", "headers on"), before.replace("Host $server_name", "Host example.invalid"), before.replace("Authorization", "X-Campus-Selection"), withWebsiteCampusSelection(before).replace("$http_x_campus_selection", "fixed-campus"), withWebsiteCampusSelection(before).replace("    }", "        proxy_set_header X-Campus-Selection $http_x_campus_selection;\n    }")]) assert.throws(() => withWebsiteCampusSelection(text));
});
