import { createHash, timingSafeEqual } from "node:crypto";

export const AI_ACCESS_HEADER = "x-signaldesk-access-code";
const DEFAULT_DAILY_RUN_LIMIT = 100;

/** True when live-model runs need the shared access code (set AI_ACCESS_CODE on a public deployment). */
export function aiAccessCodeRequired(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.AI_ACCESS_CODE?.trim());
}

/** Constant-time comparison of the supplied header with AI_ACCESS_CODE. Always true when no code is configured. */
export function hasValidAiAccessCode(request: Request, env: NodeJS.ProcessEnv = process.env): boolean {
  const expected = env.AI_ACCESS_CODE?.trim();
  if (!expected) return true;
  const supplied = request.headers.get(AI_ACCESS_HEADER)?.trim() ?? "";
  if (!supplied) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(expected), digest(supplied));
}

export function dailyRunLimit(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.AI_DAILY_RUN_LIMIT?.trim();
  if (!raw) return DEFAULT_DAILY_RUN_LIMIT;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : DEFAULT_DAILY_RUN_LIMIT;
}

const budget = { day: "", count: 0 };

/**
 * Counts live-model investigations per UTC day in this server process. It is a
 * second line of defense for a single instance; the provider's own spending
 * limit is the hard cap across instances. A limit of 0 disables the counter.
 */
export function consumeDailyModelRun(
  env: NodeJS.ProcessEnv = process.env,
  now: Date = new Date(),
): { allowed: boolean; limit: number; used: number } {
  const limit = dailyRunLimit(env);
  const day = now.toISOString().slice(0, 10);
  if (budget.day !== day) {
    budget.day = day;
    budget.count = 0;
  }
  if (limit === 0) return { allowed: true, limit, used: budget.count };
  if (budget.count >= limit) return { allowed: false, limit, used: budget.count };
  budget.count += 1;
  return { allowed: true, limit, used: budget.count };
}

/** Test helper: forget today's count. */
export function resetDailyModelRuns(): void {
  budget.day = "";
  budget.count = 0;
}
