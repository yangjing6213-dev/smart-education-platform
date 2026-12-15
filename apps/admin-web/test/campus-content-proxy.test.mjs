/* global Request, Response, Headers, URL, ReadableStream, AbortController, TextDecoder */
import assert from "node:assert/strict";
import test from "node:test";
import {
  forwardWebsiteCampusContent,
  forwardWebsitePublicCampusContent,
} from "../../../packages/brand-assets/website-campus-content-proxy.ts";
import { fixtureFetch } from "../../../tests/e2e/helpers/website-role-fixture.mjs";
const id = "a1652000-0000-4000-8000-000000000001";
const row = {
  id,
  title: "虚构资料",
  mime: "image/png",
  sizeBytes: 4,
  checksum: "a".repeat(64),
  state: "PENDING",
  version: 1,
  expiresOn: null,
  updatedAt: "2026-12-01T00:00:00.000Z",
  references: [],
};
function request(path = "", method = "GET", body, headers = {}) {
  return new Request("https://site.example/api/admin/content" + path, {
    method,
    headers: {
      cookie: "student_care_session=" + "s".repeat(43),
      host: "site.example",
      ...(method !== "GET"
        ? { origin: "https://site.example", "content-type": "application/json" }
        : {}),
      ...headers,
    },
    ...(body !== undefined ? { body } : {}),
  });
}
const invoke = (req, path = ["content"], origin = "https://api.example") =>
  forwardWebsiteCampusContent(req, path, origin);

test("gallery reads only accept the server's boolean permission for the original institution photos", async () => {
  const original = globalThis.fetch;
  const read = (data) => {
    globalThis.fetch = fixtureFetch("admin", async () => Response.json(data));
    return invoke(request("/gallery"), ["content", "gallery"]);
  };
  try {
    for (const allowLegacyPresets of [true, false]) {
      const payload = { data: null, allowLegacyPresets };
      const response = await read(payload);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), payload);
    }
    assert.equal((await read({ data: null, allowLegacyPresets: "true" })).status, 502);
    assert.equal((await read({ data: null, allowLegacyPresets: true, other: 1 })).status, 502);
  } finally {
    globalThis.fetch = original;
  }
});

test("gallery and content links BFF preserves null configuration, explicit withdrawal, role and response field boundaries",async()=>{
  const original=globalThis.fetch;
  const hidden={configured:true,version:4,status:"UNPUBLISHED",photos:[]};
  try{
    globalThis.fetch=fixtureFetch("admin",async(url,init)=>{
      const target=new URL(url);assert.equal(target.pathname,"/admin/content/gallery");
      if(init.method==="GET")return Response.json({data:null});
      const input=JSON.parse(new TextDecoder().decode(init.body));assert.deepEqual(input,{version:0,photos:[{source:"preset",id:"encouragement",alt:"虚构标题"}]});
      return Response.json({data:{id,version:1,status:"DRAFT",draft:{...input,version:1},published:null,publishedVersion:0,updatedAt:"2026-12-01T00:00:00Z"}});
    });
    assert.deepEqual(await (await invoke(request("/gallery"),["content","gallery"])).json(),{data:null});
    assert.equal((await invoke(request("/gallery","POST",JSON.stringify({version:0,photos:[{source:"preset",id:"encouragement",alt:"虚构标题"}]})),["content","gallery"])).status,200);
    assert.equal((await invoke(request("/gallery","POST",JSON.stringify({version:0,photos:[],campusId:"forged"})),["content","gallery"])).status,400);
    globalThis.fetch=async(url,init)=>{assert.equal(new Headers(init.headers).get("authorization"),null);return Response.json({data:hidden});};
    const result=await forwardWebsitePublicCampusContent(new Request("https://site.example/api-local/public/content/gallery"),["public","content","gallery"],{publicOrigin:"https://api.example",publicRef:"synthetic"});
    assert.deepEqual(await result.json(),{data:hidden});
    globalThis.fetch=fixtureFetch("staff",async url=>{assert.equal(new URL(url).pathname,"/staff/content/library/"+id+"/attachments");return Response.json({data:{attachments:[{id,title:"虚构私有PDF",mime:"application/pdf",sizeBytes:100}]}});});
    const staff=await invoke(request(),["staff","content","library",id,"attachments"]);
    assert.equal(staff.status,200);
    assert.equal((await staff.json()).data.attachments[0].title,"虚构私有PDF");
    globalThis.fetch=fixtureFetch("parent",async()=>{throw new Error("must not reach business API");});
    assert.equal((await invoke(request(),["staff","content","library",id,"attachments"])).status,403);
    globalThis.fetch=fixtureFetch("admin",async()=>Response.json({data:{teachers:[],libraries:[],privateKey:"never expose"}}));
    assert.equal((await invoke(request("/links"),["content","links"])).status,502);
  }finally{globalThis.fetch=original;}
});

