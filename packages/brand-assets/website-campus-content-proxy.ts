import {
  CAMPUS_MEDIA_MIMES,
  parseCampusMediaRange,
  campusContentUuid,
  parseCampusMediaUpload,
  parseCampusMediaMetadata,
  parseCampusMediaCommand,
  parseCampusActivityDraft,
  parseCampusActivityCommand,
  parseCampusContentProjection,
  parseCampusMediaRow,
  parseCampusActivityRow,
  parsePublicCampusActivities,
  parseCampusContentLink,
  parseCampusContentLinks,
  parseCampusLibraryAttachments,
  type PublicCampusActivity,
  parseCampusIntroductionCommand,
  parseCampusIntroductionState,
  parsePublicCampusIntroductions,
  type PublicCampusIntroduction,
} from "../contracts/src/campus-content.ts";
import { CAMPUS_NAMES } from "../contracts/src/campus-directory.ts";
import { resolveWebsiteIdentity } from "../contracts/src/website-role.ts";
import { parseCampusGalleryDraft, parseCampusGalleryRow, parsePublicCampusGallery, type PublicCampusGallery } from "../contracts/src/campus-gallery.ts";
import {
  readWebsiteSession,
  clearWebsiteSessionCookies,
  websiteSameOrigin,
} from "../contracts/src/website-session.ts";
import { websiteCampusHeaders } from "../contracts/src/website-campus.ts";
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const MAX_FILE = 5242880;
function json(value: unknown, status = 200, headers = new Headers()) {
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "private, no-store");
  return new Response(JSON.stringify(value), { status, headers });
}
function failure(status: number, headers?: Headers) {
  return json(
    {
      error: {
        code: "CAMPUS_CONTENT_REQUEST_FAILED",
        message:
          status === 401
            ? "登录已失效，请重新登录。"
            : status === 403
              ? "当前账号无权管理所选校区的内容。"
              : status === 400
                ? "请核对填写内容和文件格式。"
                : status === 409
                  ? "内容、版本或引用已变化，请刷新后核对。"
                  : status === 413
                    ? "文件不能超过5MB。"
                    : status === 404
                      ? "内容不存在或服务尚未开通。"
                      : "内容服务暂时无法连接，请检查网络后重试。",
      },
    },
    status,
    headers,
  );
}
function origin(value: string | undefined) {
  try {
    const url = new URL(value ?? "");
    return url.pathname === "/" &&
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" &&
          ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)))
      ? url
      : undefined;
  } catch {
    return;
  }
}
async function bounded(
  source: Request | Response,
  max: number,
): Promise<Uint8Array> {
  const length = source.headers.get("content-length");
  if (length !== null && (!/^\d+$/u.test(length) || Number(length) > max))
    throw new Error("BODY_LIMIT");
  const reader = source.body?.getReader();
  if (!reader) return new Uint8Array();
  const parts: Uint8Array[] = [];
  let size = 0;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, 10000);
  let ended = false;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) {
        ended = true;
        break;
      }
      size += part.value.length;
      if (size > max) {
        await reader.cancel();
        throw new Error("BODY_LIMIT");
      }
      parts.push(part.value);
    }
  } finally {
    clearTimeout(timer);
    reader.releaseLock();
  }
  if (!ended || timedOut) throw new Error("BODY_READ_FAILED");
  const result = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    result.set(part, at);
    at += part.length;
  }
  return result;
}
const decoded = async (source: Request | Response, max: number) =>
  JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(
      await bounded(source, max),
    ),
  ) as unknown;
