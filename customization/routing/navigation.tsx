"use client";

import NextLink from "next/link";
import {
  useParams as useNextParams,
  usePathname,
  useRouter,
  useSearchParams as useNextSearchParams,
} from "next/navigation";
import { type ComponentProps, useCallback } from "react";

export function useParams() {
  const params = useNextParams<Record<string, string>>();
  return {
    ...params,
    id: params.id === "create" ? undefined : params.id,
    artworkId: params.artworkId === "create" ? undefined : params.artworkId,
    layerId: params.layerId || undefined,
  };
}
const prefix = "/admin/customization";
const localRoutes = new Set([
  "artworks",
  "clipart-categories",
  "color-categories",
  "multicolor-categories",
  "font-categories",
  "font-upload",
  "additional-options",
  "additional-products",
  "map-styles",
  "customized-products",
]);
function localPath(pathname: string) {
  return pathname.startsWith(prefix + "/") ? pathname.slice(prefix.length) : pathname;
}
function hostPath(path: string) {
  if (path.startsWith(prefix + "/") || path.startsWith("/admin/") || !path.startsWith("/"))
    return path;
  const segment = path.split(/[/?#]/)[1];
  return localRoutes.has(segment) ? prefix + path : path;
}

export function useLocation() {
  const pathname = usePathname();
  const search = useNextSearchParams();
  return { pathname: localPath(pathname), search: search.size ? "?" + search.toString() : "" };
}
export function useSearchParams() {
  const params = useNextSearchParams();
  return [params] as const;
}
type Options = { replace?: boolean };
export type NavigateFunction = (to: string | number, options?: Options) => void;
export function useNavigate(): NavigateFunction {
  const router = useRouter();
  const pathname = usePathname();
  const { layerId } = useParams();
  return useCallback(
    (to, options) => {
      if (typeof to === "number") {
        window.history.go(to);
        return;
      }
      const base = layerId ? pathname.slice(0, pathname.lastIndexOf("/")) : pathname;
      const href = to.startsWith("/") ? hostPath(to) : base + "/" + to;
      if (options?.replace) router.replace(href);
      else router.push(href);
    },
    [router, pathname, layerId],
  );
}
type LinkProps = Omit<ComponentProps<typeof NextLink>, "href"> & { to: string };
export function Link({ to, ...props }: LinkProps) {
  return <NextLink href={hostPath(to)} {...props} />;
}
