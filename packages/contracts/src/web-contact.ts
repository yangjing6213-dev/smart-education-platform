export const WEB_CONTACT_TOPICS = {
  care: "课后托管",
  team: "教师团队",
  routine: "一日流程",
  fees: "费用咨询",
  manage: "管理形式",
  educate: "教育形式",
  other: "其他",
} as const;

export type WebContactTopic = keyof typeof WEB_CONTACT_TOPICS;

export type WebContactInput = {
  readonly request_id: string;
  readonly contact_name: string;
  readonly phone: string;
  readonly topic: WebContactTopic | null;
  readonly consent: true;
};

export type WebContactMessage = {
  readonly id: string;
  readonly contact_name: string;
  readonly phone: string;
  readonly topic: WebContactTopic | null;
  readonly received_at: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const phonePattern = /^1[3-9]\d{9}$/u;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeWebContactPhone(value: string): string {
  return value.trim().replace(/[\s-]/gu, "").replace(/^\+?86(?=1[3-9]\d{9}$)/u, "");
}

function contactDetails(value: Record<string, unknown>) {
  if (typeof value.contact_name !== "string" || typeof value.phone !== "string") return;
  const name = value.contact_name.trim().normalize("NFC");
  const phone = normalizeWebContactPhone(value.phone);
  if (!name || name.length > 40 || /[\p{C}\p{Zl}\p{Zp}]/u.test(name) || !phonePattern.test(phone)) return;
  const { topic } = value;
  if (topic !== null && (typeof topic !== "string" || !Object.prototype.hasOwnProperty.call(WEB_CONTACT_TOPICS, topic))) return;
  return { contact_name: name, phone, topic: topic as WebContactTopic | null };
}

export function parseWebContactInput(value: unknown): WebContactInput | undefined {
  if (!record(value) || Object.keys(value).length !== 5 || value.consent !== true ||
      typeof value.request_id !== "string" || !UUID.test(value.request_id)) return;
  const details = contactDetails(value);
  if (details) return { ...details, request_id: value.request_id, consent: true };
}

export function parseWebContactInbox(value: unknown): WebContactMessage[] | undefined {
  if (!record(value) || !Array.isArray(value.messages) || value.messages.length > 50) return;
  const messages: WebContactMessage[] = [];
  for (const entry of value.messages) {
    if (!record(entry) || typeof entry.id !== "string" || !UUID.test(entry.id) ||
        typeof entry.received_at !== "string" || !Number.isFinite(Date.parse(entry.received_at))) return;
    const details = contactDetails(entry);
    if (!details) return;
    messages.push({ ...details, id: entry.id, received_at: entry.received_at });
  }
  return messages;
}
