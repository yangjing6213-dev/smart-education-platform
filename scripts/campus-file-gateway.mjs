import assert from "node:assert/strict";
import process from "node:process";
import {growthPartPattern} from "./growth-trail-gateway.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const marker = "# Campus file and credential uploads";
const uuid = "[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}";
const index = "(?:0|[1-9][0-9]{0,11})";
const folders = "/admin/content/files/(?:guides|resources)";
const partPath = folders + "/" + uuid + "/parts/" + index;
const filePaths = folders + "(?:/" + uuid + "(?:/(?:finish|remove|file)|/parts/" + index + ")?)?";
const logoLocation = "    location = /licensing/brand/logo {";
const logoHeader = "$trial_campus_brand_logo_request";
const fallback = /^ {4}location \/ \{\n([\s\S]*?)^ {4}\}$/gm;
const credentialPath = "/admin/staff-credentials";
const photoPath = credentialPath + "/" + uuid + "/photo";
const credentialPaths = credentialPath + "(?:/" + uuid + "/photo)?";
const miniPart = folders + "/@/parts/@";
const miniPhoto = credentialPath + "/@/photo";
const images = "image/(?:png|jpeg|webp)";

function insertAfter(config, anchor, lines) {
  assert.equal(config.split(anchor).length, 2, "Unexpected gateway configuration: " + anchor);
  return config.replace(anchor, anchor + "\n" + lines.map(line => "    " + line).join("\n"));
}

function addMiniRoutes(config) {
  const matchPart = '"~^(?<campus_file_folder>' + folders + ")/" + uuid + "/parts/" + index + '$" "$campus_file_folder/@/parts/@";';
  config = insertAfter(config, "map $request_uri $trial_mini_shape {", [
    matchPart,
    '"~^/identity/managed-accounts\\?tenant_id=' + uuid + '$" @campus-managed-accounts;',
    '"~^/identity/managed-accounts/' + uuid + '/status\\?tenant_id=' + uuid + '$" @campus-managed-account-status;',
  ]);
  config = insertAfter(config, 'map "$request_method:$trial_mini_shape" $trial_mini_access {', [
    '"~^GET:' + folders + '(?:/@/(?:file|text))?$" session;',
    '"~^POST:' + folders + '(?:/@/(?:finish|remove|parts/@))?$" session;',
    '"~^PATCH:' + folders + '/@$" session;',
    '"~^GET:/admin/learning-institution-setting$" session;',
    '"~^POST:/admin/learning-institution-setting$" session;',
    '"~^GET:' + credentialPath + '(?:/@/photo)?$" session;',
    '"~^POST:' + credentialPath + '(?:/@/(?:photo|edit|void))?$" session;',
    '"~^POST:/admin/directory/classes/archive$" session;',
    '"~^POST:/staff/health-incidents/@/discard$" session;',
    '"~^POST:/guardian-binding/applications/@/withdraw$" session;',
    'GET:@campus-managed-accounts session;',
    'PATCH:@campus-managed-account-status session;',
  ]);
  config = insertAfter(config, 'map "$request_method:$trial_mini_shape:$http_content_type" $trial_mini_media_ok {', [
    '"~^POST:' + miniPart + ':application/octet-stream$" 1;',
    '"~^POST:' + miniPart + ':" 0;',
    '"~^POST:' + folders + '/@/finish:$" 1;',
    '"~^POST:' + miniPhoto + ":" + images + '$" 1;',
    '"~^POST:' + miniPhoto + ':" 0;',
    '"~^POST:' + credentialPath + ":" + images + '$" 1;',
  ]);
  const media = 'map "$request_method:$trial_mini_shape" $trial_mini_media {';
  const legacyMedia = "map $request_method $trial_mini_media {";
  if (config.includes(legacyMedia)) {
    config = config.replace(legacyMedia, media).replace(/^ {4}GET "";$/m, '    "~^GET:" "";');
  }
  return insertAfter(config, media, [
    '"~^POST:' + miniPart + '$" application/octet-stream;',
    '"~^POST:' + credentialPath + '(?:/@/photo)?$" $http_content_type;',
  ]);
}

function headerMaps(prefix, kind) {
  return [
    marker,
    "map " + '"$request_uri:$http_x_file_campus" ' + prefix + "_scope {",
    '    default "";',
    '    "~^' + filePaths + ":" + uuid + '$" $http_x_file_campus;',
    "}",
    'map "$request_method:$request_uri" ' + prefix + "_draft {",
    '    default "";',
    '    "~^POST:' + credentialPath + '$" $http_x_credential_draft;',
    "}",
    'map "$request_method:$request_uri:$http_x_photo_version" ' + prefix + "_version {",
    '    default "";',
    '    "~^POST:' + photoPath + ':[1-9][0-9]{0,14}$" $http_x_photo_version;',
    "}",
    'map "$request_method:$request_uri" ' + prefix + "_part {",
    "    default 0;",
    '    "~^POST:' + partPath + '$" 1;',
    "}",
    "map $request_uri " + prefix + "_credential {",
    "    default 0;",
    '    "~^' + credentialPaths + '$" 1;',
    "}",
    "",
    kind === "mini" ? "# The Mini server retains its method, MIME and authorization allowlists." : "# The private website backend admits only the existing website servers.",
    "",
  ].join("\n");
}

