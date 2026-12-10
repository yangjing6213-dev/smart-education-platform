import { cookies } from "next/headers";
import { readPlatformOwnerSession } from "../../../../../../packages/contracts/src/website-session";
import { apiOrigin } from "../../api/admin/[...path]/handler";

export async function hasPlatformOwnerSession(): Promise<boolean> {
  const session = readPlatformOwnerSession((await cookies()).toString());
  const origin = apiOrigin();
  if (!session || !origin) return false;

  try {
    const response = await fetch(new URL("/licensing/owner/context", origin), {
      cache: "no-store",
      headers: { accept: "application/json", authorization: "Bearer " + session },
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return false;
    const body: { data?: { owner?: unknown } } = await response.json();
    return body.data?.owner === true;
  } catch {
    return false;
  }
}
