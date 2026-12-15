/* global URL, fetch, AbortSignal */
import { NextResponse } from "next/server";
import { apiOrigin } from "./app/api-local/[...path]/handler.ts";

export const config = { matcher: ["/assets/campus-dynamics/:path*", "/", "/home", "/visitor/:path*", "/web/visitor/:path*"] };
const invalid = () =>
  new NextResponse("机构公开入口无效，请使用机构提供的专属链接。", {
    status: 404,
    headers: { "cache-control": "no-store", "content-type": "text/plain; charset=utf-8" },
  });
export async function proxy(request) {
  if (request.nextUrl.pathname.startsWith("/assets/campus-dynamics/"))
    return new NextResponse(null, { status: 410, headers: { "cache-control": "no-store" } });
  const query = request.nextUrl.searchParams;
  const slugs = ["slug", "org", "organization"].flatMap((key) => query.getAll(key)),
    refs = ["public_ref", "publicRef"].flatMap((key) => query.getAll(key));
  if (["tenant_id", "tenantId", "organizationId", "organization_id"].some((key) => query.has(key)))
    return invalid();
  if (!slugs.length && !refs.length) return NextResponse.next();
  if (slugs.length > 1 || refs.length > 1) return invalid();
  let slug = slugs[0];
  if (slug !== undefined && !/^[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$/u.test(slug)) return invalid();
  if (refs.length) {
    const ref = refs[0],
      origin = apiOrigin();
    if (!/^[A-Za-z0-9._~-]{1,128}$/u.test(ref)) return invalid();
    if (!origin) return new NextResponse("机构服务暂不可用，请稍后重试。", { status: 503 });
    try {
      const res = await fetch(new URL("/licensing/public-ref/" + encodeURIComponent(ref), origin), {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (res.status === 404) return invalid();
      if (!res.ok) throw new Error();
      const { data } = await res.json();
      if (
        !data ||
        data.publicRef !== ref ||
        typeof data.slug !== "string" ||
        !/^[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$/u.test(data.slug) ||
        (slug && slug !== data.slug)
      )
        return invalid();
      slug = data.slug;
    } catch {
      return new NextResponse("机构服务暂不可用，请稍后重试。", {
        status: 503,
        headers: { "cache-control": "no-store" },
      });
    }
  }
  // Serve the scoped page at the old link without exposing the internal Next host.
  const target = request.nextUrl.clone();
  target.pathname = "/web/org/" + slug;
  target.search = "";
  return NextResponse.rewrite(target, { headers: { "cache-control": "no-store" } });
}
