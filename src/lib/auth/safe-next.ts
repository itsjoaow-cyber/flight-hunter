/**
 * Same-origin return path for sign-in redirects. Browsers treat "\" like "/" and drop tabs/newlines, so
 * "/\evil.com" or "/\t/evil.com" would leave the site; resolve against a placeholder origin and keep only the path.
 */
export function safeNext(value: unknown): string {
  if (typeof value !== "string" || value.length > 2048 || !value.startsWith("/")) return "/";
  // Control characters and backslashes (raw or percent-encoded) have no place in our own paths.
  if (/[\u0000-\u001f\u007f\\]|%5c|%2f%2f/i.test(value)) return "/";
  try {
    const base = "https://nip-hunter.invalid";
    const u = new URL(value, base);
    if (u.origin !== base) return "/";
    const path = `${u.pathname}${u.search}${u.hash}`;
    return path.startsWith("//") ? "/" : path;
  } catch {
    return "/";
  }
}
