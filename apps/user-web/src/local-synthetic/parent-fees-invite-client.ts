import { parseParentFeePage, type ParentFeePage } from "@student-care/contracts";
import {
  approvedStudentLabels,
  projectBinding,
  projectDocuments,
  projectLedger,
  type ParentFeesSnapshot,
} from "../pages/parent-fees.js";

export type ParentFeesInviteSnapshot = Omit<ParentFeesSnapshot, "status"> & {
  readonly paging?: ParentFeePage;
  readonly refreshBy?: number;
  readonly status: ParentFeesSnapshot["status"] | "SIGNED_OUT";
};

const EMPTY: ParentFeesInviteSnapshot = {
  status: "IDLE",
  bindingStatus: "NONE",
  documents: [],
  ledger: null,
  message: "请登录机构账号。",
};

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function failure(status: number) {
  return Object.assign(new Error("家长费用服务暂不可用。"), { status });
}

function sameOrigin(value: string): string {
  const url = new URL(value);
  const localHttp =
    url.protocol === "http:" &&
    ["127.0.0.1", "localhost"].includes(url.hostname) &&
    url.port !== "";
  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    !(url.protocol === "https:" || localHttp)
  )
    throw new Error("费用资料只能通过安全的同源网页读取。");
  return url.origin;
}

export class ParentFeesInviteClient {
  private value: ParentFeesInviteSnapshot = EMPTY;
  private readonly base: string;
  private readonly fetcher: typeof fetch;
  private generation = 0;
  private busy = false;

  constructor(options: { readonly baseUrl: string; readonly fetcher?: typeof fetch }) {
    this.base = sameOrigin(options.baseUrl);
    this.fetcher = options.fetcher ?? globalThis.fetch.bind(globalThis);
  }

  get snapshot(): ParentFeesInviteSnapshot {
    return this.value;
  }

  disconnect(): void {
    this.generation += 1;
    this.busy = false;
    this.value = EMPTY;
  }

  async connect(): Promise<void> {
    if (this.busy) return;
    const generation = ++this.generation;
    this.busy = true;
    this.value = {
      ...EMPTY,
      status: "CONNECTING",
      message: "正在读取学园缴费记录…",
    };
    try {
      await this.load(generation);
    } catch (cause) {
      if (generation === this.generation) this.fail(cause);
    } finally {
      if (generation === this.generation) this.busy = false;
    }
  }

  async refresh(documentsPage = 1, ledgerPage = 1): Promise<void> {
    if (this.busy || this.value.status !== "READY") return;
    const generation = this.generation;
    this.busy = true;
    this.value = { ...EMPTY, status: "BUSY", message: "正在更新费用资料…" };
    try {
      await this.load(generation, documentsPage, ledgerPage);
    } catch (cause) {
      if (generation === this.generation) this.fail(cause);
    } finally {
      if (generation === this.generation) this.busy = false;
    }
  }

  private async load(generation: number, documentsPage = 1, ledgerPage = 1): Promise<void> {
    const requestedAt = Date.now();
    const payload = await this.request(documentsPage, ledgerPage);
    if (
      !object(payload) ||
      Object.keys(payload).sort().join(",") !== (Object.hasOwn(payload, "paging") ? "bindingApplications,documents,ledger,paging" : "bindingApplications,documents,ledger")
    )
      throw failure(502);
    const bindingStatus = projectBinding(payload.bindingApplications, Object.hasOwn(payload, "paging"));
    const documents = projectDocuments(payload.documents);
    const paging = parseParentFeePage(payload.paging, payload.documents, payload.ledger);
    if (Object.hasOwn(payload, "paging") && !paging) throw failure(502);
    const elapsed = Date.now() - requestedAt;
    if (paging && (elapsed < 0 || elapsed >= paging.refreshAfterMs)) throw failure(503);
    const page = projectLedger(paging && object(payload.ledger)
      ? { ...payload.ledger, reconciliation: paging.subtotal } : payload.ledger);
    const ledger = paging ? { ...page, reconciliation: paging.total } : page;
    const approvedLabels = approvedStudentLabels(payload.bindingApplications, !!paging);
    if (
      documents.some((row) => approvedLabels.get(row.studentAlias) !== row.studentLabel) ||
      ledger.entries.some((row) => approvedLabels.get(row.studentAlias) !== row.studentLabel)
    )
      throw failure(502);
    if (generation !== this.generation) return;
    if (bindingStatus !== "APPROVED") {
      if (documents.length > 0 || ledger.entries.length > 0) throw failure(502);
      this.value = {
        status: "READY",
        bindingStatus,
        documents: [],
        ledger: null,
        message:
          bindingStatus === "PENDING"
            ? "监护关系正在审核；审核通过后可查看费用资料。"
            : "当前没有已审核的监护关系，暂不能查看费用资料。",
      };
      return;
    }
    this.value = {
      status: "READY",
      bindingStatus,
      documents,
      ledger,
      ...(paging ? { paging, refreshBy: requestedAt + paging.refreshAfterMs } : {}),
      message: "仅显示已通过绑定审核的孩子的费用资料。提交付款确认后，仍需机构核对收款。",
    };
  }

  private async request(documents: number, ledger: number): Promise<unknown> {
    const response = await this.fetcher(new URL("/api-local/parent/fees", this.base).href, {
      method: "GET",
      headers: { "x-fees-view": String(documents) + "." + ledger },
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw failure(response.status);
    let envelope: unknown;
    try {
      envelope = await response.json();
    } catch {
      throw failure(502);
    }
    if (!object(envelope) || !("data" in envelope)) throw failure(502);
    return envelope.data;
  }

  private fail(cause: unknown): void {
    const status = object(cause) && typeof cause.status === "number" ? cause.status : 0;
    this.value = {
      ...EMPTY,
      status: status === 401 ? "SIGNED_OUT" : status === 403 ? "DENIED" : "ERROR",
      message:
        status === 401
          ? "请登录家长账号，继续查看学园缴费。"
          : status === 403
            ? "当前账号没有查看费用资料的权限，请联系机构确认。"
            : "费用资料暂时无法读取，已清除已显示内容，请稍后重试。",
    };
  }
}
