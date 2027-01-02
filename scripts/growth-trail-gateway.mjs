import assert from "node:assert/strict";

const id = "[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}";
const part = "/growth-trail/media/" + id + "/parts/(?:0|[1-9][0-9]{0,10})";
const oldPart =
  "/admin/content/files/(?:guides|resources)/" +
  id.replace("-4[", "-[1-8][") +
  "/parts/(?:0|[1-9][0-9]{0,11})";
export const growthPartPattern = "(?:" + oldPart + "|" + part + ")";

// Pure transformation. Do not install a gateway or replace existing targets from this script.
export function withGrowthTrailRoutes(config, kind) {
  assert.ok(kind === "mini" || kind === "web");
  const newline = config.includes("\r\n") ? "\r\n" : "\n";
  let source = config.replaceAll("\r\n", "\n");
  const replace = (oldLine, newLine) => {
    if (source.includes(newLine)) return;
    assert.equal(
      source.split(oldLine).length,
      2,
      "Missing or duplicate gateway anchor: " + oldLine,
    );
    source = source.replace(oldLine, () => newLine);
  };
  // Earlier gateways supplied the interval header and the display alias separately.
  // Replace those exact directives before installing the unified rules below.
  source = source.replace(
    "        proxy_set_header X-Leave-Intervals $trial_" + kind + "_x_leave_intervals;\n",
    "",
  );
  if (kind === "mini")
    source = source.replace(
      '    "~^/guardian-relationships\\?include=display$" /guardian-relationships;\n',
      "",
    );
  const after = (anchor, line) => {
    // Other modules can add entries before an existing rule in the same map.
    const start=source.indexOf(anchor);
    if(start>=0 && source.slice(start,source.indexOf("\n}",start)).includes("\n    "+line+"\n"))return;
    replace(anchor, anchor + "\n    " + line);
  };
  const uuid = id.replace("-4[", "-[1-8][");
  // A gateway strips all request headers. Forward only known opt-in values on leave routes.
  const leaveMaps = ["note", "intervals"]
    .map((name) =>
      [
        'map "$request_method:$request_uri:$http_x_leave_' +
          name +
          '" $trial_' +
          kind +
          "_leave_" +
          name +
          " {",
        '    default "";',
        '    "~^GET:/(?:parent|staff)/leave-requests:1$" 1;',
        '    "~^POST:/parent/leave-requests(?:/' +
          uuid +
          '/(?:acknowledge|resubmit|withdraw))?:1$" 1;',
        '    "~^POST:/staff/leave-requests/' + uuid + '/review:1$" 1;',
        "}",
      ].join("\n"),
    )
    .join("\n");
  const beforePickup =
    'map "$request_method:$request_uri:$http_x_pickup_contract" $trial_' +
    kind +
    "_pickup_contract {";
  replace(beforePickup, leaveMaps + "\n" + beforePickup);
  after(
    "        proxy_set_header X-Pickup-Contract $trial_" + kind + "_pickup_contract;",
    "    proxy_set_header X-Leave-Note $trial_" +
      kind +
      "_leave_note;\n        proxy_set_header X-Leave-Intervals $trial_" +
      kind +
      "_leave_intervals;",
  );
  const partLocation = '    location ~ "^' + growthPartPattern + '$" {';
  replace('    location ~ "^' + oldPart + '$" {', partLocation);
  after(
    'map "$request_method:$request_uri" $trial_campus_' + kind + "_part {",
    '"~^POST:' + part + '$" 1;',
  );
  if (kind === "mini") {
    source=source.replace('report|upload|discard)$" session;', 'report|upload|discard|review)$" session;');
    after(
      "map $request_uri $trial_mini_shape {",
      '"~^' + part + '$" @trail-part;\n    "~^/growth-trail/media/' + id + '$" @trail-media;',
    );
    after(
      'map "$request_method:$trial_mini_shape" $trial_mini_access {',
      '"~^POST:/growth-trail/(?:feed|detail|publish|remove|like|comment|edit-comment|remove-comment|report|upload|discard|review)$" session;\n    "~^POST:@trail-part$" session;\n    "~^GET:@trail-media$" session;',
    );
    after(
      '    "~^/growth-trail/media/' + id + '$" @trail-media;',
      '"~^/guardian-relationships\\?include=display$" @guardian-display;',
    );
    after('    "~^GET:@trail-media$" session;', '"~^GET:@guardian-display$" session;');
    after(
      'map "$request_method:$trial_mini_shape:$http_content_type" $trial_mini_media_ok {',
      '"~^POST:@trail-part:application/octet-stream$" 1;\n    "~^POST:@trail-part:" 0;',
    );
    after(
      'map "$request_method:$trial_mini_shape" $trial_mini_media {',
      '"~^POST:@trail-part$" application/octet-stream;',
    );
  } else {
    // Preserve the trusted same-origin server's campus selection and single byte ranges.
    const anchor = 'map "$request_method:$request_uri" $trial_campus_web_part {';
    // Insert before the existing block, independent of its other routes.
    replace(
      anchor,
      'map $request_uri $trail_web_range {\n    default "";\n    "~^/growth-trail/media/' +
        id +
        '$" $http_range;\n}\n' +
        anchor,
    );
    for (const opening of [partLocation, "    location / {"]) {
      const start = source.indexOf(opening),
        end = source.indexOf("\n    }", start);
      assert.ok(start >= 0 && end > start);
      const block = source.slice(start, end);
      assert.ok(
        block.includes("proxy_pass_request_headers off;") &&
          block.includes("proxy_set_header Authorization "),
      );
      const lines = [];
      if (!block.includes("proxy_set_header X-Campus-Selection "))
        lines.push("X-Campus-Selection $http_x_campus_selection;");
      if (opening !== partLocation && !block.includes("proxy_set_header Range "))
        lines.push("Range $trail_web_range;");
      if (lines.length)
        source =
          source.slice(0, end) +
          lines.map((line) => "\n        proxy_set_header " + line).join("") +
          source.slice(end);
    }
  }
  return source.replaceAll("\n", newline);
}
