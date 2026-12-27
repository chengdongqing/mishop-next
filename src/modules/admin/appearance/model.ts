import { localePath } from "@/modules/storefront/locale-path";

export type AdminAppearance = "system" | "light" | "dark";
export type ResolvedAdminAppearance = "light" | "dark";
export const ADMIN_APPEARANCE_QUERY = "(prefers-color-scheme: dark)";

export function parseAdminAppearance(value: string | null): AdminAppearance {
  return value === "light" || value === "dark" ? value : "system";
}
export function resolveAdminAppearance(
  value: AdminAppearance,
  systemDark: boolean,
): ResolvedAdminAppearance {
  return value === "system" ? (systemDark ? "dark" : "light") : value;
}
export function adminAppearanceScope(
  pathname: string,
  callback: string | null,
): "admin" | "login" | null {
  const locale = localePath(pathname);
  if (locale) pathname = pathname.slice(locale.length + 1) || "/";
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return "admin";
  if (!/^\/auth\/(signin|signup)(?:\/|$)/.test(pathname)) return null;
  if (
    !callback ||
    !callback.startsWith("/") ||
    callback.startsWith("//") ||
    callback.includes("\\") ||
    /[\t\r\n]/.test(callback)
  )
    return null;
  try {
    const path = new URL(callback, "https://local.invalid").pathname;
    if (path === "/admin" || path.startsWith("/admin/")) return "login";
  } catch {}
  return null;
}

// Inline, synchronous, before first body paint. No user-supplied JS or external request.
export const ADMIN_APPEARANCE_BOOTSTRAP = `(function(){
  try{localStorage.removeItem("mishop.visual-style")}catch(e){}
  try{sessionStorage.removeItem("mishop.visual-preview")}catch(e){}
  try{
    var url=new URL(location.href),ui=url.searchParams.get("ui");
    if(ui==="classic"||ui==="glass"){url.searchParams.delete("ui");history.replaceState(history.state,"",url)}
  }catch(e){}
  var path=location.pathname.replace(/^\\/(zh-CN|zh-TW|en|ar)(?=\\/)/,""),cb=new URLSearchParams(location.search).get("callback"),scope=null;
  if(path==="/admin"||path.startsWith("/admin/"))scope="admin";
  else if(/^\\/auth\\/(signin|signup)(?:\\/|$)/.test(path)&&cb&&cb.startsWith("/")&&!cb.startsWith("//")&&!cb.includes("\\\\")&&!/[\\t\\r\\n]/.test(cb)){
    try{var target=new URL(cb,"https://local.invalid").pathname;if(target==="/admin"||target.startsWith("/admin/"))scope="login"}catch(e){}
  }
  var p=document.documentElement.dataset.theme||"system";
  var dark=p==="dark"||(p!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark",dark);
  if(!scope)return;
  document.documentElement.dataset.mishopAdminScope=scope;
  document.documentElement.dataset.mishopAdminTheme=dark?"dark":"light";
})()`;
