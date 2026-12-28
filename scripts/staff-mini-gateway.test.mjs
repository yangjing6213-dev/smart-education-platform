import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { URL } from "node:url";

const config = readFileSync(new URL("../docs/operations/trial-mini-api.nginx.conf", import.meta.url), "utf8");
const uuid = "ae73791e-0134-4c60-9663-7ae76b5a2300";
function lookup(name, value) {
  const block = config.split(name + " {")[1].split(/\r?\n}\r?\n/)[0];
  for (const row of block.split(/\r?\n/)) {
    const match = row.trim().match(/^"?~(\^.+\$)"?\s+"?([^";]+)"?;$/);
    if (!match) continue;
    const groups = new RegExp(match[1]).exec(value);
    if (!groups) continue;
    return match[2].replace("$request_uri",value)
      .replace(/\$(mini_path_before|mini_path_after)/g, (_,key) => groups.groups?.[key] ?? "");
  }
  return "";
}
function policy(method, path) {
  return lookup("$trial_mini_access", method + ":" + lookup("$trial_mini_shape", path));
}

test("only authenticated GET may fetch files explicitly published to a library item", () => {
  const root = "/staff/library/resources/" + uuid + "/files";
  assert.equal(policy("GET",root),"session");
  assert.equal(policy("GET",root + "/" + uuid + "?download=1"),"session");
  assert.equal(policy("POST",root),"");
  assert.equal(policy("GET",root + "/" + uuid + "?download=2"),"");
  assert.equal(policy("GET","/staff/supply-requests?format=supply-v3"),"session");
});

test("teacher library requires the exact session route for lists, articles and older attachments", () => {
  const paths = ["/staff/content/library/" + uuid + "/attachments",
    "/staff/content/library/" + uuid + "/media/" + uuid];
  for (const group of ["resources", "guides"]) {
    const list = "/staff/library/" + group;
    paths.push(list, list + "/" + uuid, list + "/" + uuid + "/files", list + "/" + uuid + "/files/" + uuid);
  }
  const publish = "/admin/library/items";
  for (const path of [...paths, publish]) {
    assert.equal(policy("GET", path), "session", path);
    assert.equal(policy("POST", path), path === publish ? "session" : "");
    for (const method of ["PATCH", "DELETE", "PUT"]) assert.equal(policy(method, path), "");
    for (const suffix of ["?campus_id=x", "/", "/extra"])
      assert.equal(policy("GET", path + suffix), "");
  }
  for (const path of ["/admin/library/items/" + uuid, "/staff/library/other",
    "/staff/content/library/" + uuid + "/media/fake", "/staff/library/resources/name",
    "/staff/library/resources/" + uuid + "/attachments", "/staff/library/guides%2F" + uuid])
    assert.equal(policy("GET", path), "");
});

test("only GET with one public reference can read the campus choices", () => {
  const api = "/public/content/contact-campuses";
  assert.equal(policy("GET", api + "?public_ref=local-demo"), "public");
  assert.equal(policy("POST", api + "?public_ref=local-demo"), "");
  assert.equal(policy("GET", api), "");
  assert.equal(policy("GET", api + "?public_ref=local-demo&campus_id=x"), "");
  assert.equal(policy("GET", api + "?public_ref=a&public_ref=b"), "");
});

test("teacher routes require sessions and exact method and path", () => {
  const paths = [
    ["GET","/staff/care-records?format=care-v2"], ["GET","/parent/care-records?format=care-v2"],
    ["GET","/staff/care-records/"+uuid+"/photo"],["GET","/parent/care-records/"+uuid+"/photo"],
    ["GET","/admin/teacher-attendance/leaves"], ["GET","/staff/teacher-attendance/leaves"],
    ["POST","/staff/teacher-attendance/leaves"], ["POST","/admin/teacher-attendance/leaves/"+uuid+"/review"],
    ["GET","/staff/supply-requests?format=supply-v2"], ["GET","/admin/supply-requests?format=supply-v2"],
    ["POST","/staff/supply-requests?format=supply-v2"],
    ["POST","/admin/supply-requests/"+uuid+"/review?format=supply-v2"],
    ["POST","/staff/supply-requests/"+uuid+"/edit?format=supply-v2"],
    ["POST","/staff/supply-requests/"+uuid+"/command?format=supply-v2"],
    ["GET","/staff/care-records"],["GET","/parent/care-records"],
  ];
  for (const [method, path] of paths) {
    assert.equal(policy(method,path),"session",path);
    assert.equal(policy("DELETE",path),"");
    assert.equal(policy(method,path+"&campus_id=other"),"");
    assert.equal(policy(method,path.replace("/","/%2f")),"");
  }
  assert.equal(policy("POST","/admin/teacher-attendance/leaves"),"");
  assert.equal(policy("POST","/parent/care-records/"+uuid+"/photo"),"");
  assert.equal(policy("GET","/staff/supply-requests/"+uuid+"/edit?format=supply-v2"),"");
});

test("pickup self issuance is session-only and list v3 leaves staff preview unchanged", () => {
  const records = "/staff/pickup/records";
  assert.equal(policy("GET", records), "session");
  for (const verb of ["POST", "PUT", "PATCH", "DELETE"]) assert.equal(policy(verb, records), "");
  for (const suffix of ["?campus=other", "/", "/extra"]) assert.equal(policy("GET", records + suffix), "");
  const issue = "/parent/pickup/self-credential";
  assert.equal(policy("POST",issue),"session");
  for (const verb of ["GET","PATCH","PUT","DELETE"]) assert.equal(policy(verb,issue),"");
  for (const suffix of ["?bindingId=other","/","/extra"]) assert.equal(policy("POST",issue+suffix),"");
  for (const version of ["2","3"]) assert.equal(lookup("$trial_mini_pickup_contract","GET:/parent/pickup:"+version),version);
  assert.equal(lookup("$trial_mini_pickup_contract","GET:/parent/pickup:4"),"");
  assert.equal(lookup("$trial_mini_pickup_contract","POST:/staff/pickup/credentials/preview:2"),"2");
  assert.equal(lookup("$trial_mini_pickup_contract","POST:/staff/pickup/credentials/preview:3"),"");
});
