/** Rejects cross-site browser writes while allowing non-browser clients without Origin. */
export function hasValidWriteOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const received = new URL(origin).origin;
    const requestOrigin = new URL(request.url).origin;
    const configuredOrigin = process.env.NEXT_PUBLIC_APP_URL ? new URL(process.env.NEXT_PUBLIC_APP_URL).origin : null;
    return received === requestOrigin || received === configuredOrigin;
  } catch {
    return false;
  }
}
