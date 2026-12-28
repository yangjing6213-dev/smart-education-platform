import { websiteCampusHeaders } from "../contracts/src/website-campus.ts";
import { resolveWebsiteIdentity } from "../contracts/src/website-role.ts";
import {
  clearWebsiteSessionCookies,
  readWebsiteSession,
  websiteSameOrigin,
} from "../contracts/src/website-session.ts";
import {
  authorList,
  authoredNotice,
  classActivity,
  noticeClass,
  noticeClasses,
  noticeId,
  noticeObject,
  noticeStamp,
} from "./website-notice-author.ts";

async function readJson(source: Request | Response, limit: number) {
  const reader = source.body?.getReader();
  if (!reader) throw Error();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let json = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      limit -= chunk.value.length;
      if (limit < 0) {
        await reader.cancel();
        throw Error();
      }
      json += decoder.decode(chunk.value, { stream: true });
    }
    return JSON.parse(json + decoder.decode()) as unknown;
  } finally {
    reader.releaseLock();
  }
}

function project(row: unknown) {
  if (
    !noticeObject(row) ||
    Object.keys(row).length !== 12 ||
    row.templateCode !== classActivity.templateCode ||
    row.target !== "CLASS" ||
    row.title !== classActivity.title ||
    row.body !== classActivity.body ||
    row.synthetic !== true ||
    !noticeStamp(row.createdAt) ||
    row.published !== (row.status === "PUBLISHED")
  )
    return null;
  return authoredNotice(row);
}

export async function forwardWebsiteNoticeAuthor(
  request: Request,
  path: readonly string[],
  origin: URL | undefined,
) {
  const responseHeaders = new Headers({ "cache-control": "private, no-store" });
  function fail(status: number) {
    if (status === 401) clearWebsiteSessionCookies(responseHeaders, request.url);
    return Response.json(
      { error: { code: "NOTICE_AUTHOR_FAILED" } },
      { status, headers: responseHeaders },
    );
  }
  const submit = path.length === 4 && noticeId(path[2]) && path[3] === "submit";
  const read = request.method === "GET";
  if (
    path[0] !== "staff" ||
    path[1] !== "notices" ||
    !(path.length === 2 || (submit && !read)) ||
    (!read && request.method !== "POST")
  )
    return fail(404);
  const url = new URL(request.url);
  if (
    url.search ||
    url.hash ||
    [
      "x-campus-selection",
      "x-tenant-id",
      "x-campus-id",
      "x-actor-id",
      "x-member-id",
      "x-user-id",
      "x-role",
      "x-roles",
    ].some((key) => request.headers.has(key))
  )
    return fail(400);
  if ((!read || request.headers.has("origin")) && !websiteSameOrigin(request)) return fail(403);
  const cookie = request.headers.get("cookie");
  const session = readWebsiteSession(cookie, "student_care_session");
  if (!session) return fail(401);
  if (!origin) return fail(503);
  let body: { version: number } | { templateCode: string; classRef: string; draftId?: string } | undefined;
  if (!read) {
    if (!request.headers.get("content-type")?.startsWith("application/json")) return fail(400);
    const value = await readJson(request, 4096).catch(() => null);
    if (!noticeObject(value)) return fail(400);
    if (submit) {
      if (
        Object.keys(value).length !== 1 ||
        !Number.isSafeInteger(value.version) ||
        Number(value.version) < 1
      )
        return fail(400);
      body = { version: Number(value.version) };
    } else {
      if (
        (Object.keys(value).length !== 2 && !(Object.keys(value).length === 3 && noticeId(value.draftId))) ||
        value.templateCode !== classActivity.templateCode ||
        !noticeClass(value.classRef)
      )
        return fail(400);
      body = { templateCode: classActivity.templateCode, classRef: value.classRef,
        ...(noticeId(value.draftId) ? { draftId: value.draftId } : {}) };
    }
  }
  const headers = {
    authorization: "Bearer " + session.token,
    accept: "application/json",
    ...websiteCampusHeaders(cookie),
  };
  async function invoke(route: string, payload?: unknown, expected = 200) {
    const response = await fetch(new URL(route, origin), {
      method: payload ? "POST" : "GET",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: { ...headers, ...(payload ? { "content-type": "application/json" } : {}) },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    });
    if (!response.ok)
      throw fail([400, 401, 403, 404, 409, 429].includes(response.status) ? response.status : 503);
    if (response.status !== expected) throw fail(502);
    const envelope = await readJson(response, 2097152);
    if (!noticeObject(envelope)) throw fail(502);
    return envelope.data;
  }
  try {
    const identity = resolveWebsiteIdentity(await invoke("/me"));
    if (identity?.role !== "staff" || !identity.noticeAuthor) return fail(403);
    const targets = await invoke("/staff/notices/targets");
    const classRefs = noticeObject(targets) && noticeClasses(targets.classRefs);
    if (!classRefs) return fail(502);
    if (body && "classRef" in body) {
      if (!classRefs.includes(body.classRef)) return fail(403);
      const created = project(await invoke("/staff/notices", body, 201));
      if (
        !created ||
        created.status !== "DRAFT" ||
        created.classRef !== body.classRef ||
        (body.draftId !== undefined && body.draftId !== created.id) ||
        created.version !== 1
      )
        return fail(502);
      return Response.json({ data: created }, { status: 201, headers: responseHeaders });
    }
    const rows = await invoke("/staff/notices");
    if (!Array.isArray(rows)) return fail(502);
    // Older institution announcements are never actionable in the class author workspace.
    const list = authorList({
      classRefs,
      notices: rows.filter((row) => row?.target !== "INSTITUTION").map(project),
    });
    if (!list) return fail(502);
    if (read) return Response.json({ data: list }, { headers: responseHeaders });
    const row = list.notices.find((n) => n.id === path[2]);
    if (!row) return fail(403);
    if (!body || body.version !== row.version || !["DRAFT", "RETURNED"].includes(row.status))
      return fail(409);
    const sent = project(await invoke("/staff/notices/" + row.id + "/submit", body));
    if (
      !sent ||
      sent.id !== row.id ||
      sent.status !== "SUBMITTED" ||
      sent.classRef !== row.classRef ||
      sent.version !== row.version + 1
    )
      return fail(502);
    return Response.json({ data: sent }, { headers: responseHeaders });
  } catch (error) {
    return error instanceof Response ? error : fail(503);
  }
}
