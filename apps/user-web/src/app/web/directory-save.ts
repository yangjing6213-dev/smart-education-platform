import {
  directoryObject,
  directoryUuid,
  parseDirectoryStudentInput,
  type DirectoryStudentInput,
} from "@student-care/contracts";

export const fresh = (cls: string): DirectoryStudentInput => ({
  name: "",
  age: null,
  gender: "UNDISCLOSED",
  school: "",
  grade: "",
  class_ref: cls,
  care_type: "LUNCH",
  contacts: [],
  emergency_contact: { name: "", phone: "" },
  record_status: "ACTIVE",
  version: 0,
});

export function validateStudent(input: DirectoryStudentInput): string {
  if (!input.name.trim()) return "请填写学生姓名。";
  const contact = input.emergency_contact;
  if (Boolean(contact.name.trim()) !== Boolean(contact.phone.trim()))
    return "紧急联系人姓名和电话需同时填写，或同时留空。";
  return parseDirectoryStudentInput(input) ? "" : "请核对资料，去除首尾空格并检查联系电话。";
}

type PendingStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function tabStorage(): PendingStorage | undefined {
  try { return window.sessionStorage; } catch { return undefined; }
}

// Persist only an outstanding random request ID. Names and draft fields stay in the form.
export class StudentCreation {
  readonly scope: string;
  private readonly storage: PendingStorage | undefined;
  private readonly key: string;
  private operation: string;

  constructor(scope: string, storage = tabStorage()) {
    this.scope = scope;
    this.storage = storage;
    this.key = "directory-create/" + scope;
    let pending: string | null | undefined;
    try { pending = storage?.getItem(this.key); } catch { /* Current page only. */ }
    this.operation = directoryUuid(pending) ? pending : crypto.randomUUID();
  }

  get id() { return this.operation; }

  begin() {
    try { this.storage?.setItem(this.key, this.operation); } catch { /* Current page only. */ }
    return this.operation;
  }

  complete() {
    try {
      if (this.storage?.getItem(this.key) === this.operation) this.storage.removeItem(this.key);
    } catch { /* Reconcile with the next authorized listing. */ }
    this.operation = crypto.randomUUID();
  }

  reconcile(students: readonly { id: string }[]) {
    if (!students.some(student => student.id === this.operation)) return false;
    this.complete();
    return true;
  }
}

export async function saveDirectory(write: () => Promise<unknown>, reload: () => Promise<unknown>) {
  const receipt = await write();
  if (!directoryObject(receipt) || receipt.saved !== true) throw new Error("未收到保存确认。");
  try {
    await reload();
    return "CURRENT";
  } catch {
    return "STALE";
  }
}