export async function forwardWebsiteCampusContent(
  request: Request,
  path: readonly string[],
  configuredOrigin: string | undefined,
): Promise<Response | undefined> {
  const staff = path[0] === "staff" && path[1] === "content";
  if (path[0] !== "content" && !staff) return;
  const method = request.method,
    tail = path.slice(staff?2:1),
    id = tail[1];
  const list = tail.length === 0 && method === "GET",
    upload = tail.length === 1 && tail[0] === "media" && method === "POST",
    metadata =
      tail.length === 2 &&
      tail[0] === "media" &&
      campusContentUuid(id) &&
      method === "PATCH",
    mediaCommand =
      tail.length === 3 &&
      tail[0] === "media" &&
      campusContentUuid(id) &&
      tail[2] === "command" &&
      method === "POST",
    download =
      tail.length === 3 &&
      tail[0] === "media" &&
      campusContentUuid(id) &&
      tail[2] === "file" &&
      method === "GET",
    activitySave =
      tail.length === 1 && tail[0] === "activities" && method === "POST",
    activityCommand =
      tail.length === 3 &&
      tail[0] === "activities" &&
      campusContentUuid(id) &&
      tail[2] === "command" &&
      method === "POST",
    galleryRead = tail.length === 1 && tail[0] === "gallery" && method === "GET",
    gallerySave = tail.length === 1 && tail[0] === "gallery" && method === "POST",
    galleryCommand = tail.length === 2 && tail[0] === "gallery" && tail[1] === "command" && method === "POST";
  const introRead = tail.length === 1 && tail[0] === "introductions" && method === "GET";
  const introWrite = tail.length === 1 && tail[0] === "introductions" && method === "POST";
  const linksRead=tail.length===1&&tail[0]==="links"&&method==="GET",
    linkTeacher=tail.length===3&&tail[0]==="teachers"&&campusContentUuid(id)&&tail[2]==="link"&&method==="POST",
    linkLibrary=tail.length===3&&tail[0]==="library"&&campusContentUuid(id)&&tail[2]==="link"&&method==="POST",
    attachments=staff&&tail.length===3&&tail[0]==="library"&&campusContentUuid(id)&&tail[2]==="attachments"&&method==="GET",
    attachmentFile=staff&&tail.length===4&&tail[0]==="library"&&campusContentUuid(id)&&tail[2]==="media"&&campusContentUuid(tail[3])&&method==="GET";
  if(staff&&!attachments&&!attachmentFile)return failure(404);
  if (
    !list &&
    !upload &&
    !metadata &&
    !mediaCommand &&
    !download &&
    !activitySave &&
    !activityCommand && !galleryRead && !gallerySave && !galleryCommand && !introRead && !introWrite && !linksRead && !linkTeacher && !linkLibrary && !attachments && !attachmentFile
  )
    return failure(404);
  const url = new URL(request.url);
  if (
    url.search ||
    url.hash ||
    [
      "x-tenant-id",
      "x-campus-id",
      "x-user-id",
      "x-actor-id",
      "x-member-id",
      "x-role",
      "x-roles",
      "x-campus-selection",
    ].some((h) => request.headers.has(h))
  )
    return failure(400);
  if (
    (method !== "GET" || request.headers.has("origin")) &&
    !websiteSameOrigin(request)
  )
    return failure(403);
  const base = origin(configuredOrigin);
  if (!base) return failure(503);
  const session = readWebsiteSession(
    request.headers.get("cookie"),
    staff?"student_care_session":"student_care_admin_session",
  );
  if (!session) return failure(401);
  const responseHeaders = new Headers(),
    headers = new Headers({
      accept: "application/json",
      authorization: "Bearer " + session.token,
      ...websiteCampusHeaders(request.headers.get("cookie")),
    });
  let body: Uint8Array | undefined,
    expectedId: string | undefined = id,
    expectedVersion = 0;
  if (method !== "GET") {
    const max = upload ? MAX_FILE : 32768,
      length = request.headers.get("content-length");
    if (length !== null && !/^\d+$/u.test(length)) return failure(400);
    if (length !== null && Number(length) > max) return failure(413);
    try {
      body = await bounded(request, max);
    } catch {
      return failure(413);
    }
    if (upload) {
      const mime = request.headers.get("content-type"),
        raw = request.headers.get("x-content-metadata");
      let meta: unknown;
      try {
        meta = JSON.parse(decodeURIComponent(raw ?? ""));
      } catch {
        return failure(400);
      }
      if (
        !raw ||
        raw.length > 2048 ||
        !record(meta) ||
        Object.keys(meta).length !== 3 ||
        !["id", "title", "expiresOn"].every((k) => Object.hasOwn(meta, k)) ||
        !body.length ||
        !parseCampusMediaUpload({ ...meta, mime, base64: "AAAA" })
      )
        return failure(400);
      expectedId = String(meta.id);
      headers.set("content-type", String(mime));
      headers.set("x-content-metadata", raw);
    } else {
      if (
        !/^application\/json(?:;|$)/iu.test(
          request.headers.get("content-type") ?? "",
        )
      )
        return failure(400);
      let value: unknown;
      try {
        value = JSON.parse(
          new TextDecoder("utf-8", { fatal: true }).decode(body),
        );
      } catch {
        return failure(400);
      }
      const parsed = metadata
        ? parseCampusMediaMetadata(value)
        : mediaCommand
          ? parseCampusMediaCommand(value)
          : linkTeacher ? parseCampusContentLink(value,"teacher")
          : linkLibrary ? parseCampusContentLink(value,"library")
          : gallerySave ? parseCampusGalleryDraft(value)
          : introWrite ? parseCampusIntroductionCommand(value)
          : activitySave
            ? parseCampusActivityDraft(value)
            : parseCampusActivityCommand(value);
      if (!parsed) return failure(400);
      expectedVersion = parsed.version;
      if ("id" in parsed) expectedId = parsed.id;
      headers.set("content-type", "application/json");
      body = new TextEncoder().encode(JSON.stringify(parsed));
    }
  }
  try {
    const identityHeaders = new Headers({
      accept: "application/json",
      authorization: "Bearer " + session.token,
      ...websiteCampusHeaders(request.headers.get("cookie")),
    });
    const check = await fetch(new URL("/me", base), {
      headers: identityHeaders,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (check.status === 401) {
      clearWebsiteSessionCookies(responseHeaders, request.url);
      return failure(401, responseHeaders);
    }
    if (!check.ok) return failure(503);
    const identity = await decoded(check, 262144);
    if (
      resolveWebsiteIdentity(record(identity) ? identity.data : undefined)
        ?.role !== (staff?"staff":"admin")
    )
      return failure(403);
    const upstream = await fetch(new URL((staff?"/":"/admin/") + path.join("/"), base), {
      method,
      headers,
      ...(body ? { body: body as BodyInit } : {}),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (!upstream.ok) {
      if (upstream.status === 401)
        clearWebsiteSessionCookies(responseHeaders, request.url);
      return failure(
        [400, 401, 403, 404, 409, 413, 429].includes(upstream.status)
          ? upstream.status
          : 503,
        responseHeaders,
      );
    }
    if (download || attachmentFile) {
      const mime = upstream.headers.get("content-type");
      if (!mime || !(CAMPUS_MEDIA_MIMES as readonly string[]).includes(mime))
        return failure(502);
      const bytes = await bounded(upstream, MAX_FILE);
      if (!bytes.length) return failure(502);
      const ext =
        mime === "image/jpeg"
          ? "jpg"
          : mime === "image/webp"
            ? "webp"
            : mime === "application/pdf"
              ? "pdf"
              : mime === "video/mp4" ? "mp4" : "png";
      return new Response(bytes as BodyInit, {
        headers: {
          "content-type": mime,
          "cache-control": "private, no-store",
          "x-content-type-options": "nosniff",
          "content-disposition":
            'attachment; filename="' + (attachmentFile?tail[3]!:id!).toLowerCase() + "." + ext + '"',
          "content-security-policy": "default-src 'none'; sandbox",
        },
      });
    }
    const payload = await decoded(upstream, 8388608);
    if (!record(payload) || !Object.hasOwn(payload, "data")) return failure(502);
    const hasGalleryPermission = galleryRead && Object.hasOwn(payload, "allowLegacyPresets");
    if (Object.keys(payload).length !== (hasGalleryPermission ? 2 : 1) ||
        (hasGalleryPermission && typeof payload.allowLegacyPresets !== "boolean")) {
      return failure(502);
    }
    if(linksRead){const value=parseCampusContentLinks(payload.data);return value?json({data:value},upstream.status,responseHeaders):failure(502);}
    if(attachments){const value=parseCampusLibraryAttachments(payload.data);return value?json({data:{attachments:value}},upstream.status,responseHeaders):failure(502);}
    if(linkTeacher||linkLibrary){
      const value=payload.data;
      if(!record(value)||Object.keys(value).length!==2||value.id!==id||value.version!==expectedVersion+1)return failure(502);
      return json({data:{id:value.id,version:value.version}},upstream.status,responseHeaders);
    }
    if (introRead || introWrite) {
      const introduction = parseCampusIntroductionState(payload.data);
      if (!introduction || (introWrite && introduction.introduction?.version !== expectedVersion + 1)) return failure(502);
      return json({ data: introduction }, upstream.status, responseHeaders);
    }
    if (galleryRead || gallerySave || galleryCommand) {
      const permission = hasGalleryPermission ? { allowLegacyPresets: payload.allowLegacyPresets } : {};
      if (galleryRead && payload.data === null) return json({data:null, ...permission}, upstream.status, responseHeaders);
      const gallery = parseCampusGalleryRow(payload.data);
      if (!gallery || (!galleryRead && gallery.version !== expectedVersion + 1)) return failure(502);
      return json({data:gallery, ...permission}, upstream.status, responseHeaders);
    }
    const parsed = list
      ? parseCampusContentProjection(payload.data)
      : activitySave || activityCommand
        ? parseCampusActivityRow(payload.data)
        : parseCampusMediaRow(payload.data);
    if (
      !parsed ||
      (!list &&
        (!("id" in parsed) ||
          parsed.id.toLowerCase() !== expectedId?.toLowerCase() ||
          !("version" in parsed) ||
          parsed.version < expectedVersion))
    )
      return failure(502);
    return json({ data: parsed }, upstream.status, responseHeaders);
  } catch {
    return failure(503);
  }
}

type PublicOptions = {
  contactChoices?: boolean;
  publicOrigin?: string | undefined;
  publicRef?: string | undefined;
};
class PublicContentFailure extends Error {
  readonly status: number;
  constructor(status: number) {
    super("Public content unavailable");
    this.status = status;
  }
}
async function publicRequest(
  path: string,
  options: PublicOptions,
  media?: { range: string | null; signal: AbortSignal },
) {
  const base = origin(options.publicOrigin);
  if (
    !base ||
    !options.publicRef ||
    !/^[A-Za-z0-9._~-]{1,128}$/u.test(options.publicRef)
  )
    throw new PublicContentFailure(503);
  const url = new URL(path, base);
  url.searchParams.set("public_ref", options.publicRef);
  const response = await fetch(url, {
    headers: {
      ...(path === "/public/content/introductions" ? {"x-campus-service": "1"} : {}),
      accept: path.includes("/media/")
        ? "image/png, image/jpeg, image/webp, video/mp4"
        : "application/json",
      ...(media?.range ? { range: media.range, "accept-encoding": "identity" } : {}),
    },
    cache: "no-store",
    redirect: "error",
    signal: media?.signal ?? AbortSignal.timeout(8000),
  });
  if (!response.ok && !(media?.range && response.status === 416)) {
    void response.body?.cancel().catch(() => {});
    throw new PublicContentFailure(response.status === 404 ? 404 : 503);
  }
  return response;
}

function rejectMedia(response: Response): never {
  void response.body?.cancel().catch(() => {});
  throw new PublicContentFailure(502);
}

function streamVideo(response: Response, length: number, headers: Headers, signal: AbortSignal) {
  const declared = response.headers.get("content-length");
  if (!response.body || !Number.isSafeInteger(length) || length < 1 || length > MAX_FILE ||
    (declared !== null && declared !== String(length)) ||
    (response.headers.get("content-encoding") ?? "identity") !== "identity") return rejectMedia(response);
  headers.set("content-length", String(length));
  let received = 0;
  const stream = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      received += chunk.byteLength;
      if (received > length) throw new Error("BODY_LIMIT");
      controller.enqueue(chunk);
    },
    flush() {
      if (received !== length) throw new Error("INCOMPLETE_BODY");
    },
  }), { signal });
  return new Response(stream, { status: response.status, headers });
}

