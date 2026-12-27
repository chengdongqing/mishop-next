const APPROVED_HOSTS = new Set(["cdn.cnbj0.fds.api.mi-img.com", "cdn.cnbj1.fds.api.mi-img.com"]);
export const catalogMockupByteLimit = 8 * 1024 * 1024;
export function allowedCatalogCdn(value: string) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" &&
      APPROVED_HOSTS.has(u.hostname) &&
      !u.port &&
      !u.username &&
      !u.password &&
      !u.hash
      ? u
      : null;
  } catch {
    return null;
  }
}
