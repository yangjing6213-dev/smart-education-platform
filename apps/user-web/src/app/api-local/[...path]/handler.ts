import { isPublishedFileName, isPublishedFileNames } from "../../../../../../packages/contracts/src/campus-files.ts";
import { monthlyWriter, validMonthlyTarget } from "../../../../../../packages/contracts/src/monthly-feedback.ts";
import { parseMonthlyReportFields } from "../../../../../../packages/contracts/src/report-fields.ts";
import { parseUnavailableDailyDiscard, parseWorkbenchDraftDiscard } from "../../../../../../packages/contracts/src/workbench-draft.ts";
import { forwardWebsiteFeeCollections } from "../../../../../../packages/brand-assets/website-fee-collections-proxy.ts";
import {forwardWebsiteGovernance} from "../../../../../../packages/brand-assets/website-campus-governance-proxy.ts";
import {forwardWebsiteLearningSessions} from "../../../../../../packages/brand-assets/website-learning-session-proxy.ts";
import { parseParentLearningProjection } from "../../../local-synthetic/parent-learning-invite-client.ts";
import { forwardWebsiteNoticeAuthor } from "../../../../../../packages/brand-assets/website-notice-author-proxy.ts";
import {forwardWebsitePublicCampusContent,forwardWebsiteCampusContent} from "../../../../../../packages/brand-assets/website-campus-content-proxy.ts";
import { forwardWebsiteCampus } from "../../../../../../packages/brand-assets/website-campus-proxy.ts";
import { forwardWebsiteTeacherAttendance } from "../../../../../../packages/brand-assets/website-teacher-attendance-proxy.ts";
import { forwardTrail } from "../growth-trail-proxy.ts";
import { forwardWebsiteSupply } from "../../../../../../packages/brand-assets/website-supply-proxy.ts";
import { forwardWebsitePickupException } from "../../../../../../packages/brand-assets/website-pickup-exception-proxy.ts";
import {
  websiteCampusHeaders,
  websiteCampusCookie,
} from "../../../../../../packages/contracts/src/website-campus.ts";
import { forwardWebsiteCommunity } from "../../../../../../packages/brand-assets/website-community-proxy.ts";
import { isIP } from "node:net";
import { forwardLicensing, scopeWebsiteRequest, organizationCookie } from "../../../../../../packages/brand-assets/website-licensing-proxy.ts";
import {
  parseWebContactInput,
  readWebsiteSession,
  websiteSessionCookie,
  websiteLoginCookie,
  clearWebsiteSessionCookies,
  clearLegacyWebsiteSessionCookies,
  resolveWebsiteIdentity,
} from "@student-care/contracts";

type RouteContext = {
  readonly params: Promise<{ readonly path: readonly string[] }>;
};

const COOKIE = "student_care_local_session";
const MAX_BODY_BYTES = 16 * 1024;
const TOKEN = /^[A-Za-z0-9_-]{40,160}$/u;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

function json(body: unknown, status = 200, headers = new Headers()): Response {
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "no-store");
  return new Response(JSON.stringify(body), { status, headers });
}

function error(status: number, code: string, headers?: Headers): Response {
  return json({ error: { code, message: "服务暂不可用，请稍后重试。" } }, status, headers);
}

function isLoopbackHost(hostname: string): boolean {
  const host = hostname
    .toLowerCase()
    .replace(/^\[|\]$/gu, "")
    .replace(/\.$/u, "");
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (isIP(host) === 4) return host.startsWith("127.");
  if (isIP(host) !== 6) return false;
  if (host === "::1") return true;
  const ipv4Mapped = /^::ffff:([0-9a-f]{1,4}):[0-9a-f]{1,4}$/u.exec(host);
  return ipv4Mapped !== null && Number.parseInt(ipv4Mapped[1] ?? "0", 16) >>> 8 === 127;
}

export function apiOrigin(preferred?: string): URL | undefined {
  const production = process.env.NODE_ENV === "production";
  const localPreviewAllowed = !production || process.env.USER_WEB_LOCAL_PREVIEW === "true";
  const configured =
    preferred ||
    process.env.USER_WEB_NEST_API_BASE_URL ||
    (localPreviewAllowed ? process.env.USER_WEB_LOCAL_NEST_API : undefined);
  if (!configured) return undefined;
  try {
    const url = new URL(configured);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash)
      return undefined;
    if (url.protocol === "https:" && !isLoopbackHost(url.hostname)) return url;
    if (
      localPreviewAllowed &&
      url.protocol === "http:" &&
      url.hostname === "127.0.0.1" &&
      !!url.port
    )
      return url;
    return undefined;
  } catch {
    return undefined;
  }
}

function validArrivalDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(v)) return false;
  const d = new Date(v + "T00:00:00.000Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

function allowed(method: string, segments: readonly string[]): boolean {
  const path = `/${segments.join("/")}`;
  if (path === "/public/contact-requests") return method === "POST";
  if (path === "/identity/login" || path === "/identity/logout") return method === "POST";
  if (path === "/me") return method === "GET";
  if (path === "/identity/account") return method === "GET";
  if (path === "/identity/account/profile" || path === "/identity/account/username")
    return method === "PATCH";
  if (
    path === "/identity/account/password" ||
    path === "/identity/account/logout-all" ||
    path === "/identity/account/profile-change-requests"
  )
    return method === "POST";
  if (path === "/guardian-relationships") return method === "GET";
  if (
    segments.length === 3 &&
    segments[0] === "guardian-relationships" &&
    UUID.test(segments[1] ?? "") &&
    segments[2] === "release"
  )
    return method === "POST";
  if (path === "/parent/student-options") return method === "GET";
  if (path === "/parent/fees") return method === "GET";
  if (path === "/parent/pickup") return method === "GET";
  if (path === "/parent/pickup/self-credential") return method === "POST";
  if (path === "/parent/pickup/authorizations") return method === "POST";
  if (
    segments.length === 5 &&
    segments[0] === "parent" &&
    segments[1] === "pickup" &&
    segments[2] === "authorizations" &&
    UUID.test(segments[3] ?? "") &&
    ["activate", "revoke", "credential"].includes(segments[4] ?? "")
  )
    return method === "POST";
  if (path === "/parent/monthly-feedback") return method === "GET";
  if (
    segments.length === 4 &&
    segments[0] === "parent" &&
    segments[1] === "monthly-feedback" &&
    UUID.test(segments[2] ?? "") &&
    segments[3] === "ack"
  )
    return method === "POST";
  if (path === "/parent/notices") return method === "GET";
  if (
    segments.length === 4 &&
    segments[0] === "parent" &&
    segments[1] === "notices" &&
    UUID.test(segments[2] ?? "") &&
    ["read", "ack"].includes(segments[3] ?? "")
  )
    return method === "POST";
  if (path === "/parent/health-incidents") return method === "GET";
  if (
    segments.length === 4 &&
    segments[0] === "parent" &&
    segments[1] === "health-incidents" &&
    UUID.test(segments[2] ?? "") &&
    ["read", "ack"].includes(segments[3] ?? "")
  )
    return method === "POST";
  if (path === "/parent/learning") return method === "GET";
  if (
    segments.length === 4 &&
    segments[0] === "parent" &&
    segments[1] === "learning" &&
    UUID.test(segments[2] ?? "") &&
    ["controls", "contact"].includes(segments[3] ?? "")
  )
    return method === "POST";
  if (path === "/guardian-binding/applications") return method === "GET" || method === "POST";
  if (segments[0] === "guardian-binding" && segments[1] === "applications" &&
    segments.length === 4 && UUID.test(segments[2] ?? "") && segments[3] === "withdraw") return method === "POST";
  if (
    segments[0] === "staff" &&
    segments[1] === "library" &&
    ["resources", "guides"].includes(segments[2] ?? "")
  ) {
    if (segments.length === 3) return method === "GET";
    if (!UUID.test(segments[3] ?? "")) return false;
    if (segments.length === 4) return method === "GET";
    if (segments[4] === "files") return method === "GET" && (segments.length === 5 ||
      (segments.length === 6 && UUID.test(segments[5] ?? "")));
    return (
      segments.length === 5 &&
      segments[2] === "resources" &&
      ["favorite", "use"].includes(segments[4] ?? "") &&
      method === "POST"
    );
  }
  if (path === "/staff/tasks") return method === "GET";
  if (path === "/staff/pickup/credentials/preview" || path === "/staff/pickup/credentials/confirm")
    return method === "POST";
  if (path === "/staff/child-monthly-reports") return method === "GET" || method === "POST";
  if (
    segments[0] === "staff" &&
    segments[1] === "child-monthly-reports" &&
    UUID.test(segments[2] ?? "")
  ) {
    if (segments.length === 3) return method === "PATCH";
    return segments.length === 4 && segments[3] === "submit" && method === "POST";
  }
  if (
    segments[0] === "parent" &&
    segments[1] === "relationships" &&
    UUID.test(segments[2] ?? "") &&
    segments[3] === "monthly-reports"
  ) {
    if (segments.length === 4) return method === "GET";
    return (
      segments.length === 6 &&
      UUID.test(segments[4] ?? "") &&
      segments[5] === "ack" &&
      method === "POST"
    );
  }
  if (path === "/staff/monthly-feedback") return method === "GET" || method === "POST";
  if (
    segments[0] === "staff" &&
    segments[1] === "monthly-feedback" &&
    UUID.test(segments[2] ?? "")
  ) {
    if (segments.length === 3) return method === "PATCH";
    return segments.length === 4 && segments[3] === "submit" && method === "POST";
  }
  if (path === "/staff/daily-reports") return method === "GET" || method === "POST";
  if (path === "/staff/attendance-records") return method === "GET" || method === "POST";
  if (
    segments.length === 4 &&
    segments[0] === "staff" &&
    segments[1] === "attendance-records" &&
    UUID.test(segments[2] ?? "") &&
    (segments[3] === "arrive" || segments[3] === "withdraw")
  )
    return method === "POST";
  if (
    segments.length === 3 &&
    segments[0] === "staff" &&
    segments[1] === "daily-reports" &&
    UUID.test(segments[2] ?? "")
  )
    return method === "PATCH";
  if (
    segments.length === 4 &&
    segments[0] === "staff" &&
    segments[1] === "daily-reports" &&
    UUID.test(segments[2] ?? "") &&
    ["submit", "resubmit"].includes(segments[3] ?? "")
  )
    return method === "POST";
  if (
    segments.length === 4 &&
    segments[0] === "staff" &&
    segments[1] === "tasks" &&
    UUID.test(segments[2] ?? "") &&
    ["claim", "start", "complete"].includes(segments[3] ?? "")
  )
    return method === "POST";
  if (path === "/staff/guardian-binding/applications") return method === "GET";
  if (
    segments.length === 5 &&
    segments[0] === "staff" &&
    segments[1] === "guardian-binding" &&
    segments[2] === "applications" &&
    UUID.test(segments[3] ?? "") &&
    segments[4] === "review"
  )
    return method === "POST";
  if (path === "/consent-policies") return method === "GET";
  if (path === "/consents") return method === "GET" || method === "POST";
  if (
    segments.length === 3 &&
    segments[0] === "consents" &&
    UUID.test(segments[1] ?? "") &&
    segments[2] === "revoke"
  )
    return method === "POST";
  if (path === "/privacy-requests") return method === "GET" || method === "POST";
  if (
    segments.length === 3 &&
    segments[0] === "privacy-requests" &&
    UUID.test(segments[1] ?? "") &&
    segments[2] === "withdraw"
  )
    return method === "POST";
  if (segments.length === 2 && segments[0] === "parent" && segments[1] === "leave-requests")
    return method === "GET" || method === "POST";
  if (segments.length === 2 && segments[0] === "staff" && segments[1] === "leave-requests")
    return method === "GET";
  if (
    segments.length === 4 &&
    segments[0] === "parent" &&
    segments[1] === "leave-requests" &&
    UUID.test(segments[2] ?? "") &&
    ["resubmit", "withdraw", "acknowledge"].includes(segments[3] ?? "")
  )
    return method === "POST";
  if (
    segments.length === 4 &&
    segments[0] === "staff" &&
    segments[1] === "leave-requests" &&
    UUID.test(segments[2] ?? "") &&
    segments[3] === "review"
  )
    return method === "POST";
  if (/^\/(?:staff|parent)\/care-records\/[0-9a-f-]{36}\/photo$/iu.test(path) && UUID.test(segments[2] ?? ""))
    return method === "GET";
  if (path === "/staff/care-record-students") return method === "GET";
  if (path === "/staff/care-records") return method === "GET" || method === "POST";
  if (path === "/parent/care-records") return method === "GET";
  if (/^\/staff\/care-records\/[0-9a-f-]{36}$/iu.test(path) && UUID.test(segments[2] ?? ""))
    return method === "GET" || method === "PATCH";
  if (
    /^\/staff\/care-records\/[0-9a-f-]{36}\/(submit|resubmit|review|publish|withdraw|revoke-publication)$/iu.test(
      path,
    ) &&
    UUID.test(segments[2] ?? "")
  ) {
    return method === "POST";
  }
  if (/^\/parent\/care-records\/[0-9a-f-]{36}$/iu.test(path) && UUID.test(segments[2] ?? "")) {
    return method === "GET";
  }
  return (
    /^\/parent\/care-records\/[0-9a-f-]{36}\/receipt$/iu.test(path) &&
    UUID.test(segments[2] ?? "") &&
    method === "POST"
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const MONTHLY_COUNTS = ["GROWTH_RECORD", "ATTENDANCE_OVERVIEW", "STAFF_DAILY"] as const;
const MONTHLY_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "RETURNED",
  "CONFIRMED",
  "PUBLISHED",
  "REVIEW_REQUIRED",
];
const MONTHLY_ACTIONS = ["edit", "submit", "confirm", "return", "publish"];

function libraryText(value: unknown, max: number, optional = false): value is string {
  return (
    typeof value === "string" &&
    value.length <= max &&
    (optional || !!value.trim()) &&
    !/(?:https?:\/\/|www\.|javascript:|data:)/iu.test(value)
  );
}

function positiveVersion(value: unknown): boolean {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function validSupplements(value: unknown, allowUnknown = false): boolean {
  return parseMonthlyReportFields(value, allowUnknown) !== undefined;
}

function validMonth(value: unknown): value is string {
  return typeof value === "string" && /^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/u.test(value);
}

function workbenchDiscard(path: readonly string[], value: unknown) {
  return path[0] === "staff" && path.length === 3 && (parseWorkbenchDraftDiscard(value) !== null ||
    (path[1] === "daily-reports" && parseUnavailableDailyDiscard(value) !== null));
}

function validMonthlyBody(path: readonly string[], value: unknown): boolean {
  if (workbenchDiscard(path, value)) return true;
  if (!isRecord(value)) return false;
  const keys = Object.keys(value);
  if (path.length === 4) return keys.length === 1 && positiveVersion(value.version);
  return (keys.length === 2 || (path.length === 2 && keys.length === 4 && validMonthlyTarget(value))) &&
    validSupplements(value.supplements) &&
    (path.length === 2 ? validMonth(value.month) : positiveVersion(value.version));
}

function monthlyRecord(value: unknown) {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    !UUID.test(value.id) ||
    !positiveVersion(value.version) ||
    !positiveVersion(value.sourceVersion) ||
    !validMonth(value.month) ||
    typeof value.classRef !== "string" ||
    !value.classRef.trim() ||
    value.audience !== "STAFF_INTERNAL" ||
    typeof value.status !== "string" ||
    !MONTHLY_STATUSES.includes(value.status) ||
    !validSupplements(value.supplements, true) ||
    !isRecord(value.sourceCounts) ||
    !Array.isArray(value.actions) ||
    value.actions.some(
      (action) => typeof action !== "string" || !MONTHLY_ACTIONS.includes(action),
    ) ||
    new Set(value.actions).size !== value.actions.length
  )
    return undefined;
  const counts = value.sourceCounts;
  const supplements = value.supplements;
  if (
    !MONTHLY_COUNTS.every(
      (key) =>
        typeof counts[key] === "number" && Number.isSafeInteger(counts[key]) && counts[key] >= 0,
    )
  )
    return undefined;
  return {
    id: value.id,
    version: value.version,
    sourceVersion: value.sourceVersion,
    month: value.month,
    classRef: value.classRef,
    audience: value.audience,
    status: value.status,
    supplements: parseMonthlyReportFields(supplements, true),
    sourceCounts: Object.fromEntries(MONTHLY_COUNTS.map((key) => [key, counts[key]])),
    actions: [...value.actions],
  };
}

function monthlyPayload(value: unknown, listing: boolean) {
  if (!listing) return monthlyRecord(value);
  if (!isRecord(value) || !Array.isArray(value.records) || typeof value.canCreate !== "boolean")
    return undefined;
  const records = value.records.map(monthlyRecord);
  if (
    records.some((record) => !record) ||
    new Set(records.map((record) => record?.id)).size !== records.length
  )
    return undefined;
  const writer = monthlyWriter(value.writer);
  if ("writer" in value && !writer) return undefined;
  return { records, canCreate: value.canCreate, ...(writer ? { writer } : {}) };
}

function validChildMonthlyBody(path: readonly string[], value: unknown): boolean {
  if (workbenchDiscard(path, value)) return true;
  if (!isRecord(value)) return false;
  const keys = Object.keys(value);
  if (path[0] === "parent") {
    return (
      keys.length === 2 &&
      positiveVersion(value.publicationVersion) &&
      positiveVersion(value.relationshipVersion)
    );
  }
  if (path.length === 4) return keys.length === 1 && positiveVersion(value.version);
  if (path.length === 3)
    return (
      keys.length === 2 && positiveVersion(value.version) && validSupplements(value.supplements)
    );
  return (
    keys.length === 3 &&
    typeof value.studentId === "string" &&
    UUID.test(value.studentId) &&
    validMonth(value.month) &&
    validSupplements(value.supplements)
  );
}

function childMonthlyRecord(value: unknown, parent: boolean) {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    !UUID.test(value.id) ||
    typeof value.studentId !== "string" ||
    !UUID.test(value.studentId) ||
    typeof value.studentLabel !== "string" ||
    !value.studentLabel.trim() ||
    !validMonth(value.month) ||
    !validSupplements(value.supplements, true) ||
    !isRecord(value.sourceCounts)
  )
    return undefined;
  const counts = value.sourceCounts;
  const supplements = value.supplements;
  const countKeys = ["GROWTH_RECORD", "ATTENDANCE_OVERVIEW"] as const;
  if (
    !countKeys.every(
      (key) =>
        typeof counts[key] === "number" && Number.isSafeInteger(counts[key]) && counts[key] >= 0,
    )
  )
    return undefined;
  const shared = {
    id: value.id,
    studentId: value.studentId,
    studentLabel: value.studentLabel,
    month: value.month,
    supplements: parseMonthlyReportFields(supplements, true),
    sourceCounts: Object.fromEntries(countKeys.map((key) => [key, counts[key]])),
  };
  if (parent) {
    if (
      !positiveVersion(value.publicationVersion) ||
      !positiveVersion(value.relationshipVersion) ||
      typeof value.acknowledged !== "boolean"
    )
      return undefined;
    return {
      ...shared,
      publicationVersion: value.publicationVersion,
      relationshipVersion: value.relationshipVersion,
      acknowledged: value.acknowledged,
    };
  }
  if (
    typeof value.classRef !== "string" ||
    !value.classRef.trim() ||
    typeof value.status !== "string" ||
    !MONTHLY_STATUSES.includes(value.status) ||
    !positiveVersion(value.version) ||
    !positiveVersion(value.sourceVersion) ||
    typeof value.publicationVersion !== "number" ||
    !Number.isSafeInteger(value.publicationVersion) ||
    value.publicationVersion < 0 ||
    !Array.isArray(value.actions) ||
    value.actions.some(
      (action) => typeof action !== "string" || !MONTHLY_ACTIONS.includes(action),
    ) ||
    new Set(value.actions).size !== value.actions.length
  )
    return undefined;
  return {
    ...shared,
    classRef: value.classRef,
    status: value.status,
    version: value.version,
    sourceVersion: value.sourceVersion,
    publicationVersion: value.publicationVersion,
    actions: [...value.actions],
  };
}

function childMonthlyPayload(value: unknown, parent: boolean, listing: boolean) {
  if (!listing) {
    if (parent)
      return isRecord(value) && value.acknowledged === true ? { acknowledged: true } : undefined;
    return childMonthlyRecord(value, false);
  }
  if (!isRecord(value) || !Array.isArray(value.records)) return undefined;
  const records = value.records.map((record) => childMonthlyRecord(record, parent));
  if (
    records.some((record) => !record) ||
    new Set(records.map((record) => record?.id)).size !== records.length
  )
    return undefined;
  if (parent) return { records };
  if (!Array.isArray(value.students)) return undefined;
  const students = value.students.map((student) => {
    if (
      !isRecord(student) ||
      typeof student.id !== "string" ||
      !UUID.test(student.id) ||
      typeof student.displayRef !== "string" ||
      !student.displayRef.trim() ||
      typeof student.classRef !== "string" ||
      !student.classRef.trim()
    )
      return undefined;
    return { id: student.id, displayRef: student.displayRef, classRef: student.classRef };
  });
  if (
    students.some((student) => !student) ||
    new Set(students.map((student) => student?.id)).size !== students.length
  )
    return undefined;
  return { records, students };
}

function cookieToken(request: Request): string | undefined {
  return readWebsiteSession(request.headers.get("cookie"), COOKIE)?.token;
}

function trustedRequestOrigin(request: Request, url: URL): boolean {
  const origin = request.headers.get("origin");
  if (origin === null) return request.method === "GET";
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  const host = (request.headers.get("host") ?? url.host).toLowerCase();
  try {
    const source = new URL(origin);
    const defaultPort = url.protocol === "https:" ? "443" : "80";
    return (
      origin === source.origin &&
      source.protocol === url.protocol &&
      (host === source.host || (!source.port && host === source.host + ":" + defaultPort))
    );
  } catch {
    return false;
  }
}

async function readJsonBody(
  request: Request,
  limit = MAX_BODY_BYTES,
): Promise<
  | { readonly ok: true; readonly value?: unknown }
  | { readonly ok: false; readonly response: Response }
> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(length) && length > limit) {
    return { ok: false, response: error(413, "BODY_TOO_LARGE") };
  }
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > limit)
    return { ok: false, response: error(413, "BODY_TOO_LARGE") };
  if (bytes.byteLength === 0) return { ok: true };
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return { ok: false, response: error(415, "JSON_REQUIRED") };
  }
  try {
    return {
      ok: true,
      value: JSON.parse(new TextDecoder().decode(bytes)) as unknown,
    };
  } catch {
    return { ok: false, response: error(400, "INVALID_JSON") };
  }
}

