import type { TrustedAuthResult } from "@student-care/auth";
import { directoryUuid } from "@student-care/contracts";
// The selected campus only narrows a trusted membership; it can never grant a campus.
export function restrictCampusAuth(
  auth: TrustedAuthResult | null | undefined,
  selection: unknown,
): TrustedAuthResult | undefined {
  if (!auth) return;
  const active = auth.memberships.filter((m) => m.status === "ACTIVE");
  const campus =
    selection === undefined
      ? active.find((m) => m.campus_ids.length)?.campus_ids[0]
      : directoryUuid(selection)
        ? selection
        : undefined;
  const memberships = campus
    ? active
        .filter((m) => m.campus_ids.includes(campus))
        .map((m) => ({ ...m, campus_ids: [campus] }))
    : [];
  return { ...auth, memberships };
}
