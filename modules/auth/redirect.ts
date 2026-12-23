export function loginDestination(path: string | null) {
  if (
    !path?.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("\\") ||
    /[\t\r\n]/.test(path)
  )
    return "/";
  const url = new URL(path, "https://local.invalid");
  if (url.pathname.startsWith("//")) return "/";
  return url.pathname + url.search + url.hash;
}