function upgradeInstalled(config, kind) {
  const photos = '    location ~ "^' + credentialPaths + '$" {';
  const start = config.indexOf(photos);
  assert.ok(start >= 0, "Partial file gateway configuration.");
  const end = config.indexOf("\n    }", start);
  assert.ok(end > start, "Partial file gateway configuration.");
  const room = config.slice(start, end);
  config = config.slice(0, start) +
    room.replace("client_max_body_size 3m;", "client_max_body_size 10m;") + config.slice(end);
  return kind === "mini"
    ? config.replace(folders + '(?:/@/file)?$" session;', folders + '(?:/@/(?:file|text))?$" session;')
    : config;
}

function withBrandLogoRoute(config) {
  const header = "        proxy_set_header X-Brand-Request-Id " + logoHeader + ";";
  if (config.includes(logoLocation) || config.includes(logoHeader)) {
    assert.ok(config.includes(logoLocation + "\n        client_max_body_size 512k;") &&
      config.includes(header) && config.includes("map $http_x_brand_request_id " + logoHeader + " {"),
    "Partial private logo gateway configuration.");
    return config;
  }
  const matches = [...config.matchAll(fallback)];
  assert.equal(matches.length, 1, "Expected one private fallback location.");
  const [original, body] = matches[0];
  assert.ok(body.includes("client_max_body_size 64k;") && body.includes("proxy_pass_request_headers off;") &&
    body.includes("proxy_set_header Authorization "), "Private logo upload requires the existing proxy controls.");
  const route = logoLocation + "\n" +
    body.replace("client_max_body_size 64k;", "client_max_body_size 512k;")
      .replace(/^( {8}proxy_set_header Content-Type [^;]+;\n)/m, "$1" + header + "\n") +
    "    }\n\n";
  const headerMap = "map $http_x_brand_request_id " + logoHeader + " {\n" +
    '    default "";\n    "~^' + uuid + '$" $http_x_brand_request_id;\n}\n\n';
  return headerMap + config.replace(original, () => route + original);
}

// Keep the Mini directory and legacy attachments as narrow as the file streams.
// Upload is private. Publishing is a separate authenticated admin operation.
function withLibraryRoutes(config) {
  const media = '"~^/staff/content/library/' + uuid + '/media/' + uuid + '$" @library-media;';
  const access = [
    '"~^GET:/staff/library/(?:resources|guides)(?:/@)?$" session;',
    '"~^GET:/staff/content/library/@/attachments$" session;',
    '"~^GET:@library-media$" session;',
    '"~^(?:GET|POST):/admin/library/items$" session;',
  ];
  if (config.includes("@library-media") || access.some(rule => config.includes(rule))) {
    for (const rule of [media, ...access])
      assert.equal(config.split(rule).length, 2, "Unexpected or incomplete Mini library rules.");
    return config;
  }
  const mapped = insertAfter(config, "map $request_uri $trial_mini_shape {", [media]);
  return insertAfter(mapped, 'map "$request_method:$trial_mini_shape" $trial_mini_access {', access);
}

export function withDec24Routes(source, kind) {
  const newline = source.includes("\r\n") ? "\r\n" : "\n";
  let config = source.replaceAll("\r\n", "\n");
  const history = "$trial_" + kind + "_dec24_leave_history";
  if (!config.includes("map \"$request_method:$request_uri:$http_x_leave_history\" " + history)) {
    const scoped = [...config.matchAll(fallback)];
    assert.equal(scoped.length, 1, "Expected one authenticated fallback.");
    const original = scoped[0][0];
    const header = "        proxy_set_header X-Leave-History " + history + ";\n";
    config = config.replace(original, () => original.replace("    location / {\n", "    location / {\n" + header));
    config = 'map "$request_method:$request_uri:$http_x_leave_history" ' + history + ' {\n    default "";\n    "GET:/staff/leave-requests:approved" approved;\n}\n\n' + config;
  }
  if (kind === "mini") {
    config = withLibraryRoutes(config.replaceAll("format=supply-v2$", "format=supply-v[23]$"));
    if (!config.includes("@published-campus-files")) {
      const prefix = "/staff/library/(?:resources|guides)/" + uuid + "/files";
      config = insertAfter(config, "map $request_uri $trial_mini_shape {", [
        '"~^' + prefix + '(?:/' + uuid + '(?:\\?download=1)?)?$" @published-campus-files;',
      ]);
      config = insertAfter(config, 'map "$request_method:$trial_mini_shape" $trial_mini_access {', [
        '"~^GET:@published-campus-files$" session;',
      ]);
    }
  }
  return config.replaceAll("\n", newline);
}