test("public content proxy injects only configured public scope and never forwards sessions or PDF", async () => {
  const original = globalThis.fetch,
    options = {
      publicOrigin: "https://api.example",
      publicRef: "public-synthetic-campus",
    };
  try {
    let calls = 0;
    globalThis.fetch = async (url, init) => {
      calls++;
      const target = new URL(url);
      assert.equal(target.searchParams.get("public_ref"), options.publicRef);
      const headers = new Headers(init.headers);
      assert.equal(headers.get("cookie"), null);
      assert.equal(headers.get("authorization"), null);
      if (target.pathname.endsWith("/activities"))
        return Response.json({ data: { activities: [] } });
      return new Response(new Uint8Array([1, 2]), {
        headers: { "content-type": "application/pdf" },
      });
    };
    const req = new Request(
      "https://site.example/api-local/public/content/activities",
      { headers: { cookie: "private-session" } },
    );
    const result = await forwardWebsitePublicCampusContent(
      req,
      ["public", "content", "activities"],
      options,
    );
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), { data: { activities: [] } });
    assert.equal(
      (
        await forwardWebsitePublicCampusContent(
          new Request(
            "https://site.example/api-local/public/content/activities?public_ref=other",
          ),
          ["public", "content", "activities"],
          options,
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await forwardWebsitePublicCampusContent(
          new Request(
            "https://site.example/api-local/public/content/media/" + id,
          ),
          ["public", "content", "media", id],
          options,
        )
      ).status,
      502,
    );
    assert.equal(calls, 2);
    globalThis.fetch = async () =>
      Response.json({ data: { activities: [], privateNotes: "private" } });
    assert.equal(
      (
        await forwardWebsitePublicCampusContent(
          req,
          ["public", "content", "activities"],
          options,
        )
      ).status,
      502,
    );
  } finally {
    globalThis.fetch = original;
  }
});
function readPublicVideo(range, signal) {
  const path = ["public", "content", "media", id];
  const headers = { cookie: "ignored", ...(range === undefined ? {} : {range}) };
  return forwardWebsitePublicCampusContent(
    new Request("https://site.example/api-local/" + path.join("/"), { headers, signal }),
    path, { publicOrigin: "https://api.example", publicRef: "synthetic" },
  );
}

test("two 1 KiB public video ranges transfer exactly 2 KiB upstream and recheck publication", async t => {
  const seen = [];
  let withdrawn = false;
  const size = 1024 * 1024;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const headers = new Headers(init.headers);
    assert.equal(new URL(url).searchParams.get("public_ref"), "synthetic");
    assert.equal(headers.get("cookie"), null);
    if (withdrawn) return new Response(null, {status: 404});
    const range = headers.get("range");
    const start = range === "bytes=4096-5119" ? 4096 : 0;
    const bytes = new Uint8Array(range ? 1024 : size).fill(start ? 2 : 1);
    seen.push({range, size: bytes.length});
    return new Response(bytes, {
      status: range ? 206 : 200,
      headers: { "content-type": "video/mp4",
        ...(range ? {"content-range": `bytes ${start}-${start + 1023}/${size}`} : {}) },
    });
  });
  for (const start of [0, 4096]) {
    const response = await readPublicVideo(`bytes=${start}-${start + 1023}`);
    assert.equal(response.status, 206);
    assert.equal(response.headers.get("content-range"), `bytes ${start}-${start + 1023}/${size}`);
    assert.equal(response.headers.get("content-length"), "1024");
    assert.equal(response.headers.get("cache-control"), "no-store");
    const bytes = new Uint8Array(await response.arrayBuffer());
    assert.equal(bytes.length, 1024);
    assert.equal(bytes[0], start ? 2 : 1);
  }
  assert.deepEqual(seen, [{range:"bytes=0-1023", size:1024}, {range:"bytes=4096-5119", size:1024}]);
  withdrawn = true;
  assert.equal((await readPublicVideo("bytes=0-1023")).status, 404);
});

