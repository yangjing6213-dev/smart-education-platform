export function parseWorkbenchDraftDiscard(value: unknown): number | null {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 2 ||
    !("discard" in value) || value.discard !== true || !("version" in value) ||
    typeof value.version !== "number" || !Number.isSafeInteger(value.version) ||
    value.version < 1 || value.version >= 2147483647) return null;
  return value.version;
}
