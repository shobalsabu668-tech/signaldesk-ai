import { afterEach, describe, expect, it } from "vitest";
import {
  AI_ACCESS_HEADER,
  aiAccessCodeRequired,
  consumeDailyModelRun,
  dailyRunLimit,
  hasValidAiAccessCode,
  resetDailyModelRuns,
} from "./ai-access";

const env = (values: Record<string, string> = {}): NodeJS.ProcessEnv => ({ NODE_ENV: "test", ...values });
const request = (code?: string) => new Request("https://app.example/api/investigations", {
  method: "POST",
  headers: code === undefined ? {} : { [AI_ACCESS_HEADER]: code },
});

afterEach(() => resetDailyModelRuns());

describe("live AI access code", () => {
  it("is open when no code is configured", () => {
    expect(aiAccessCodeRequired(env())).toBe(false);
    expect(hasValidAiAccessCode(request(), env())).toBe(true);
  });

  it("requires the exact configured code", () => {
    const configured = env({ AI_ACCESS_CODE: "judge-2026" });
    expect(aiAccessCodeRequired(configured)).toBe(true);
    expect(hasValidAiAccessCode(request(), configured)).toBe(false);
    expect(hasValidAiAccessCode(request(""), configured)).toBe(false);
    expect(hasValidAiAccessCode(request("judge-2025"), configured)).toBe(false);
    expect(hasValidAiAccessCode(request("judge-2026"), configured)).toBe(true);
    expect(hasValidAiAccessCode(request("  judge-2026 "), configured)).toBe(true);
  });
});

describe("daily model-run budget", () => {
  it("defaults to 100 and accepts 0 as unlimited", () => {
    expect(dailyRunLimit(env())).toBe(100);
    expect(dailyRunLimit(env({ AI_DAILY_RUN_LIMIT: "abc" }))).toBe(100);
    expect(dailyRunLimit(env({ AI_DAILY_RUN_LIMIT: "0" }))).toBe(0);
  });

  it("stops at the limit and resets on the next UTC day", () => {
    const limited = env({ AI_DAILY_RUN_LIMIT: "2" });
    const day1 = new Date("2026-12-03T10:00:00Z");
    expect(consumeDailyModelRun(limited, day1).allowed).toBe(true);
    expect(consumeDailyModelRun(limited, day1).allowed).toBe(true);
    expect(consumeDailyModelRun(limited, day1)).toMatchObject({ allowed: false, used: 2 });
    expect(consumeDailyModelRun(limited, new Date("2026-12-04T00:00:01Z"))).toMatchObject({ allowed: true, used: 1 });
  });

  it("never blocks when the limit is 0", () => {
    const unlimited = env({ AI_DAILY_RUN_LIMIT: "0" });
    for (let index = 0; index < 500; index += 1) expect(consumeDailyModelRun(unlimited).allowed).toBe(true);
  });
});
