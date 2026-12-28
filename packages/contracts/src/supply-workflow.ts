export const SUPPLY_CATALOG_LABELS = {
  STATIONERY_SET: "日常文具包",
  ART_ACTIVITY_SET: "美术活动包",
  CLEANING_SET: "清洁用品包",
  FIRST_AID_SET: "基础急救包",
  CUSTOM: "自定义物资",
} as const;
export const SUPPLY_PURPOSE_LABELS = {
  CLASS_ACTIVITY: "班级活动",
  DAILY_OPERATION: "日常运营",
  EMERGENCY_STOCK: "应急储备",
} as const;
export const SHARED_SUPPLY_LABEL = "校区共用";
export const SUPPLY_DETAIL_FORMAT = "supply-v2";
export const SUPPLY_AMOUNT_FORMAT = "supply-v3";
export const MAX_SUPPLY_PURCHASE_CENTS = 2_147_483_647;
export const SUPPLY_STATUS_LABELS = {
  DRAFT: "草稿",
  SUBMITTED: "待审核",
  RETURNED: "已退回",
  READY: "可领取",
  OUT_OF_STOCK: "审核未通过",
  CANCELLED: "已取消",
  CLAIMED: "已领取",
} as const;
export const SUPPLY_ACTION_LABELS = {
  SUBMIT: "提交审核",
  CANCEL: "取消申请",
  CLAIM: "确认领取",
  CONFIRM: "通过",
  RETURN: "退回修改",
  OUT_OF_STOCK: "不通过",
} as const;
export type SupplyAction = keyof typeof SUPPLY_ACTION_LABELS;
export type SupplyItem =
  | { catalog: Exclude<keyof typeof SUPPLY_CATALOG_LABELS, "CUSTOM"> }
  | { catalog: "CUSTOM"; customName: string };
export type SupplyDraft = SupplyItem & {
  classRef: string;
  campusShared?: true;
  customPurpose?: string;
  quantity: number;
  purchaseAmountCents?: number | null;
  purpose: keyof typeof SUPPLY_PURPOSE_LABELS;
};
export type SupplyEdit = SupplyItem & Pick<SupplyDraft, "quantity" | "purpose" | "customPurpose" | "purchaseAmountCents"> & { version: number };
export type SupplyCommand = { version: number; action: SupplyAction };
export type SupplyView = SupplyDraft & {
  id: string;
  version: number;
  status: keyof typeof SUPPLY_STATUS_LABELS;
  authorLabel: string;
  reviewerLabel: string | null;
  claimerLabel: string | null;
  createdAt: string;
  updatedAt: string;
};
export type SupplyProjection = {
  records: SupplyView[];
  classes: string[];
  canCreate: boolean;
  canReview: boolean;
};
const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const own = (v: object, key: unknown) =>
  typeof key === "string" && Object.prototype.hasOwnProperty.call(v, key);
const exact = (v: unknown, keys: readonly string[]): v is Record<string, unknown> =>
  object(v) && Object.keys(v).length === keys.length && keys.every((k) => own(v, k));
const text = (v: unknown): v is string =>
  typeof v === "string" &&
  v.trim() === v &&
  v.length > 0 &&
  v.length <= 120 &&
  Array.from(v).every((c) => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127);
const version = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;
const quantity = (v: unknown): v is number =>
  Number.isSafeInteger(v) && (v as number) >= 1 && (v as number) <= 20;
const uuid = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(v);
const time = (v: unknown): v is string =>
  typeof v === "string" &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/u.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString() === v;
