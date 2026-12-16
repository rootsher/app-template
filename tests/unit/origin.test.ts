import { describe, expect, test, vi } from "vitest";
import { POST } from "@/app/api/jobs/example/route";
import { isSameOrigin } from "@/lib/origin";

describe("isSameOrigin", () => {
  test("accepts an Origin on the same host", () => {
    expect(isSameOrigin("https://demo-app.example.com", "demo-app.example.com")).toBe(true);
    expect(isSameOrigin("http://localhost:3000", "localhost:3000")).toBe(true);
  });

  test("rejects a foreign, missing or malformed Origin", () => {
    expect(isSameOrigin("https://evil.example.net", "demo-app.example.com")).toBe(false);
    expect(isSameOrigin("https://demo-app.example.com.evil.net", "demo-app.example.com")).toBe(false);
    expect(isSameOrigin("http://localhost:3001", "localhost:3000")).toBe(false);
    expect(isSameOrigin(undefined, "demo-app.example.com")).toBe(false);
    expect(isSameOrigin(null, "demo-app.example.com")).toBe(false);
    expect(isSameOrigin("not a url", "demo-app.example.com")).toBe(false);
    expect(isSameOrigin("https://demo-app.example.com", undefined)).toBe(false);
  });
});

test("in production only https origins pass", () => {
  vi.stubEnv("NODE_ENV", "production");
  try {
    expect(isSameOrigin("http://demo-app.example.com", "demo-app.example.com")).toBe(false);
    expect(isSameOrigin("https://demo-app.example.com", "demo-app.example.com")).toBe(true);
  } finally {
    vi.unstubAllEnvs();
  }
});

describe("POST /api/jobs/example validation", () => {
  const post = (body: string, origin: string | null = "http://app.test") =>
    POST(
      new Request("http://app.test/api/jobs/example", {
        method: "POST",
        headers: { host: "app.test", ...(origin ? { origin } : {}) },
        body,
      }),
    );

  test("403 without a matching Origin", async () => {
    expect((await post('{"socketId":"a"}', null)).status).toBe(403);
    expect((await post('{"socketId":"a"}', "http://evil.test")).status).toBe(403);
  });

  test("400 for a bad body", async () => {
    expect((await post("not json")).status).toBe(400);
    expect((await post("{}")).status).toBe(400);
    expect((await post('{"socketId":5}')).status).toBe(400);
    expect((await post(`{"socketId":"${"a".repeat(65)}"}`)).status).toBe(400);
    // Only a socket.io id is accepted: never a room name such as "admins".
    expect((await post('{"socketId":"admins"}')).status).toBe(400);
    expect((await post(`{"socketId":"${"a".repeat(19)}!"}`)).status).toBe(400);
  });
});