test("public ranges fail closed on malformed, mismatched or oversized upstream data", async t => {
  let response;
  t.mock.method(globalThis, "fetch", async () => response);
  const partial = (extra = {}, bytes = [1, 2]) => new Response(new Uint8Array(bytes), {
    status: 206,
    headers: { "content-type": "video/mp4", "content-range": "bytes 0-1/10", ...extra },
  });
  for (const invalid of [
    {"content-type":"image/png"}, {"content-range":""}, {"content-range":"bytes 1-2/10"},
    {"content-range":"bytes 0-1/5242881"}, {"content-length":"3"}, {"content-encoding":"gzip"},
  ]) {
    response = partial(invalid);
    assert.equal((await readPublicVideo("bytes=0-1")).status, 502);
  }
  response = partial();
  assert.equal((await readPublicVideo()).status, 502);
  for (const bytes of [[1], [1, 2, 3]]) {
    response = partial({}, bytes);
    await assert.rejects((await readPublicVideo("bytes=0-1")).arrayBuffer());
  }
  response = new Response(null, {status:416, headers:{"content-type":"video/mp4","content-range":"bytes */10"}});
  const outside = await readPublicVideo("bytes=30-");
  assert.equal(outside.status, 416);
  assert.equal(outside.headers.get("content-range"), "bytes */10");
});

test("an upstream ignoring ranges is bounded and preserves suffix, open-ended and invalid requests", async t => {
  const seen = [];
  t.mock.method(globalThis, "fetch", async (_, init) => {
    seen.push(new Headers(init.headers).get("range"));
    return new Response(new Uint8Array([1,2,3,4]), {headers:{"content-type":"video/mp4"}});
  });
  for (const range of ["bytes=-2", "bytes=2-"]) {
    const response = await readPublicVideo(range);
    assert.equal(response.status, 206);
    assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [3,4]);
  }
  for (const range of ["bytes=3-1", "bytes=0-1,2-3", "bytes=4-", "bytes=-0"]) {
    const response = await readPublicVideo(range);
    assert.equal(response.status, 416);
    assert.equal(response.headers.get("content-range"), "bytes */4");
  }
  assert.deepEqual(seen.slice(0, 2), ["bytes=-2", "bytes=2-"]);
  assert.ok(!seen.includes("bytes=0-1,2-3"));
});

test("range playback streams before the final chunk and stops upstream on cancellation", {timeout:4000}, async t => {
  let cancelled = false;
  let upstreamSignal;
  t.mock.method(globalThis, "fetch", async (_, init) => {
    upstreamSignal = init.signal;
    return new Response(new ReadableStream({
      start(controller) { controller.enqueue(new Uint8Array([1])); },
      cancel() { cancelled = true; },
    }), {status:206, headers:{"content-type":"video/mp4", "content-range":"bytes 0-1/4"}});
  });
  const controller = new AbortController();
  const response = await readPublicVideo("bytes=0-1", controller.signal);
  const reader = response.body.getReader();
  assert.deepEqual((await reader.read()).value, new Uint8Array([1]));
  controller.abort();
  await assert.rejects(reader.read());
  assert.equal(upstreamSignal.aborted, true);
  assert.equal(cancelled, true);
});