export function validSupplyOption(name: unknown, type: "catalog" | "purpose"): name is string {
  const labels: readonly string[] = Object.values(type === "catalog" ? SUPPLY_CATALOG_LABELS : SUPPLY_PURPOSE_LABELS);
  return text(name) && name.length <= (type === "catalog" ? 80 : 40) &&
    !/[\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(name) && !labels.includes(name);
}
function optionKeys(v: Record<string, unknown>) {
  return [...(v.catalog === "CUSTOM" ? ["customName"] : []), ...(own(v, "customPurpose") ? ["customPurpose"] : []),
    ...(own(v, "purchaseAmountCents") ? ["purchaseAmountCents"] : [])];
}
function validScope(v: Record<string, unknown>) {
  return !own(v, "campusShared") || (v.campusShared === true && v.classRef === SHARED_SUPPLY_LABEL);
}
function fields(v: Record<string, unknown>) {
  return (
    own(SUPPLY_CATALOG_LABELS, v.catalog) &&
    (v.catalog === "CUSTOM" ? text(v.customName) && v.customName.length <= 80 && !/[\u007f-\u009f]/u.test(v.customName) : !own(v, "customName")) &&
    own(SUPPLY_PURPOSE_LABELS, v.purpose) &&
    (!own(v, "customPurpose") || validSupplyOption(v.customPurpose, "purpose")) &&
    (!own(v, "purchaseAmountCents") || v.purchaseAmountCents === null ||
      (typeof v.purchaseAmountCents === "number" && Number.isSafeInteger(v.purchaseAmountCents) &&
       v.purchaseAmountCents >= 0 && v.purchaseAmountCents <= MAX_SUPPLY_PURCHASE_CENTS)) &&
    quantity(v.quantity)
  );
}
export function parseSupplyDraft(v: unknown): SupplyDraft | null {
  return object(v) && exact(v, ["classRef", "catalog", "quantity", "purpose", ...optionKeys(v), ...(own(v, "campusShared") ? ["campusShared"] : [])]) &&
    validScope(v) &&
    (v.catalog !== "CUSTOM" || validSupplyOption(v.customName, "catalog")) &&
    text(v.classRef) &&
    v.classRef.length <= 80 &&
    fields(v)
    ? (v as SupplyDraft)
    : null;
}
export function parseSupplyEdit(v: unknown): SupplyEdit | null {
  return object(v) && exact(v, ["version", "catalog", "quantity", "purpose", ...optionKeys(v)]) && version(v.version) &&
    (v.catalog !== "CUSTOM" || validSupplyOption(v.customName, "catalog")) && fields(v)
    ? (v as SupplyEdit)
    : null;
}
export function parseSupplyCommand(v: unknown): SupplyCommand | null {
  return exact(v, ["version", "action"]) &&
    version(v.version) &&
    own(SUPPLY_ACTION_LABELS, v.action)
    ? (v as SupplyCommand)
    : null;
}
export function parseSupplyProjection(v: unknown): SupplyProjection | null {
  if (
    !exact(v, ["records", "classes", "canCreate", "canReview"]) ||
    typeof v.canCreate !== "boolean" ||
    typeof v.canReview !== "boolean" ||
    v.canCreate === v.canReview ||
    !Array.isArray(v.classes) ||
    v.classes.length > 1000 ||
    !v.classes.every(text) ||
    new Set(v.classes).size !== v.classes.length ||
    !Array.isArray(v.records) ||
    v.records.length > 5000 ||
    (v.canReview && v.classes.length > 0)
  )
    return null;
  const seen = new Set<string>();
  for (const row of v.records) {
    if (
      !object(row) || !exact(row, [
        "id",
        "version",
        "classRef",
        "catalog",
        "quantity",
        "purpose",
        "status",
        "authorLabel",
        "reviewerLabel",
        "claimerLabel",
        "createdAt",
        "updatedAt",
        ...optionKeys(row),
        ...(own(row, "campusShared") ? ["campusShared"] : []),
      ]) ||
      !uuid(row.id) ||
      seen.has(row.id) ||
      !version(row.version) ||
      !text(row.classRef) ||
      !validScope(row) ||
      !fields(row) ||
      !own(SUPPLY_STATUS_LABELS, row.status) ||
      !text(row.authorLabel) ||
      !(row.reviewerLabel === null || text(row.reviewerLabel)) ||
      !(row.claimerLabel === null || text(row.claimerLabel)) ||
      !time(row.createdAt) ||
      !time(row.updatedAt) ||
      row.updatedAt < row.createdAt
    )
      return null;
    if (
      ["READY", "RETURNED", "OUT_OF_STOCK", "CLAIMED"].includes(row.status as string) &&
      row.reviewerLabel === null
    )
      return null;
    if ((row.status === "CLAIMED") !== (row.claimerLabel !== null)) return null;
    seen.add(row.id);
  }
  return v as SupplyProjection;
}

export function supplyItemLabel(item: SupplyItem): string {
  return item.catalog === "CUSTOM" ? item.customName : SUPPLY_CATALOG_LABELS[item.catalog];
}

export function purchaseCents(value: string): number | undefined {
  const match = /^(0|[1-9]\d{0,7})(?:\.(\d{1,2}))?$/u.exec(value.trim());
  if (!match) return;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents <= MAX_SUPPLY_PURCHASE_CENTS ? cents : undefined;
}

export function supplyCostLabel(cents?: number | null): string {
  if (cents == null) return "待核价";
  return cents === 0 ? "0.00 元（免费）" : (cents / 100).toFixed(2) + " 元";
}

export function sameSupplyDraft(a: SupplyDraft, b: SupplyDraft): boolean {
  return a.classRef === b.classRef && a.campusShared === b.campusShared &&
    a.catalog === b.catalog && (a.catalog !== "CUSTOM" || (b.catalog === "CUSTOM" && a.customName === b.customName)) &&
    a.quantity === b.quantity && (a.purchaseAmountCents ?? null) === (b.purchaseAmountCents ?? null) &&
    a.purpose === b.purpose && a.customPurpose === b.customPurpose;
}
