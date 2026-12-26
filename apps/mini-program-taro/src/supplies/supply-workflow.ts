import {
  parseSupplyDraft,
  parseSupplyCommand,
  parseSupplyProjection,
  type SupplyView,
} from "../../../../packages/contracts/src/supply-workflow.ts";
/** Parse yuan into integer cents without rounding a floating-point amount. */
export function purchaseCents(value: string): number | undefined {
  const match = /^(0|[1-9]\d{0,7})(?:\.(\d{1,2}))?$/u.exec(value.trim());
  if (!match) return;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents <= 2147483647 ? cents : undefined;
}
type Get = (path: string) => Promise<unknown>;
type Post = (path: string, body: unknown) => Promise<unknown>;
const uuid = (v: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(v);
export async function loadSupplies(get: Get, admin = false) {
  const data = parseSupplyProjection(
    await get("/" + (admin ? "admin" : "staff") + "/supply-requests?format=supply-v3"),
  );
  if (!data || data.canCreate === admin || data.canReview !== admin)
    throw new Error("物资记录无法核对。");
  return data;
}
function row(value: unknown, admin = false): SupplyView {
  const projection = parseSupplyProjection({
    records: [value],
    classes: [],
    canCreate: !admin,
    canReview: admin,
  });
  if (!projection?.records[0]) throw new Error("物资回执无法核对。");
  return projection.records[0];
}
export async function saveSupply(
  post: Post,
  value: unknown,
  editing?: { id: string; version: number },
) {
  const input = parseSupplyDraft(value);
  if (
    !input ||
    (editing &&
      (!uuid(editing.id) || !Number.isSafeInteger(editing.version) || editing.version < 1))
  )
    throw new Error("申请内容不完整。");
  const path = "/staff/supply-requests" + (editing ? "/" + editing.id + "/edit" : ""),
    body = editing
      ? {
          catalog: input.catalog,
          ...(input.catalog === "CUSTOM" ? { customName: input.customName } : {}),
          quantity: input.quantity,
          ...(input.purchaseAmountCents !== undefined && { purchaseAmountCents: input.purchaseAmountCents }),
          purpose: input.purpose,
          ...(input.customPurpose && { customPurpose: input.customPurpose }),
          version: editing.version,
        }
      : input;
  const result = row(await post(path + "?format=supply-v3", body));
  if (
    result.catalog !== input.catalog ||
    (result.catalog === "CUSTOM" && (input.catalog !== "CUSTOM" || result.customName !== input.customName)) ||
    (result.purchaseAmountCents ?? null) !== (input.purchaseAmountCents ?? null) || result.quantity !== input.quantity ||
    result.purpose !== input.purpose ||
    result.classRef !== input.classRef ||
    result.campusShared !== input.campusShared || result.customPurpose !== input.customPurpose ||
    result.status !== "DRAFT" ||
    result.version !== (editing ? editing.version + 1 : 1) ||
    (editing && result.id !== editing.id)
  )
    throw new Error("保存回执不匹配，请刷新核对。");
  return result;
}
export async function actSupply(post: Post, id: string, value: unknown, admin = false) {
  const input = parseSupplyCommand(value);
  if (
    !input ||
    !uuid(id) ||
    (admin
      ? !["CONFIRM", "RETURN", "OUT_OF_STOCK"].includes(input.action)
      : !["SUBMIT", "CANCEL", "CLAIM"].includes(input.action))
  )
    throw new Error("操作不在允许范围内。");
  const result = row(
    await post(
      "/" +
        (admin ? "admin" : "staff") +
        "/supply-requests/" +
        id +
        (admin ? "/review" : "/command") + "?format=supply-v3",
      input,
    ),
    admin,
  );
  const states = {
    SUBMIT: "SUBMITTED",
    CANCEL: "CANCELLED",
    CLAIM: "CLAIMED",
    CONFIRM: "READY",
    RETURN: "RETURNED",
    OUT_OF_STOCK: "OUT_OF_STOCK",
  };
  if (
    result.id !== id ||
    result.version !== input.version + 1 ||
    result.status !== states[input.action]
  )
    throw new Error("操作回执不匹配，请刷新核对。");
  return result;
}
