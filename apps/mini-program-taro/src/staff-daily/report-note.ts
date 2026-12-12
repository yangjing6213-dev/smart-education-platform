// Match the API while avoiding Unicode property escapes on older WeChat runtimes.
export function reportNoteIssue(value: unknown, required: boolean, label: string) {
  if (value === undefined || (typeof value === "string" && !value.trim() && value.length <= 500)) {
    return required ? "请填写" + label + "。" : "";
  }
  if (typeof value !== "string" || value.length > 500) return label + "请控制在 500 字以内。";
  if (/(?:https?:\/\/|www\.|javascript:|data:)|(?:\d[ -]?){11}/iu.test(value) ||
    Array.from(value).some(ch => {
      const n = ch.charCodeAt(0);
      return (n < 32 && ![9, 10, 13].includes(n)) || (n >= 127 && n <= 159);
    })) return label + "请勿包含电话、证件号、链接或特殊控制符。";
  return "";
}

export function readReportNote(value: unknown, required: boolean, label: string) {
  const error = reportNoteIssue(value, required, label);
  if (error) throw new Error(error);
  return typeof value === "string" && value.trim() ? { reportNote: value.trim() } : {};
}
