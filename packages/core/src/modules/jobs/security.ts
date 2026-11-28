/**
 * Accepts only HTTPS URLs on the official UploadThing hosts.
 * Used before any server-side fetch/redirect so job artifacts cannot be used
 * for SSRF (javascript:, http://, userinfo tricks and look-alike hosts).
 */
export function isSafeDownloadUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return false;
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:" || url.username || url.password) return false;
    const host = url.hostname.toLowerCase();
    return host === "utfs.io" || host === "ufs.sh" || host.endsWith(".ufs.sh");
  } catch {
    return false;
  }
}
