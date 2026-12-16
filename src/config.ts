// Every process of the app (next, worker, realtime) keeps each of its connection pools at this size or smaller,
// so a few processes never exhaust the database's connection limit.
export const POOL_MAX = 5;

export function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return url;
}

// Never log error messages: they can contain connection details. Code or name only.
export function errorCode(err: unknown): string {
  const e = err as NodeJS.ErrnoException | undefined;
  return e?.code ?? e?.name ?? "unknown";
}
