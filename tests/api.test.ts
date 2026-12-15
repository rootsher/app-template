import { afterEach, beforeEach, expect, test, vi } from "vitest";

const realUrl = process.env.DATABASE_URL;

beforeEach(() => {
  vi.resetModules();
});

afterEach(async () => {
  try {
    await (await import("@/db/client")).getPool().end();
  } catch {
    // no pool was created
  }
  process.env.DATABASE_URL = realUrl;
  vi.restoreAllMocks();
});

test("health is 200 without a database", async () => {
  delete process.env.DATABASE_URL;
  const { GET } = await import("@/app/api/health/route");
  const res = GET();
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(await res.json()).toEqual({ status: "ok" });
});

test("ready is 200 when the database answers", async () => {
  const { GET } = await import("@/app/api/ready/route");
  const res = await GET();
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(await res.json()).toEqual({ status: "ok" });
});

test("ready is 503 without details when the database is unreachable", async () => {
  process.env.DATABASE_URL = "postgres://appuser:s3cretpw@127.0.0.1:1/appdb";
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const { GET } = await import("@/app/api/ready/route");
  const res = await GET();
  expect(res.status).toBe(503);
  expect(res.headers.get("cache-control")).toBe("no-store");
  const body = await res.text();
  expect(JSON.parse(body)).toEqual({ status: "unavailable" });
  expect(body).not.toMatch(/s3cretpw|appuser|127\.0\.0\.1/);
  expect(logged).toHaveBeenCalled();
  expect(JSON.stringify(logged.mock.calls)).not.toContain("s3cretpw");
});

test("client config is off without FARO_URL and public with it", async () => {
  delete process.env.FARO_URL;
  delete process.env.FARO_APP_NAME;
  let { GET } = await import("@/app/api/client-config/route");
  let res = GET();
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ faroUrl: null, appName: "app" });

  process.env.FARO_URL = "https://faro-collector.example.invalid/collect/abc";
  process.env.FARO_APP_NAME = "demo";
  vi.resetModules();
  ({ GET } = await import("@/app/api/client-config/route"));
  res = GET();
  expect(await res.json()).toEqual({ faroUrl: "https://faro-collector.example.invalid/collect/abc", appName: "demo" });
  delete process.env.FARO_URL;
  delete process.env.FARO_APP_NAME;
});
