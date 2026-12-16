// A state-changing request or a WebSocket handshake is accepted only when its Origin names the host it was sent to.
// A missing Origin is refused too: browsers always send one on these requests.
export function isSameOrigin(origin: string | null | undefined, host: string | null | undefined): boolean {
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