export function withCampusFileRoutes(source, kind) {
  assert.ok(kind === "mini" || kind === "web", "Select the Mini or private website gateway.");
  const newline = source.includes("\r\n") ? "\r\n" : "\n";
  const prefix = "$trial_campus_" + kind;
  let config = source.replaceAll("\r\n", "\n");
  if (config.includes(marker)) {
    config = upgradeInstalled(config, kind);
    const installedPart = config.includes('    location ~ "^' + growthPartPattern + '$" {') ? growthPartPattern : partPath;
    const part = config.indexOf('    location ~ "^' + installedPart + '$" {');
    const partEnd = config.indexOf("\n    }", part);
    assert.ok(part >= 0 && partEnd > part && config.slice(part, partEnd).includes("client_max_body_size 512k;"),
      "Partial file gateway configuration.");
    for (const anchor of [
      "client_max_body_size 10m;",
      "proxy_set_header X-File-Campus " + prefix + "_scope;",
      "proxy_set_header X-Credential-Draft " + prefix + "_draft;",
      "proxy_set_header X-Photo-Version " + prefix + "_version;",
    ]) assert.ok(config.includes(anchor), "Partial file gateway configuration.");
    return withDec24Routes(kind === "web" ? withBrandLogoRoute(config) : config, kind).replaceAll("\n", newline);
  }
  assert.ok(!config.includes(prefix), "Partial file gateway configuration.");
  if (kind === "mini") config = addMiniRoutes(config);
  const matches = [...config.matchAll(fallback)];
  assert.equal(matches.length, 1, "Expected one private fallback location.");
  const body = matches[0][1];
  for (const anchor of [
    "client_max_body_size 64k;", "proxy_pass_request_headers off;",
    "proxy_set_header Authorization ", "proxy_set_header Content-Type ",
  ]) assert.ok(body.includes(anchor), "The existing proxy controls must be set.");
  const headers =
    "        proxy_set_header X-File-Campus " + prefix + "_scope;\n" +
    "        proxy_set_header X-Credential-Draft " + prefix + "_draft;\n" +
    "        proxy_set_header X-Photo-Version " + prefix + "_version;\n";
  const fallbackBody = body.replace(/^( {8}proxy_set_header Content-Type [^;]+;\n)/m, "$1" + headers);
  const parts = '    location ~ "^' + partPath + '$" {\n' +
    "        if (" + prefix + "_part = 0) { return 404; }\n" +
    "        if ($http_content_type != application/octet-stream) { return 415; }\n" +
    fallbackBody.replace("client_max_body_size 64k;", "client_max_body_size 512k;") +
    "    }\n";
  const photos = '    location ~ "^' + credentialPaths + '$" {\n' +
    "        if (" + prefix + "_credential = 0) { return 404; }\n" +
    fallbackBody.replace("client_max_body_size 64k;", "client_max_body_size 10m;") +
    "    }\n";
  config = config.replace(fallback, () => parts + "\n" + photos + "\n    location / {\n" + fallbackBody + "    }");
  const staged = headerMaps(prefix, kind) + "\n" + config;
  return withDec24Routes(kind === "web" ? withBrandLogoRoute(staged) : staged, kind).replaceAll("\n", newline);
}

export function withPublicCredentialRoutes(source) {
  const newline = source.includes("\r\n") ? "\r\n" : "\n";
  const config = source.replaceAll("\r\n", "\n");
  const base = "    location = /api" + credentialPath + " {";
  const photo = '        location ~ "^/api' + photoPath + '$" {';
  if (config.includes(base) || config.includes(photo)) {
    const migrated = config
      .replace(base + "\n        client_max_body_size 3m;\n", base + "\n        client_max_body_size 10m;\n")
      .replace(photo + "\n            client_max_body_size 3m;\n", photo + "\n            client_max_body_size 10m;\n");
    assert.ok(migrated.includes(base + "\n        client_max_body_size 10m;\n") &&
      migrated.includes(photo + "\n            client_max_body_size 10m;\n"),
    "Partial website credential proxy configuration.");
    return migrated.replaceAll("\n", newline);
  }

  const fallback = /^( {4}location \^~ \/api\/admin\/ \{\n)([\s\S]*?)(^ {4}\})/gm;
  const matches = [...config.matchAll(fallback)];
  assert.equal(matches.length, 1, "Expected one public admin proxy.");
  const [, start, body, end] = matches[0];
  assert.match(body, /^ {8}proxy_pass http:\/\/[^\s;/]+;$/m, "The public admin proxy must retain its upstream.");
  assert.doesNotMatch(body, /location|client_max_body_size/, "Expected a simple public admin proxy.");
  const nestedProxy = body.replace(/^ {8}/gm, "            ");
  return config.replace(fallback, () =>
    base + "\n        client_max_body_size 10m;\n" + body + "    }\n\n" +
    start + photo + "\n            client_max_body_size 10m;\n" + nestedProxy + "        }\n" + body + end,
  ).replaceAll("\n", newline);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [kind, source, destination] = process.argv.slice(2);
  assert.ok(source && destination && process.argv.length === 5,
    "Usage: node scripts/campus-file-gateway.mjs mini|web|public ORIGINAL STAGED");
  const input = await readFile(source, "utf8");
  const result = kind === "public" ? withPublicCredentialRoutes(input) : withCampusFileRoutes(input, kind);
  await writeFile(destination, result, { flag: "wx", mode: 0o600 });
}