function partialVideo(
  response: Response,
  requested: string,
  forwarded: string,
  headers: Headers,
  signal: AbortSignal,
) {
  const contentRange = response.headers.get("content-range") ?? "";
  const match = /^bytes (?:\d{1,7}-\d{1,7}|\*)\/([1-9]\d{0,6})$/u.exec(contentRange);
  const size = Number(match?.[1]);
  if (!match || size > MAX_FILE) return rejectMedia(response);
  const expected = parseCampusMediaRange(forwarded, size);
  if (response.status === 416) {
    if (expected || contentRange !== `bytes */${size}`) return rejectMedia(response);
  } else if (!expected || contentRange !== `bytes ${expected.start}-${expected.end}/${size}`) {
    return rejectMedia(response);
  }
  if (!expected || requested !== forwarded) {
    void response.body?.cancel().catch(() => {});
    headers.set("content-range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set("content-range", contentRange);
  return streamVideo(response, expected.end - expected.start + 1, headers, signal);
}
async function publicActivities(
  options: PublicOptions,
  includeVideo = false,
): Promise<PublicCampusActivity[]> {
  let response: Response;
  try {
    response = await publicRequest(includeVideo ? "/public/content/activities-with-media" : "/public/content/activities", options);
  } catch (error) {
    if (!includeVideo || !(error instanceof PublicContentFailure) || error.status !== 404) throw error;
    response = await publicRequest("/public/content/activities", options);
  }
  const payload = await decoded(response, 8388608);
  const data =
    record(payload) && Object.keys(payload).length === 1
      ? parsePublicCampusActivities(payload.data)
      : null;
  if (!data) throw new PublicContentFailure(502);
  return data;
}
export async function readPublishedCampusActivities(
  options: PublicOptions,
): Promise<{
  state: "READY" | "ERROR" | "NOT_CONFIGURED";
  activities: PublicCampusActivity[];
}> {
  if (!options.publicOrigin || !options.publicRef)
    return { state: "NOT_CONFIGURED", activities: [] };
  try {
    return { state: "READY", activities: await publicActivities(options, true) };
  } catch {
    return { state: "ERROR", activities: [] };
  }
}
export async function forwardWebsitePublicCampusContent(
  request: Request,
  path: readonly string[],
  options: PublicOptions,
): Promise<Response | undefined> {
  if (path[0] !== "public" || path[1] !== "content") return;
  const list = path.length === 3 && (path[2] === "activities" || path[2] === "activities-with-media"),
    gallery = path.length === 3 && path[2] === "gallery",
    introductions = path.length === 3 && path[2] === "introductions",
    introductionPhoto = path.length === 5 && path[2] === "introductions" && campusContentUuid(path[3]) && path[4] === "photo",
    image = path.length === 4 && path[2] === "media" && campusContentUuid(path[3]);
  if (request.method !== "GET" || (!list && !image && !gallery && !introductions && !introductionPhoto)) return failure(404);
  const url = new URL(request.url);
  if (
    url.search ||
    url.hash ||
    [
      "x-tenant-id",
      "x-campus-id",
      "x-user-id",
      "x-actor-id",
      "x-member-id",
      "x-role",
      "x-roles",
      "x-campus-selection",
    ].some((h) => request.headers.has(h))
  )
    return failure(400);
  try {
    if (gallery) return json({data:await publicGallery(options)});
    if (introductions) return json({ data: (await publicIntroductions(options)).introductions });
    if (list)
      return json({ data: { activities: await publicActivities(options, path[2] === "activities-with-media") } });
    const requested = image ? request.headers.get("range") : null;
    // A one-byte probe checks publication and size without forwarding an invalid range.
    const forwarded = requested === null || parseCampusMediaRange(requested, MAX_FILE)
      ? requested : "bytes=0-0";
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(8000)]);
    const response = await publicRequest(
        introductionPhoto ? "/public/content/introductions/" + path[3] + "/photo" : "/public/content/media/" + path[3],
        options,
        { range: forwarded, signal },
      ),
      mime = response.headers.get("content-type");
    const allowed = introductionPhoto ? ["image/png", "image/jpeg", "image/webp"] : ["image/png", "image/jpeg", "image/webp", "video/mp4"];
    if (!mime || !allowed.includes(mime)) return rejectMedia(response);
    const headers = new Headers({ "content-type": mime, "x-content-type-options": "nosniff", "cache-control": "no-store" });
    if (mime === "video/mp4") headers.set("accept-ranges", "bytes");
    if (response.status === 206 || response.status === 416) {
      if (mime !== "video/mp4" || requested === null || forwarded === null) return rejectMedia(response);
      return partialVideo(response, requested, forwarded, headers, signal);
    }
    if (response.status !== 200 || response.headers.has("content-range")) return rejectMedia(response);
    if (mime === "video/mp4" && requested === null && response.headers.has("content-length"))
      return streamVideo(response, Number(response.headers.get("content-length")), headers, signal);
    // Older upstreams return a full 200 even for ranges. Slice only after enforcing the file limit.
    const bytes = await bounded(response, MAX_FILE);
    if (!bytes.length) throw new PublicContentFailure(502);
    if (mime === "video/mp4") {
      if (requested !== null) {
        const range = parseCampusMediaRange(requested, bytes.length);
        if (!range) {
          headers.set("content-range", "bytes */" + bytes.length);
          return new Response(null, { status: 416, headers });
        }
        headers.set("content-range", `bytes ${range.start}-${range.end}/${bytes.length}`);
        headers.set("content-length", String(range.end - range.start + 1));
        return new Response(bytes.subarray(range.start, range.end + 1) as BodyInit, { status: 206, headers });
      }
    }
    return new Response(bytes as BodyInit, { headers });
  } catch (error) {
    return failure(error instanceof PublicContentFailure ? error.status : 503);
  }
}

