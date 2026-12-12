export type StaffEntry = readonly [url: string, title: string];

// Only local route order is stored. The key separates the same device's accounts and organizations.
export function menuKey(actor: string, organization: string) {
  const scope = organization + "/" + actor;
  let hash = 2166136261;
  for (let i = 0; i < scope.length; i++) hash = Math.imul(hash ^ scope.charCodeAt(i), 16777619);
  return "tongxin.staff.menu.v1." + (hash >>> 0).toString(36);
}

export function orderMenu(entries: readonly StaffEntry[], saved: unknown): StaffEntry[] {
  const remaining = new Map(entries.map(entry => [entry[0], entry]));
  const result: StaffEntry[] = [];
  if (Array.isArray(saved)) {
    for (const path of saved) {
      const entry = remaining.get(path);
      if (entry) {
        result.push(entry);
        remaining.delete(path);
      }
    }
  }
  return result.concat([...remaining.values()]);
}

export function moveMenu(entries: readonly StaffEntry[], from: string, to: string) {
  const order = entries.map(entry => entry[0]);
  const a = order.indexOf(from);
  const b = order.indexOf(to);
  if (a !== -1 && b !== -1) {
    order.splice(a, 1);
    order.splice(b, 0, from);
  }
  return order;
}
