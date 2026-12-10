import assert from "node:assert/strict";

export function withWebsiteCampusSelection(config) {
  assert.equal(typeof config, "string");
  assert.equal((config.match(/proxy_pass_request_headers\s+off\s*;/gu) ?? []).length, 1, "Expected the existing private gateway");
  assert.equal((config.match(/proxy_pass\s+http:\/\/127\.0\.0\.1:14646\s*;/gu) ?? []).length, 1, "Unexpected API target");
  const headers = [...config.matchAll(/^\s*proxy_set_header\s+x-campus-selection\s+([^;]+);/gimu)];
  if (headers.length) {
    assert.equal(headers.length, 1, "Duplicate campus forwarding");
    assert.equal(headers[0][1].trim(), "$http_x_campus_selection", "Unexpected campus source");
    return config;
  }
  const anchor = /^([\t ]*)proxy_set_header Host \$server_name;$/gmu;
  assert.equal([...config.matchAll(anchor)].length, 1, "Unexpected private gateway header block");
  return config.replace(anchor, "$&\n$1proxy_set_header X-Campus-Selection $http_x_campus_selection;");
}

export function withWebsiteOrganizationSelection(config) {
  const scoped = withWebsiteCampusSelection(config);
  const existing = [...scoped.matchAll(/^\s*proxy_set_header\s+x-organization-selection\s+([^;]+);/gimu)];
  if (existing.length) {
    assert.equal(existing.length, 1);
    assert.equal(existing[0][1].trim(), "$http_x_organization_selection");
    return scoped;
  }
  return scoped.replace(/^([\t ]*)proxy_set_header Host \$server_name;$/gmu,
    "$&\n$1proxy_set_header X-Organization-Selection $http_x_organization_selection;");
}
