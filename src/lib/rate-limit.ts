import "server-only";
import { createHash } from "node:crypto";

type Bucket = { startedAt: number; count: number };
const buckets = new Map<string, Bucket>();
const WINDOW_MS = 60_000;

function requestKey(request: Request, scope: string): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const address = forwarded || request.headers.get("x-real-ip") || "local";
  const agent = request.headers.get("user-agent")?.slice(0, 120) ?? "unknown";
  return createHash("sha256").update(`${scope}:${address}:${agent}`).digest("hex");
}

/** Best-effort process-local abuse control for demo/self-hosted instances. */
export function checkRateLimit(
  request: Request,
  scope: string,
  limit = 6,
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const key = requestKey(request, scope);
  const current = buckets.get(key);
  if (!current || now - current.startedAt >= WINDOW_MS) {
    buckets.set(key, { startedAt: now, count: 1 });
  } else if (current.count >= limit) {
    const retryAfterSeconds = Math.max(1, Math.ceil((WINDOW_MS - (now - current.startedAt)) / 1000));
    return { allowed: false, retryAfterSeconds };
  } else {
    current.count += 1;
  }

  if (buckets.size > 2_000) {
    for (const [bucketKey, bucket] of buckets) {
      if (now - bucket.startedAt >= WINDOW_MS) buckets.delete(bucketKey);
    }
  }

  return { allowed: true, retryAfterSeconds: 0 };
}