async function forwardContactRequest(request: Request): Promise<Response> {
  const api = apiOrigin(process.env.PUBLIC_API_BASE_URL);
  const publicRef = process.env.PUBLIC_CAMPUS_REF;
  if (!api || !publicRef || !/^[A-Za-z0-9._~-]{1,128}$/u.test(publicRef))
    return error(503, "CONTACT_UNAVAILABLE");
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const contact = parseWebContactInput(body.value);
  if (!contact) return error(400, "INVALID_CONTACT");
  const target = new URL("/public/contact-requests", api);
  target.searchParams.set("public_ref", publicRef);
  try {
    const result = await fetch(target, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(contact),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8_000),
    });
    if (result.status === 429) return error(429, "CONTACT_RATE_LIMITED");
    if (result.status === 409) return error(409, "CONTACT_REQUEST_CONFLICT");
    if (result.status !== 201) return error(503, "CONTACT_UNAVAILABLE");
    const value = await result.json();
    return value?.data?.accepted === true
      ? json({ data: { accepted: true } }, 201)
      : error(502, "INVALID_API_RESPONSE");
  } catch {
    return error(503, "CONTACT_UNAVAILABLE");
  }
}

async function handle(request: Request, context: RouteContext): Promise<Response> {
  const { path } = await context.params;
  const scoped = scopeWebsiteRequest(request);
  if (scoped instanceof Response) return scoped;
  request = scoped;
  const license = await forwardLicensing(request,path,apiOrigin(),false);
  if (license) return license;
  if (!Array.isArray(path) || !path.length || path.some((part) => !part || part.includes("/"))) {
    return error(404, "NOT_FOUND");
  }
  if (request.headers.has("x-campus-selection")) return error(400, "QUERY_NOT_ALLOWED");
  if (path[0] === "staff" && path[1] === "notices")
    return forwardWebsiteNoticeAuthor(request, path, apiOrigin());
  const publicContent=await forwardWebsitePublicCampusContent(request,path,{publicOrigin:process.env.PUBLIC_API_BASE_URL,publicRef:process.env.PUBLIC_CAMPUS_REF});
  if(publicContent)return publicContent;
  const feeCollections = await forwardWebsiteFeeCollections(request, path, apiOrigin()?.toString());
  if (feeCollections) return feeCollections;
  const campus = await forwardWebsiteCampus(request, path, apiOrigin()?.toString(), false);
  const governance=await forwardWebsiteGovernance(request,path,apiOrigin()?.toString());
  if(governance)return governance;
  const learningSessions=await forwardWebsiteLearningSessions(request,path,apiOrigin()?.toString());
  if(learningSessions)return learningSessions;
  const learningReview=await forwardWebsiteLearningReview(request,path,apiOrigin()?.toString());
  if(learningReview)return learningReview;
  const attachments=path[0]==="staff"&&path[1]==="content"?await forwardWebsiteCampusContent(request,path,apiOrigin()?.toString()):undefined;
  if(attachments)return attachments;
  if (campus) return campus;
  const teacherAttendance = await forwardWebsiteTeacherAttendance(request,path,apiOrigin()?.toString());
  if (teacherAttendance) return teacherAttendance;
  if (path[0] === "growth-trail") return forwardTrail(request,path,apiOrigin());
  const supply = await forwardWebsiteSupply(request,path,apiOrigin()?.toString());
  if (supply) return supply;
  const pickupException = await forwardWebsitePickupException(request, path, apiOrigin()?.toString());
  if (pickupException) return pickupException;
  const community = await forwardWebsiteCommunity(
    request,
    path,
    {
      origin: apiOrigin()?.toString(),
      publicOrigin: process.env.PUBLIC_API_BASE_URL,
      publicRef: process.env.PUBLIC_CAMPUS_REF,
    },
    false,
  );
  if (community) return community;
  const method = request.method.toUpperCase();
  if (!allowed(method, path)) return error(404, "NOT_FOUND");
  const isLibrary = path[0] === "staff" && path[1] === "library";
  const libraryFile = isLibrary && path[4] === "files" && path.length === 6;
  const isArrival = path[0] === "staff" && path[1] === "attendance-records";
  const isChildMonthly =
    (path[0] === "staff" && path[1] === "child-monthly-reports") ||
    (path[0] === "parent" && path[1] === "relationships" && path[3] === "monthly-reports");
  if (
    (isChildMonthly || isLibrary || isArrival) &&
    ["x-tenant-id", "x-campus-id", "x-user-id", "x-member-id", "x-actor-id", "x-role"].some(
      (header) => request.headers.has(header),
    )
  )
    return error(400, "SCOPE_NOT_ALLOWED");
  const requestUrl = new URL(request.url);
  if (requestUrl.hash) return error(400, "QUERY_NOT_ALLOWED");
  if (
    requestUrl.search && !(libraryFile && requestUrl.search === "?download=1") &&
    !(
      isArrival &&
      method === "GET" &&
      path.length === 2 &&
      requestUrl.searchParams.size === 1 &&
      validArrivalDate(requestUrl.searchParams.get("service_date"))
    )
  )
    return error(400, "QUERY_NOT_ALLOWED");
  if (!trustedRequestOrigin(request, requestUrl)) return error(403, "ORIGIN_NOT_ALLOWED");
  if (path.join("/") === "public/contact-requests") return forwardContactRequest(request);
  const isLogin = method === "POST" && path.join("/") === "identity/login";
  const isLogout = method === "POST" && path.join("/") === "identity/logout";
  const responseHeaders = new Headers();
  if (isLogout) responseHeaders.append("set-cookie",organizationCookie(null,request.url));
  if (isLogout) clearWebsiteSessionCookies(responseHeaders, request.url);
  const upstream = apiOrigin();
  if (!upstream)
    return json(
      {
        error: {
          code: "LOCAL_API_UNAVAILABLE",
          message: "成长记录服务尚未配置。",
        },
      },
      503,
      responseHeaders,
    );

  const token = isLogin ? undefined : cookieToken(request);
  if (!isLogin && !token && !isLogout) return error(401, "UNAUTHENTICATED");
  if (isLogout && !token) return json({ data: { logged_out: true } }, 200, responseHeaders);
  const requiredRole =
    path[0] === "staff"
      ? "staff"
      : ["parent", "guardian-relationships", "guardian-binding"].includes(path[0] ?? "")
        ? "parent"
        : null;
  if (requiredRole && token) {
    try {
      const check = await fetch(new URL("/me", upstream), {
        headers: {
          authorization: "Bearer " + token,
          accept: "application/json",
          ...websiteCampusHeaders(request.headers.get("cookie")),
        },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (check.status === 401) {
        clearWebsiteSessionCookies(responseHeaders, request.url);
        return json(
          { error: { code: "UNAUTHENTICATED", message: "登录状态已失效，请重新登录。" } },
          401,
          responseHeaders,
        );
      }
      if (!check.ok) return error(503, "IDENTITY_UNAVAILABLE");
      const payload: unknown = await check.json();
      const identity = resolveWebsiteIdentity(isRecord(payload) ? payload.data : undefined);
      if (identity?.role !== requiredRole) return error(403, "ROLE_NOT_ALLOWED");
    } catch {
      return error(503, "IDENTITY_UNAVAILABLE");
    }
  }

  const writesCare = path[0] === "staff" && path[1] === "care-records" &&
    ((method === "POST" && (path.length === 2 || path[3] === "resubmit")) || method === "PATCH");
  const body = method === "GET" ? { ok: true as const } : await readJsonBody(request, writesCare ? 65536 : MAX_BODY_BYTES);
  if (!body.ok) return body.response;
  if (isArrival && method === "POST") {
    const v = body.value;
    if (
      !isRecord(v) ||
      (path.length === 2
        ? Object.keys(v).length !== 2 ||
          typeof v.student_id !== "string" ||
          !UUID.test(v.student_id) ||
          !validArrivalDate(v.service_date)
        : path[3] === "withdraw"
          ? Object.keys(v).length !== 1 || !positiveVersion(v.version)
          : Object.keys(v).length !== 2 ||
          !positiveVersion(v.version) ||
          typeof v.time !== "string" ||
          !/^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(v.time))
    )
      return error(400, "INVALID_ATTENDANCE_INPUT");
  }
  if (isLibrary && method === "POST") {
    const value = body.value;
    const favorite = path[4] === "favorite";
    if (
      !isRecord(value) ||
      !positiveVersion(value.version) ||
      Object.keys(value).length !== (favorite ? 2 : 1) ||
      (favorite && typeof value.favorite !== "boolean")
    )
      return error(400, "INVALID_LIBRARY_ACTION");
  }
  const isMonthly = path[0] === "staff" && path[1] === "monthly-feedback";
  if (isMonthly && method !== "GET" && !validMonthlyBody(path, body.value))
    return error(400, "INVALID_MONTHLY_INPUT");
  if (isChildMonthly && method !== "GET" && !validChildMonthlyBody(path, body.value))
    return error(400, "INVALID_MONTHLY_INPUT");
  const headers = new Headers({ accept: "application/json" });
  if (method === "GET" && path.join("/") === "staff/leave-requests" && request.headers.get("x-leave-history") === "approved")
    headers.set("x-leave-history", "approved");
  if (path[1] === "leave-requests" && (path[0] === "staff" || path[0] === "parent") &&
    request.headers.get("x-leave-intervals") === "1")
    headers.set("x-leave-intervals", "1");
  if (path[1] === "leave-requests" && (path[0] === "staff" || path[0] === "parent") &&
    request.headers.get("x-leave-note") === "1")
    headers.set("x-leave-note", "1");
  if (body.value !== undefined) headers.set("content-type", "application/json");
  if (token) headers.set("authorization", `Bearer ${token}`);
  for (const [name, value] of Object.entries(websiteCampusHeaders(request.headers.get("cookie"))))
    headers.set(name, value);
  const target = new URL(`/${path.join("/")}`, upstream);
  if (libraryFile) {
    target.search = requestUrl.search;
    headers.set("accept", "*/*");
  }
  const receipts = target.pathname === "/parent/learning" && method === "GET" &&
    request.headers.get("x-contact-receipts") === "1";
  if (receipts) headers.set("x-contact-receipts", "1");
  if (method === "GET" && target.pathname === "/parent/notices" && request.headers.get("x-notice-details") === "1")
    headers.set("x-notice-details", "1");
    if (method === "GET" && target.pathname === "/staff/daily-reports") {
      const daily = request.headers.get("x-daily-view");
      if (daily && /^1(?:\.[0-9a-f-]{36})?$/iu.test(daily)) headers.set("x-daily-view", daily);
    }
  if (method === "GET" && target.pathname === "/parent/fees" && request.headers.has("x-fees-view")) {
    const page = request.headers.get("x-fees-view")!;
    if (!/^[1-9]\d{0,5}\.[1-9]\d{0,5}$/u.test(page)) return json({ error: { code: "VALIDATION_FAILED" } }, 400);
    headers.set("x-fees-view", page);
  }
  const pickupContract = request.headers.get("x-pickup-contract");
  if (
    (method === "GET" && target.pathname === "/parent/pickup" &&
      (pickupContract === "2" || pickupContract === "3")) ||
    (method === "POST" && target.pathname === "/staff/pickup/credentials/preview" &&
      pickupContract === "2")
  ) {
    headers.set("x-pickup-contract", pickupContract);
  }
  if (isArrival) target.search = requestUrl.search;
  if (method === "GET" && path.length === 2 && path[1] === "care-records") target.search = "?format=care-v2";
  if (target.pathname === "/guardian-relationships" && method === "GET" && request.headers.get("x-guardian-display") === "1")
    target.searchParams.set("include", "display");

  try {
    const response = await fetch(target, {
      method,
      headers,
      cache: "no-store",
      redirect: "error",
      ...(libraryFile ? {signal:request.signal} : isMonthly || isChildMonthly || isLibrary ? { signal: AbortSignal.timeout(8000) } : {}),
      ...(body.value === undefined ? {} : { body: JSON.stringify(body.value) }),
    });
    if (libraryFile) {
      if (!response.ok || !response.body) return error(response.ok ? 502 : response.status, "LIBRARY_FILE_UNAVAILABLE");
      const mime = (response.headers.get("content-type") ?? "").split(";")[0]!.toLowerCase();
      const preview = !requestUrl.search && ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf", "text/plain"].includes(mime);
      const fileHeaders = new Headers({
        "cache-control":"private, no-store", "x-content-type-options":"nosniff",
        "cross-origin-resource-policy":"same-origin", "content-security-policy":"sandbox; default-src 'none'; frame-ancestors 'self'",
        "content-type":preview ? mime : "application/octet-stream",
      });
      const source = response.headers.get("content-disposition") || "";
      const filename = /;\s*filename\*=UTF-8''[A-Za-z0-9.%_~!-]+/i.exec(source)?.[0] ?? "";
      fileHeaders.set("content-disposition",(preview ? "inline" : "attachment") + filename);
      return new Response(response.body, {headers:fileHeaders});
    }
    const payload: unknown = await response.json().catch(() => undefined);
    if (
      response.ok &&
      path.length === 1 &&
      path[0] === "me" &&
      token &&
      readWebsiteSession(request.headers.get("cookie"), COOKIE)?.legacy &&
      resolveWebsiteIdentity(isRecord(payload) ? payload.data : undefined)
    ) {
      responseHeaders.append("set-cookie", websiteSessionCookie(token, undefined, request.url));
      clearLegacyWebsiteSessionCookies(responseHeaders, request.url);
    }

    if (!isLogin && response.status === 401) {
      clearWebsiteSessionCookies(responseHeaders, request.url);
      return json(
        { error: { code: "UNAUTHENTICATED", message: "请重新登录。" } },
        401,
        responseHeaders,
      );
    }
    if (receipts && response.ok) {
      const data = isRecord(payload) ? parseParentLearningProjection(payload.data) : null;
      return data ? json({data}, 200, responseHeaders) : error(502, "INVALID_LEARNING_RESPONSE");
    }
    if (isLibrary && path[4] === "files") {
      if (!response.ok) return error(response.status, "LIBRARY_FILE_UNAVAILABLE");
      const rows = isRecord(payload) && isRecord(payload.data) ? payload.data.files : undefined;
      if (!Array.isArray(rows) || rows.length > 12) return error(502, "INVALID_LIBRARY_FILES");
      const files = [];
      for (const row of rows) {
        if (!isRecord(row) || typeof row.id !== "string" || !UUID.test(row.id) || !isPublishedFileName(row.fileName) ||
          typeof row.mime !== "string" || !/^[a-z]+\/[a-zA-Z0-9.+-]+$/.test(row.mime) ||
          typeof row.sizeBytes !== "number" || !Number.isSafeInteger(row.sizeBytes) || row.sizeBytes < 1)
          return error(502,"INVALID_LIBRARY_FILES");
        files.push({id:row.id,fileName:row.fileName,mime:row.mime,sizeBytes:row.sizeBytes});
      }
      return json({data:{files}},200,responseHeaders);
    }
    if (isLibrary) {
      if (!response.ok)
        return error(response.status >= 400 ? response.status : 502, "LIBRARY_REQUEST_FAILED");
      if (!isRecord(payload) || !isRecord(payload.data))
        return error(502, "INVALID_LIBRARY_RESPONSE");
      if (method === "POST") {
        const { id, version } = payload.data;
        if (id !== path[3] || !positiveVersion(version))
          return error(502, "INVALID_LIBRARY_RESPONSE");
        return json({ data: { id, version } }, response.status);
      }
      const detail = path.length === 4;
      const rows = detail ? [payload.data] : payload.data.items;
      if (!Array.isArray(rows)) return error(502, "INVALID_LIBRARY_RESPONSE");
      const items = [];
      const seenIds = new Set<string>();
      for (const row of rows) {
        if (
          !isRecord(row) ||
          typeof row.id !== "string" ||
          !UUID.test(row.id) ||
          row.kind !== (path[2] === "resources" ? "RESOURCE" : "GUIDE") ||
          seenIds.has(row.id) ||
          !libraryText(row.title, 120) ||
          !libraryText(row.summary, 500) ||
          !libraryText(row.category, 80) ||
          (row.fileNames !== undefined && !isPublishedFileNames(row.fileNames)) ||
          !libraryText(row.subject, 80, true) ||
          !libraryText(row.grade, 80, true) ||
          !Array.isArray(row.tags) ||
          row.tags.length > 12 ||
          new Set(row.tags).size !== row.tags.length ||
          row.tags.some((tag) => !libraryText(tag, 80)) ||
          !["CLASS", "CAMPUS"].includes(String(row.scope)) ||
          typeof row.expiresOn !== "string" ||
          !/^\d{4}-\d{2}-\d{2}$/u.test(row.expiresOn) ||
          !Number.isFinite(Date.parse(row.expiresOn)) ||
          !positiveVersion(row.version) ||
          typeof row.favorite !== "boolean" ||
          (row.lastUsedAt !== null &&
            (typeof row.lastUsedAt !== "string" || !Number.isFinite(Date.parse(row.lastUsedAt)))) ||
          (detail && (row.id !== path[3] || !libraryText(row.body, 8000)))
        )
          return error(502, "INVALID_LIBRARY_RESPONSE");
        seenIds.add(row.id);
        const {
          id,
          kind,
          title,
          summary,
          category,
          grade,
          subject,
          tags,
          scope,
          expiresOn,
          version,
          favorite,
          lastUsedAt,
        } = row;
        items.push({
          id,
          kind,
          title,
          summary,
          category,
          grade,
          subject,
          tags,
          scope,
          expiresOn,
          version,
          favorite,
          lastUsedAt,
          ...(row.fileNames !== undefined ? { fileNames: row.fileNames } : {}),
          ...(detail ? { body: row.body } : {}),
        });
      }
      return json({ data: detail ? items[0] : { items } });
    }
    if (isMonthly || isChildMonthly) {
      if (!response.ok) {
        return json(
          {
            error: {
              code: "MONTHLY_REQUEST_FAILED",
              message: isChildMonthly
                ? "孩子月报请求未完成，请刷新页面后重试。"
                : "月度总结请求未完成，请刷新页面后重试。",
            },
          },
          response.status,
          responseHeaders,
        );
      }
      if (workbenchDiscard(path, body.value)) {
        const data = isRecord(payload) ? payload.data : undefined;
        return isRecord(data) && data.discarded === true ? json({ data: { discarded: true } }, response.status)
          : error(502, "INVALID_LOCAL_API_RESPONSE");
      }
      const data = isChildMonthly
        ? childMonthlyPayload(
            isRecord(payload) ? payload.data : undefined,
            path[0] === "parent",
            method === "GET",
          )
        : monthlyPayload(isRecord(payload) ? payload.data : undefined, method === "GET");
      return data ? json({ data }, response.status) : error(502, "INVALID_LOCAL_API_RESPONSE");
    }
    if (!payload) return error(502, "INVALID_LOCAL_API_RESPONSE", responseHeaders);
    if (isLogin && response.ok) {
      if (
        typeof payload !== "object" ||
        payload === null ||
        !("data" in payload) ||
        typeof payload.data !== "object" ||
        payload.data === null ||
        !("access_token" in payload.data) ||
        !("token_type" in payload.data) ||
        payload.data.token_type !== "Bearer" ||
        typeof payload.data.access_token !== "string" ||
        !TOKEN.test(payload.data.access_token) ||
        !("expires_at" in payload.data) ||
        typeof payload.data.expires_at !== "string"
      ) {
        return error(502, "INVALID_LOCAL_API_RESPONSE");
      }
      const data = payload.data as Record<string, unknown>;
      const maxAge = Math.min(
        28800,
        Math.floor((Date.parse(data.expires_at as string) - Date.now()) / 1000),
      );
      if (!Number.isFinite(maxAge) || maxAge < 1) return error(502, "INVALID_LOCAL_API_RESPONSE");
      responseHeaders.set("set-cookie", websiteLoginCookie(data.access_token as string, maxAge, request));
      responseHeaders.append("set-cookie", websiteCampusCookie("", request.url));
      responseHeaders.append("set-cookie",organizationCookie(null,request.url));
      clearLegacyWebsiteSessionCookies(responseHeaders, request.url);
      const safeData = { ...data };
      delete safeData.access_token;
      const safePayload = {
        ...(payload as Record<string, unknown>),
        data: safeData,
      };
      return json(safePayload, response.status, responseHeaders);
    }
    if (
      response.ok &&
      path[0] === "identity" &&
      path[1] === "account" &&
      ["username", "password", "logout-all"].includes(path[2] ?? "")
    ) {
      clearWebsiteSessionCookies(responseHeaders, request.url);
    }
    return json(payload, response.status, responseHeaders);
  } catch {
    return json(
      {
        error: {
          code: "LOCAL_API_UNAVAILABLE",
          message: "成长记录服务暂不可用。",
        },
      },
      503,
      responseHeaders,
    );
  }
}

export function GET(request: Request, context: RouteContext): Promise<Response> {
  return handle(request, context);
}

export function POST(request: Request, context: RouteContext): Promise<Response> {
  return handle(request, context);
}

export function PATCH(request: Request, context: RouteContext): Promise<Response> {
  return handle(request, context);
}
import {forwardWebsiteLearningReview} from "../../../../../../packages/brand-assets/website-learning-review-proxy.ts";
