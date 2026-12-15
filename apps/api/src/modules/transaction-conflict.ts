function adapterConflict(error: unknown) {
  if (!(error instanceof Error) || error.name !== "DriverAdapterError") return false;
  const cause = error.cause;
  return (
    typeof cause === "object" &&
    cause !== null &&
    "kind" in cause &&
    (cause.kind === "TransactionWriteConflict" || cause.kind === "UniqueConstraintViolation")
  );
}
export function knownDbConflict(e: unknown) {
  if (adapterConflict(e)) return true;
  if (!e || typeof e !== "object" || !("code" in e)) return false;
  if (e.code === "P2034" || e.code === "P2002") return true;
  if (e.code !== "P2010" || !("meta" in e) || !e.meta || typeof e.meta !== "object") return false;
  // Prisma's PostgreSQL adapter can wrap a serialization failure inside a raw-query error.
  return (
    ("code" in e.meta && ["23505", "40001", "40P01"].includes(String(e.meta.code))) ||
    ("driverAdapterError" in e.meta && adapterConflict(e.meta.driverAdapterError))
  );
}