test("content BFF enforces role, exact routes, same-origin and server-selected campus", async () => {
  const original = globalThis.fetch;
  try {
    for (const role of ["parent", "staff"]) {
      let calls = 0;
      globalThis.fetch = fixtureFetch(role, async () => {
        calls++;
        return Response.json({ data: { media: [], activities: [] } });
      });
      assert.equal((await invoke(request())).status, 403);
      assert.equal(calls, 0);
    }
    let calls = 0;
    globalThis.fetch = fixtureFetch("admin", async (url, options) => {
      calls++;
      assert.equal(new URL(url).pathname, "/admin/content");
      assert.equal(
        options.headers.get("authorization"),
        "Bearer " + "s".repeat(43),
      );
      assert.equal(options.headers.get("x-campus-selection"), id);
      return Response.json({ data: { media: [], activities: [] } });
    });
    assert.equal(
      (
        await invoke(
          request("", "GET", undefined, {
            cookie:
              "student_care_session=" +
              "s".repeat(43) +
              "; student_care_campus=" +
              id,
          }),
        )
      ).status,
      200,
    );
    for (const req of [
      request("?campusId=" + id),
      request("", "GET", undefined, { "x-tenant-id": id }),
      request("/media", "POST", "{}", { origin: "https://other.example" }),
    ]) {
      assert.equal(
        (
          await invoke(
            req,
            req.method === "POST" ? ["content", "media"] : ["content"],
          )
        ).status,
        req.method === "POST" ? 403 : 400,
      );
    }
    assert.equal(calls, 1);
    assert.equal(
      (await invoke(request(), ["content", "unexpected"])).status,
      404,
    );
    assert.equal(
      (await invoke(request(), ["content"], "http://remote.example")).status,
      503,
    );
  } finally {
    globalThis.fetch = original;
  }
});
test("content BFF validates uploads, binary downloads, versioned commands and bounded output without leaking internals", async () => {
  const original = globalThis.fetch;
  try {
    let posted;
    globalThis.fetch = fixtureFetch("admin", async (url, options) => {
      posted = { url: new URL(url), options };
      return Response.json({ data: row }, { status: 201 });
    });
    const metadata = encodeURIComponent(
      JSON.stringify({ id, title: "虚构资料", expiresOn: null }),
    );
    assert.equal(
      (
        await invoke(
          request("/media", "POST", new Uint8Array([1, 2, 3, 4]), {
            "content-type": "image/png",
            "x-content-metadata": metadata,
          }),
          ["content", "media"],
        )
      ).status,
      201,
    );
    assert.equal(posted.options.body.byteLength, 4);
    assert.equal(posted.options.headers.get("x-content-metadata"), metadata);
    assert.equal(
      (
        await invoke(
          request("/media", "POST", new Uint8Array(5242881), {
            "content-type": "image/png",
            "x-content-metadata": metadata,
          }),
          ["content", "media"],
        )
      ).status,
      413,
    );
    assert.equal(
      (
        await invoke(
          request(
            "/media/" + id + "/command",
            "POST",
            JSON.stringify({
              version: 1,
              action: "APPROVE",
              confirmed: true,
              tenantId: id,
            }),
          ),
          ["content", "media", id, "command"],
        )
      ).status,
      400,
    );
    for (const leaked of [
      { ...row, encryptedPayload: "secret" },
      { ...row, tenantId: id },
    ]) {
      globalThis.fetch = fixtureFetch("admin", async () =>
        Response.json({ data: leaked }),
      );
      const result = await invoke(
        request(
          "/media/" + id,
          "PATCH",
          JSON.stringify({
            version: 1,
            title: row.title,
            expiresOn: null,
            confirmed: true,
          }),
        ),
        ["content", "media", id],
      );
      assert.equal(result.status, 502);
      assert(!(await result.text()).includes("secret"));
    }
    globalThis.fetch = fixtureFetch(
      "admin",
      async () =>
        new Response(new Uint8Array([1, 2]), {
          headers: {
            "content-type": "application/pdf",
            "content-disposition": "inline; filename=unsafe.html",
          },
        }),
    );
    const download = await invoke(request("/media/" + id + "/file"), [
      "content",
      "media",
      id,
      "file",
    ]);
    assert.equal(download.status, 200);
    assert.equal(
      download.headers.get("content-disposition"),
      'attachment; filename="' + id + '.pdf"',
    );
    assert.equal(download.headers.get("cache-control"), "private, no-store");
    globalThis.fetch = fixtureFetch("admin", async () =>
      Response.json(
        { error: { message: "PRIVATE_SQL_OR_KEY" } },
        { status: 500 },
      ),
    );
    const failed = await invoke(request());
    assert.equal(failed.status, 503);
    assert(!(await failed.text()).includes("PRIVATE"));
    globalThis.fetch = async () => {
      throw new Error("Failed to fetch PRIVATE");
    };
    assert.equal((await invoke(request())).status, 503);
  } finally {
    globalThis.fetch = original;
  }
});
