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
  readonly campus_preference?: string;
};

export const CONTACT_STATES = { PENDING:"待回访", CONTACTED:"已联系", BOOKED:"已预约", CLOSED:"已结束" } as const;
export type WebContactUpdate = {key:string;version:number;action:"CLAIM"|"CONTACTED"|"BOOKED"|"CLOSED"};
export const isContactKey=(key:unknown):key is string=>typeof key==="string" && /^[0-9a-f]{64}$/u.test(key);
export function parseWebContactUpdate(value:unknown):WebContactUpdate|undefined {
  if (!record(value) || Object.keys(value).length!==3 || !isContactKey(value.key) ||
    typeof value.version!=="number" || !Number.isSafeInteger(value.version) || value.version<1 || value.version>2147483646 ||
    typeof value.action!=="string" || !["CLAIM","CONTACTED","BOOKED","CLOSED"].includes(value.action)) return;
  return value as WebContactUpdate;
}

export type WebContactMessage = {
  readonly key?:string;
  readonly campus_preference?:string|null;
  readonly campus_name?:string;
  readonly status?:keyof typeof CONTACT_STATES;
  readonly owner?:"FREE"|"SELF"|"OTHER";
  readonly version?:number;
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
  if (!record(value) || Object.keys(value).length !== (Object.prototype.hasOwnProperty.call(value,"campus_preference") ? 6 : 5) || value.consent !== true ||
      typeof value.request_id !== "string" || !UUID.test(value.request_id)) return;
  const details = contactDetails(value);
  const campus = value.campus_preference;
  if (Object.prototype.hasOwnProperty.call(value, "campus_preference") &&
    (typeof campus !== "string" || !campus.trim() || campus.length > 180 || /[\p{C}\p{Zl}\p{Zp}]/u.test(campus))) return;
  if (details) return { ...details, request_id: value.request_id, consent: true,
    ...(typeof campus === "string" ? {campus_preference:campus.trim()} : {}) };
}

export function parseWebContactInbox(value: unknown): WebContactMessage[] | undefined {
  if (!record(value) || !Array.isArray(value.messages) || value.messages.length > 50) return;
  const messages: WebContactMessage[] = [];
  const seen=new Set<string>();
  for (const entry of value.messages) {
    if (!record(entry) || typeof entry.id !== "string" || !UUID.test(entry.id) ||
        typeof entry.received_at !== "string" || !Number.isFinite(Date.parse(entry.received_at))) return;
    const details = contactDetails(entry);
    if (!details) return;
    const base = { ...details, id: entry.id, received_at: entry.received_at };
    if(entry.key===undefined){
      if(Object.keys(entry).some(k=>!["id","contact_name","phone","topic","received_at"].includes(k)) || messages.some(m=>m.key))return;
      messages.push(base);continue;
    }
    if(!isContactKey(entry.key) || seen.has(entry.key) || seen.size!==messages.length)return;
    seen.add(entry.key);
    if(typeof entry.campus_name!=="string" || !entry.campus_name ||
      (entry.campus_preference!==null && typeof entry.campus_preference!=="string") ||
      typeof entry.version!=="number" || !Number.isSafeInteger(entry.version) || entry.version<1 ||
      typeof entry.status!=="string" || !Object.prototype.hasOwnProperty.call(CONTACT_STATES,entry.status) ||
      (entry.owner!=="FREE" && entry.owner!=="SELF" && entry.owner!=="OTHER"))return;
    messages.push({...base,key:entry.key,version:entry.version,status:entry.status as keyof typeof CONTACT_STATES,
      owner:entry.owner,campus_name:entry.campus_name,campus_preference:entry.campus_preference});
  }
  return messages;
}
