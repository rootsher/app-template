import { describe, expect, test, vi } from "vitest";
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
