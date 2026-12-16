import { describe, expect, test } from "vitest";
import { decideScale } from "@/worker/autoscaler";
import { parseWorkerSettings } from "@/worker/settings";

const settings = { min: 1, max: 4, scaleUpQueued: 10 };

describe("decideScale", () => {
  test("adds a process when more than scaleUpQueued jobs wait per process", () => {
    expect(decideScale(1, 11, settings)).toBe("up");
    expect(decideScale(2, 21, settings)).toBe("up");
  });

  test("holds at the threshold", () => {
    expect(decideScale(1, 10, settings)).toBe("hold");
    expect(decideScale(2, 20, settings)).toBe("hold");
  });

  test("never goes above max", () => {
    expect(decideScale(4, 1000, settings)).toBe("hold");
  });

  test("removes a process when nothing waits and it is above min", () => {
    expect(decideScale(3, 0, settings)).toBe("down");
  });

  test("never goes below min", () => {
    expect(decideScale(1, 0, settings)).toBe("hold");
  });

  test("holds while a few jobs wait", () => {
    expect(decideScale(3, 5, settings)).toBe("hold");
  });

  test("min = max turns scaling off", () => {
    const fixed = { min: 2, max: 2, scaleUpQueued: 10 };
    expect(decideScale(2, 1000, fixed)).toBe("hold");
    expect(decideScale(2, 0, fixed)).toBe("hold");
  });
});

describe("parseWorkerSettings", () => {
  test("defaults", () => {
    expect(parseWorkerSettings({})).toEqual({ min: 1, max: 1, scaleUpQueued: 10 });
  });

  test("max defaults to min", () => {
    expect(parseWorkerSettings({ WORKER_MIN: "3" })).toEqual({ min: 3, max: 3, scaleUpQueued: 10 });
  });

  test("reads all three", () => {
    expect(parseWorkerSettings({ WORKER_MIN: "1", WORKER_MAX: "4", WORKER_SCALE_UP_QUEUED: "25" })).toEqual({
      min: 1,
      max: 4,
      scaleUpQueued: 25,
    });
  });

  test.each(["0", "-1", "1.5", "abc", "1e2", " 2"])("rejects %j", (value) => {
    expect(() => parseWorkerSettings({ WORKER_MIN: value })).toThrow(/WORKER_MIN must be an integer >= 1/);
    expect(() => parseWorkerSettings({ WORKER_SCALE_UP_QUEUED: value })).toThrow(/WORKER_SCALE_UP_QUEUED/);
  });

  test("rejects max below min", () => {
    expect(() => parseWorkerSettings({ WORKER_MIN: "3", WORKER_MAX: "2" })).toThrow(/WORKER_MAX must be >= WORKER_MIN/);
  });
});
