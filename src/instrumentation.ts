export function register() {
  // Fail at server start, not on the first request. Not set during `next build`.
  if (process.env.NEXT_PHASE !== "phase-production-build" && !process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set");
  }
}
