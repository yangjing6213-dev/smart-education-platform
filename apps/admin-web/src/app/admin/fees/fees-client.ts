import { FEE_COLLECTION_UUID, parseAdminFeeCollections, parseAdminFeePage, parseFeeRegistration, type AdminFeePage, type FeeView, type FeeRegistration } from "../../../../../../packages/contracts/src/fee-collections.ts";

export type FeeStudent = { readonly id: string; readonly label: string };
export type FeeDocument = {
  readonly id: string;
  readonly version: number;
  readonly documentType: "FEE_ITEM" | "BILL" | "RECEIPT" | "AGREEMENT";
  readonly title: string;
  readonly studentId: string;
  readonly studentLabel: string;
  readonly period: string;
  readonly amountMinor: number | null;
  readonly status: "AVAILABLE" | "PAID" | "VOIDED" | "EXPIRED" | "REVOKED";
  readonly validFrom: string;
  readonly validTo: string;
  readonly summary: string;
  readonly synthetic: true;
};
export type FeeAdminSnapshot = {
  readonly paging?: AdminFeePage;
  readonly students: readonly FeeStudent[];
  readonly documents: readonly FeeDocument[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const DOCUMENT_TYPES = ["FEE_ITEM", "BILL", "RECEIPT", "AGREEMENT"] as const;
const DOCUMENT_STATUSES = ["AVAILABLE", "PAID", "VOIDED", "EXPIRED", "REVOKED"] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/u;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeLabel(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 180;
}

function parseSnapshot(value: unknown): FeeAdminSnapshot {
  if (
    !record(value) ||
    Object.keys(value).sort().join(",") !== (Object.hasOwn(value, "paging") ? "documents,paging,students,synthetic" : "documents,students,synthetic") ||
    value.synthetic !== true ||
    !Array.isArray(value.students) ||
    !Array.isArray(value.documents) ||
    value.students.length > 200 ||
    value.documents.length > 200
  )
    throw new Error("费用列表格式不正确。");

  const students = value.students.map((item): FeeStudent => {
    if (
      !record(item) ||
      Object.keys(item).sort().join(",") !== "id,label" ||
      typeof item.id !== "string" ||
      !UUID.test(item.id) ||
      !safeLabel(item.label)
    )
      throw new Error("学生选项格式不正确。");
    return { id: item.id, label: item.label };
  });
  const knownStudents = new Map(students.map((student) => [student.id, student.label]));
  const documents = value.documents.map((item): FeeDocument => {
    if (
      !record(item) ||
      Object.keys(item).sort().join(",") !==
        "amountMinor,documentType,id,period,status,studentId,studentLabel,summary,synthetic,title,validFrom,validTo,version" ||
      typeof item.id !== "string" ||
      !UUID.test(item.id) ||
      !Number.isSafeInteger(item.version) ||
      Number(item.version) < 1 ||
      !DOCUMENT_TYPES.includes(item.documentType as (typeof DOCUMENT_TYPES)[number]) ||
      typeof item.title !== "string" || item.title.trim().length === 0 || item.title.length > 120 ||
      typeof item.studentId !== "string" ||
      !safeLabel(item.studentLabel) ||
      (knownStudents.has(String(item.studentId)) && knownStudents.get(String(item.studentId)) !== item.studentLabel) ||
      typeof item.period !== "string" ||
      !/^\d{4}-(?:0[1-9]|1[0-2])$/u.test(item.period) ||
      (item.amountMinor !== null &&
        (!Number.isSafeInteger(item.amountMinor) || Number(item.amountMinor) < 0)) ||
      !DOCUMENT_STATUSES.includes(item.status as (typeof DOCUMENT_STATUSES)[number]) ||
      typeof item.validFrom !== "string" ||
      !DATE.test(item.validFrom) ||
      typeof item.validTo !== "string" ||
      !DATE.test(item.validTo) ||
      typeof item.summary !== "string" || item.summary.trim().length === 0 || item.summary.length > 500 ||
      item.synthetic !== true
    )
      throw new Error("费用记录格式不正确。");
    return item as FeeDocument;
  });
  const paging = parseAdminFeePage(value.paging, students, documents);
  if (Object.hasOwn(value, "paging") && !paging) throw new Error("费用分页信息不完整。");
  return { students, documents, ...(paging ? { paging } : {}) };
}

export class FeeAccessError extends Error {
  constructor(readonly status: 401 | 403) {
    super(status === 401 ? "登录已失效，请重新登录。" : "当前账号没有费用管理权限。");
  }
}

export type FeeCollectionOptions = NonNullable<ReturnType<typeof parseAdminFeeCollections>> & { campus_id: string };

export class FeesAdminClient {
  constructor(private readonly fetcher: typeof fetch = globalThis.fetch.bind(globalThis)) {}

  async list(view: FeeView = { documents: 1, rows: 1, name: "", classroom: "" }): Promise<FeeAdminSnapshot> {
    return parseSnapshot(await this.request("/api/admin/fees", { headers: {
      "x-fees-view": `${view.documents}.${view.rows}`,
      ...(view.name ? { "x-fees-name": encodeURIComponent(view.name) } : {}),
      ...(view.classroom ? { "x-fees-class": encodeURIComponent(view.classroom) } : {}),
    } }));
  }

  async register(id: string, value: FeeRegistration): Promise<void> {
    if (!UUID.test(id) || !parseFeeRegistration(value)) throw new Error("请核对账单和登记原因。");
    const result = await this.request(`/api/admin/fees/${id}/settlement`, { method: "POST", body: JSON.stringify(value) });
    if (!record(result) || result.id !== id || result.version !== value.expected_version + 1 ||
      result.status !== (value.action === "CORRECT" ? "AVAILABLE" : "PAID"))
      throw new Error("未能确认登记结果，请先查看最新记录。");
  }

  async create(value: {
    readonly student_id: string;
    readonly document_type: "FEE_ITEM" | "BILL" | "AGREEMENT";
    readonly title: string;
    readonly period: string;
    readonly amount_minor: number | null;
    readonly valid_from: string;
    readonly valid_to: string;
    readonly summary: string;
  }): Promise<void> {
    await this.request("/api/admin/fees", { method: "POST", body: JSON.stringify(value) });
  }

  async collections(): Promise<FeeCollectionOptions | null> {
    const value = await this.request("/api/admin/fees/collections", {}, true);
    if (value === null) return null;
    const options = parseAdminFeeCollections(value);
    if (!options || !record(value) || typeof value.campus_id !== "string" || !FEE_COLLECTION_UUID.test(value.campus_id))
      throw new Error("无法读取当前校区的群收费选项。");
    return { ...options, campus_id: value.campus_id };
  }

  async issue(value: unknown): Promise<number> {
    const data = await this.request("/api/admin/fees/collections", { method: "POST", body: JSON.stringify(value) });
    if (!record(data) || typeof data.count !== "number" || !Number.isInteger(data.count) || data.count < 1)
      throw new Error("请刷新费用列表查看发布结果。");
    return data.count;
  }

  async revoke(id: string, expectedVersion: number): Promise<void> {
    if (!UUID.test(id) || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1)
      throw new Error("撤回请求格式不正确。");
    await this.request(`/api/admin/fees/${id}/revoke`, {
      method: "POST",
      body: JSON.stringify({ expected_version: expectedVersion }),
    });
  }

  private async request(path: string, init: RequestInit = {}, optional = false): Promise<unknown> {
    const response = await this.fetcher(path, {
      ...init,
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      headers: {
        ...(init.body === undefined ? {} : { "content-type": "application/json" }),
        ...init.headers,
      },
      signal: AbortSignal.timeout(8000),
    });
    if (optional && response.status === 404) {
      void response.body?.cancel().catch(() => {});
      return null;
    }
    if (response.status === 401 || response.status === 403) {
      // Update access immediately even if the error body is empty, malformed or slow.
      void response.text().catch(() => {});
      throw new FeeAccessError(response.status);
    }
    let envelope: unknown;
    try {
      envelope = await response.json();
    } catch {
      throw new Error("费用服务返回内容无法读取。");
    }
    if (!response.ok) {
      const code = record(envelope) && record(envelope.error) ? envelope.error.code : undefined;
      if (response.status === 409) throw new Error("记录已被更新，请刷新后再试。");
      if (response.status === 404) throw new Error("记录不存在或不属于当前校区。");
      if (response.status === 400) throw new Error("请核对所选学生、班级、金额和日期。一次最多发给 200 名学生。");
      if (response.status === 413) throw new Error("提交内容过大，请缩小收款码图片或分批提交。");
      throw new Error(typeof code === "string" ? "费用操作暂不可用，请稍后重试。" : "费用服务暂不可用，请稍后重试。");
    }
    if (!record(envelope) || !Object.hasOwn(envelope, "data"))
      throw new Error("费用服务返回内容格式不正确。");
    return envelope.data;
  }
}
