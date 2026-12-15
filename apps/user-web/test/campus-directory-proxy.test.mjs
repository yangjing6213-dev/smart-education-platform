import assert from "node:assert/strict";
import { URL } from "node:url";
import test from "node:test";
import { forwardWebsiteCampus } from "../../../packages/brand-assets/website-campus-proxy.ts";
const { Request, Response, Headers } = globalThis;
const id = "00000000-0000-4000-8000-000000000001",
  other = "00000000-0000-4000-8000-000000000002",
  token = "a".repeat(43),
  base = "http://127.0.0.1:19000";
const make = (path, body) =>
  new Request("https://school.example.invalid/api-local/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      host: "school.example.invalid",
      origin: "https://school.example.invalid",
      cookie: "student_care_session=" + token,
      "content-type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
test("switching campus accepts only the authenticated catalog and never a caller-supplied tenant", async (t) => {
  const old = globalThis.fetch;
  t.after(() => (globalThis.fetch = old));
  let calls = 0;
  globalThis.fetch = async (url, init) => {
    calls++;
    assert.equal(new URL(url).pathname, "/identity/campuses");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer " + token);
    return Response.json({
      data: { campuses: [{ id, tenant_id: id, name: "四小校区" }], selected_id: id },
    });
  };
  const result = await forwardWebsiteCampus(
    make("identity/campus", { campus_id: id }),
    ["identity", "campus"],
    base,
  );
  assert.equal(result.status, 200);
  assert.ok(result.headers.get("set-cookie").includes("HttpOnly"));
  assert.ok(result.headers.get("set-cookie").includes(id));
  assert.equal(
    (
      await forwardWebsiteCampus(
        make("identity/campus", { campus_id: other }),
        ["identity", "campus"],
        base,
      )
    ).status,
    403,
  );
  const before = calls;
  assert.equal(
    (
      await forwardWebsiteCampus(
        make("identity/campus", { campus_id: id, tenant_id: id }),
        ["identity", "campus"],
        base,
      )
    ).status,
    400,
  );
  assert.equal(calls, before);
});
test("pending student saves are scoped to the current website account", async t => {
  const previous=globalThis.fetch;
  t.after(()=>{globalThis.fetch=previous;});
  let actor=id, writes=0;
  globalThis.fetch=async (url,init)=>{
    if(new URL(url).pathname==="/me")return Response.json({data:{
      actor_id:actor,display_name:"模拟老师",memberships:[{status:"ACTIVE",capabilities:["care:write"]}]
    }});
    if(init.method==="POST"){writes++;return Response.json({data:{saved:true}})}
    return Response.json({data:{campus:{id,tenant_id:other,name:"模拟校区"},classes:[],students:[],staff:[]}});
  };
  const get=async()=> {
    const r=await forwardWebsiteCampus(make("staff/directory"),["staff","directory"],base);
    assert.equal(r.status,200);
    return r.headers.get("x-directory-draft");
  };
  const first=await get();
  assert.match(first,/^[0-9a-f]{64}$/u);
  assert.equal(await get(),first);
  actor=other;
  assert.notEqual(await get(),first);
  const path="staff/directory/students/"+id, req=make(path,{version:0});
  req.headers.set("x-directory-draft",first);
  assert.equal((await forwardWebsiteCampus(req,path.split("/"),base)).status,409);
  assert.equal(writes,0);
});

test("student removal only accepts a scoped version and returns the save result", async (t) => {
  const previous = globalThis.fetch;
  t.after(() => (globalThis.fetch = previous));
  const path = "staff/directory/students/" + id + "/remove";
  let writes = 0;
  globalThis.fetch = async (url, init) => {
    if (new URL(url).pathname === "/me")
      return Response.json({
        data: {
          actor_id: id,
          display_name: "模拟老师",
          memberships: [{ status: "ACTIVE", capabilities: ["care:write"] }],
        },
      });
    writes++;
    assert.equal(new URL(url).pathname, "/" + path);
    assert.deepEqual(JSON.parse(init.body), { version: 1 });
    return Response.json({ data: { saved: true } });
  };
  const remove = (body) => forwardWebsiteCampus(make(path, body), path.split("/"), base);
  assert.equal((await remove({ version: 1 })).status, 200);
  assert.equal((await remove({ version: 1, tenant_id: other })).status, 400);
  assert.equal((await remove({ version: -1 })).status, 400);
  assert.equal(writes, 1);
});

test("wrong role, forged scope header and cross-origin writes cannot reach directory business routes", async (t) => {
  const old = globalThis.fetch;
  t.after(() => (globalThis.fetch = old));
  const seen = [];
  globalThis.fetch = async (url) => {
    seen.push(new URL(url).pathname);
    return Response.json({
      data: {
        actor_id: id,
        display_name: "虚构家长",
        memberships: [{ status: "ACTIVE", capabilities: ["binding:read"] }],
      },
    });
  };
  assert.equal(
    (await forwardWebsiteCampus(make("staff/directory"), ["staff", "directory"], base)).status,
    403,
  );
  assert.deepEqual(seen, ["/me"]);
  const forged = make("staff/directory");
  forged.headers.set("x-campus-selection", id);
  assert.equal((await forwardWebsiteCampus(forged, ["staff", "directory"], base)).status, 400);
  const cross = make("parent/directory/contact", { phone: "00000000000", version: 1 });
  cross.headers.set("origin", "https://other.invalid");
  assert.equal(
    (await forwardWebsiteCampus(cross, ["parent", "directory", "contact"], base)).status,
    403,
  );
  assert.deepEqual(seen, ["/me"]);
});
