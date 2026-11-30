import {
  parseCommunityPayload,
  type PublicCommunity,
} from "../../../../../../packages/contracts/src/website-community";
export async function readPublicCommunity(): Promise<{
  state: "READY" | "ERROR" | "NOT_CONFIGURED";
  data: PublicCommunity;
}> {
  const empty: PublicCommunity = { teachers: [], reviews: [] };
  const configured = process.env.PUBLIC_API_BASE_URL,
    ref = process.env.PUBLIC_CAMPUS_REF;
  if (!configured || !ref) return { state: "NOT_CONFIGURED", data: empty };
  try {
    const base = new URL(configured);
    if (
      base.username ||
      base.password ||
      base.pathname !== "/" ||
      base.search ||
      base.hash ||
      !(
        base.protocol === "https:" ||
        (base.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(base.hostname))
      ) ||
      !/^[A-Za-z0-9._~-]{1,128}$/u.test(ref)
    )
      throw new Error("Invalid public configuration");
    const target = new URL("/public/community", base);
    target.searchParams.set("public_ref", ref);
    const response = await fetch(target, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Public read unavailable");
    const payload = await response.json(),
      data = parseCommunityPayload(payload.data, "public");
    if (!data) throw new Error("Invalid public response");
    return { state: "READY", data };
  } catch {
    return { state: "ERROR", data: empty };
  }
}
