import { queues, queueSummary, type QueueSummary } from "../../../admin/workbench/queue-summary.ts";

type Outcome = QueueSummary | "UNAVAILABLE" | "FORBIDDEN";
type Read = (
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) => Promise<Response>;

// Reuse each review page's validated, campus-scoped read. Never return its rows or upstream errors.
export async function workbenchSummary(request: Request, memberships: unknown, read: Read) {
  const headers = { "cache-control": "no-store" };
  const selected = request.headers.get("x-workbench-queue");
  const pending = queues.filter((q) => selected === null || q.endpoint === selected);
  if (
    !pending.length ||
    [
      "x-tenant-id",
      "x-user-id",
      "x-campus-id",
      "x-actor-id",
      "x-member-id",
      "x-role",
      "x-roles",
    ].some((key) => request.headers.has(key))
  ) {
    return Response.json({ error: { code: "INVALID_QUEUE" } }, { status: 400, headers });
  }
  const active = Array.isArray(memberships)
    ? memberships.filter((m) => m?.status === "ACTIVE")
    : [];
  const permissions = new Set(
    active.length === 1 && Array.isArray(active[0].capabilities) ? active[0].capabilities : [],
  );
  let expired: Response | undefined;
  // Leave room for the initial identity check (8s) and the browser's 20s deadline.
  const deadline = AbortSignal.any([request.signal, AbortSignal.timeout(9000)]);
  const data: Record<string, Outcome> = {};
  for (const queue of pending) data[queue.endpoint] = "UNAVAILABLE";
  async function count(endpoint: string): Promise<Outcome> {
    const resource =
      endpoint === "staff/health-incidents"
        ? "health"
        : endpoint === "staff/notices/review"
          ? "notice"
          : null;
    if (resource && !permissions.has(resource + ":review")) return "FORBIDDEN";
    try {
      const child = new Request(new URL("/api/admin/" + endpoint, request.url), {
        headers: request.headers,
        signal: deadline,
      });
      child.headers.delete("x-workbench-queue");
      child.headers.set("x-workbench-summary", "counts");
      const response = await read(child, {
        params: Promise.resolve({ path: endpoint.split("/") }),
      });
      if (response.status === 401) expired = response;
      if (response.status === 403) return "FORBIDDEN";
      if (!response.ok) return "UNAVAILABLE";
      const summary = queueSummary(endpoint, (await response.json())?.data);
      if (!summary) return "UNAVAILABLE";
      if (summary !== "FORBIDDEN" && resource && !permissions.has(resource + ":publish"))
        summary.publish = 0;
      return summary;
    } catch {
      return "UNAVAILABLE";
    }
  }
  // Limit concurrent large upstream lists. Dispose each response as soon as its count is known.
  async function worker() {
    while (!expired && !deadline.aborted) {
      const queue = pending.shift();
      if (!queue) break;
      data[queue.endpoint] = await count(queue.endpoint);
    }
  }
  await Promise.all(Array.from({ length: Math.min(pending.length, 4) }, worker));
  if (expired) {
    const headersOut = new Headers(headers);
    for (const value of expired.headers.getSetCookie()) headersOut.append("set-cookie", value);
    return Response.json(
      { error: { code: "UNAUTHENTICATED" } },
      { status: 401, headers: headersOut },
    );
  }
  return Response.json({ data }, { headers });
}