async function publicGallery(options: PublicOptions): Promise<PublicCampusGallery> {
  const response = await publicRequest("/public/content/gallery", options), payload = await decoded(response, 32768);
  const result = record(payload) && Object.keys(payload).length === 1 ? parsePublicCampusGallery(payload.data) : undefined;
  if (!result) throw new PublicContentFailure(502);
  return result;
}
export async function readPublishedCampusGallery(options: PublicOptions): Promise<{state:"READY"|"ERROR"|"NOT_CONFIGURED";gallery:PublicCampusGallery|null}> {
  if (!options.publicOrigin || !options.publicRef) return {state:"NOT_CONFIGURED",gallery:null};
  try {return {state:"READY",gallery:await publicGallery(options)};} catch {return {state:"ERROR",gallery:null};}
}

async function publicIntroductions(options: PublicOptions) {
  // The website gateway forwards the path, but strips custom request headers.
  const published = () => publicRequest("/public/content/introductions", options);
  const response = options.contactChoices
    ? await publicRequest("/public/content/contact-campuses", options).catch(error => {
        if (error instanceof PublicContentFailure && error.status === 404) return published();
        throw error;
      })
    : await published();
  const payload = await decoded(response, 1048576);
  if (!record(payload) || Object.keys(payload).some(key => key !== "data" && !(options.contactChoices && key === "contactNames")))
    throw new PublicContentFailure(502);
  const introductions = parsePublicCampusIntroductions(payload.data);
  if (!introductions) throw new PublicContentFailure(502);
  const choices = payload.contactNames;
  const contactNames = Array.isArray(choices) ? CAMPUS_NAMES.filter(name => choices.includes(name)) : [];
  return { introductions, contactNames };
}

export async function readPublishedCampusIntroductions(options: PublicOptions): Promise<{
  introductions: PublicCampusIntroduction[];
  contactNames: string[];
  state: "READY" | "ERROR" | "NOT_CONFIGURED";
}> {
  if (!options.publicOrigin || !options.publicRef) return { introductions: [], contactNames: [], state: "NOT_CONFIGURED" };
  try { return { ...await publicIntroductions(options), state: "READY" }; }
  catch { return { introductions: [], contactNames: [], state: "ERROR" }; }
}
