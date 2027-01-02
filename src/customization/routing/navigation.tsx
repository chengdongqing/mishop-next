"use client";

import NextLink from "next/link";
import { useListDetailScope, useRetainedDetail } from "return-kit";
import { normalizeInterceptedId } from "@/lib/intercepted-detail";
import {
  useParams as useNextParams,
  usePathname,
  useRouter,
  useSearchParams as useNextSearchParams,
} from "next/navigation";
import { createContext, useContext, type ComponentProps, useCallback, type ReactNode } from "react";

type EmbeddedArtworkNavigation = {
  params: { id: string; artworkId: string; layerId?: string };
  pathname: string;
  navigate: NavigateFunction;
};
const EmbeddedArtworkContext = createContext<EmbeddedArtworkNavigation | null>(null);
export function EmbeddedArtworkNavigationProvider({
  value,
  children,
}: {
  value: EmbeddedArtworkNavigation;
  children: ReactNode;
}) {
  return (
    <EmbeddedArtworkContext.Provider value={value}>{children}</EmbeddedArtworkContext.Provider>
  );
}
export function useParams() {
  const route = useNextParams<Record<string, string>>();
  const embedded = useContext(EmbeddedArtworkContext);
  const scoped = useListDetailScope();
  const pathname = usePathname();
  const params = embedded?.params ?? route;
  const intercepted = scoped && !embedded;
  const artworkId = intercepted ? normalizeInterceptedId(params.artworkId) : params.artworkId;
  const layerId =
    intercepted && params.layerId ? normalizeInterceptedId(params.layerId) : params.layerId;
  const creating =
    artworkId === "create" || (intercepted && pathname === "/admin/customization/artworks/create");
  return {
    ...params,
    id: params.id === "create" ? undefined : params.id,
    artworkId: creating ? undefined : artworkId,
    layerId: layerId || undefined,
  };
}
const prefix = "/admin/customization";
const localRoutes = new Set([
  "artworks",
  "clipart-categories",
  "color-categories",
  "multicolor-categories",
  "font-categories",
  "material-categories",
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
  const embedded = useContext(EmbeddedArtworkContext);
  return embedded
    ? { pathname: embedded.pathname, search: "" }
    : { pathname: localPath(pathname), search: search.size ? "?" + search.toString() : "" };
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
  const { layerId, artworkId } = useParams();
  const retainedDetail = useRetainedDetail();
  const scoped = useListDetailScope();
  const embedded = useContext(EmbeddedArtworkContext);
  return useCallback(
    (to, options) => {
      if (embedded) return embedded.navigate(to, options);
      if (typeof to === "number") {
        window.history.go(to);
        return;
      }
      const base = layerId ? pathname.slice(0, pathname.lastIndexOf("/")) : pathname;
      const href = to.startsWith("/") ? hostPath(to) : base + "/" + to;
      const library = prefix + "/artworks";
      const editingArtwork =
        artworkId &&
        (pathname === library + "/" + artworkId ||
          pathname.startsWith(library + "/" + artworkId + "/"));
      if (retainedDetail && editingArtwork) {
        // Layer selection is editor state, not a new list-to-detail visit.
        // Keep one history entry for the whole editor, so close returns to
        // the exact list entry even after opening multiple layers.
        if (href === library) return router.back();
        if (href === library + "/" + artworkId || href.startsWith(library + "/" + artworkId + "/"))
          return router.replace(href, { scroll: false });
      }
      const openingArtwork = scoped && pathname === library && href.startsWith(library + "/");
      if (options?.replace) router.replace(href, openingArtwork ? { scroll: false } : undefined);
      else router.push(href, openingArtwork ? { scroll: false } : undefined);
    },
    [router, pathname, layerId, artworkId, embedded, retainedDetail, scoped],
  );
}
type LinkProps = Omit<ComponentProps<typeof NextLink>, "href"> & { to: string };
export function Link({ to, ...props }: LinkProps) {
  const scoped = useListDetailScope();
  const pathname = usePathname();
  const href = hostPath(to);
  const openingArtwork =
    scoped && pathname === prefix + "/artworks" && href.startsWith(prefix + "/artworks/");
  return <NextLink href={href} scroll={openingArtwork ? false : undefined} {...props} />;
}
