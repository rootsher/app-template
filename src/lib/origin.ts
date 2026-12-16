// A state-changing request or a WebSocket handshake is accepted only when its Origin names the host it was sent to.
// A missing Origin is refused too: browsers always send one on these requests.
export function isSameOrigin(origin: string | null | undefined, host: string | null | undefined): boolean {
  if (!origin || !host) return false;
  try {
    const url = new URL(origin);
    // https only outside local development (next dev on http://localhost).
    if (url.protocol !== "https:" && process.env.NODE_ENV === "production") return false;
    return url.host === host;
  } catch {
    return false;
  }
}
