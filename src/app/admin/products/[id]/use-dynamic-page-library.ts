"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
const libraryChanged = "mishop:dynamic-page-library-change";
import type {
  DynamicLibrary,
  DynamicPageDraft,
  DynamicPageSummary,
} from "@/modules/admin/dynamic-page/contracts";
import {
  readSessionDynamicLibrary,
  readSessionDynamicPage,
  saveSessionDynamicPage,
  bindSessionDynamicPage,
  deleteSessionDynamicPage,
} from "@/modules/admin/dynamic-page/drafts";
import {
  readDynamicPageLibrary,
  readDynamicPageDraft,
  storeDynamicPageDraft,
  bindDynamicPageDraft,
  deleteDynamicPageDraft,
} from "./dynamic-page-actions";

type Mode = "loading" | "database" | "session" | "unavailable";
export function useDynamicPageLibrary(productId?: number) {
  const pathname = usePathname();
  const [library, setLibrary] = useState<DynamicLibrary>({ items: [], selected: null });
  const [mode, setMode] = useState<Mode>("loading");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    const reload = () =>
      void readDynamicPageLibrary(productId)
        .then((result) => {
          if (!active) return;
          if (result.ok) {
            setLibrary(result.data);
            setMode("database");
          } else if (result.error === "not_configured" && process.env.NODE_ENV === "development") {
            setLibrary(readSessionDynamicLibrary(sessionStorage, productId));
            setMode("session");
          } else {
            setMode("unavailable");
            setError(result.error);
          }
        })
        .catch(() => {
          if (active) {
            setMode("unavailable");
            setError("unavailable");
          }
        });
    reload();
    window.addEventListener(libraryChanged, reload);
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) reload();
    };
    window.addEventListener("pageshow", restore);
    return () => {
      active = false;
      window.removeEventListener(libraryChanged, reload);
      window.removeEventListener("pageshow", restore);
    };
  }, [productId, pathname]);
  const available = mode === "database" || mode === "session";
  async function refresh() {
    if (mode === "session") {
      setLibrary(readSessionDynamicLibrary(sessionStorage, productId));
      return;
    }
    if (mode !== "database") return;
    const response = await readDynamicPageLibrary(productId);
    if (response.ok) setLibrary(response.data);
    else setError(response.error);
  }
  async function load(id: number, copyName?: string): Promise<DynamicPageDraft | undefined> {
    if (!available || busy) return;
    setBusy(true);
    setError("");
    try {
      let draft: DynamicPageDraft | undefined;
      if (mode === "session") draft = readSessionDynamicPage(sessionStorage, id);
      else {
        const response = await readDynamicPageDraft(id);
        if (!response.ok) throw Error(response.error);
        draft = response.data;
      }
      if (!draft) throw Error("invalid");
      if (!copyName) return draft;
      // Copy source/artifact only; never copy association, published data or
      // optimistic revision to the new shared template.
      const { name, format, source, customCss, tailwind, artifact } = draft;
      return {
        name: name.slice(0, Math.max(0, 80 - copyName.length)) + copyName,
        format,
        source,
        customCss,
        tailwind,
        artifact,
      };
    } catch (error) {
      setError(error instanceof Error ? error.message : "unavailable");
    } finally {
      setBusy(false);
    }
  }
  async function save(draft: DynamicPageDraft) {
    if (mode === "session") {
      const { savedId, ...next } = saveSessionDynamicPage(sessionStorage, productId, draft);
      setLibrary(next);
      window.dispatchEvent(new Event(libraryChanged));
      return savedId;
    }
    if (mode !== "database") throw Error("unavailable");
    const response = await storeDynamicPageDraft(productId, draft);
    if (!response.ok) {
      if (response.error === "conflict") await refresh();
      throw Error(response.error);
    }
    const { id, name, format, revision, published, references } = response.data;
    const item: DynamicPageSummary = { id, name, format, revision, published, references };
    setLibrary((value) => ({
      items: [item, ...value.items.filter((entry) => entry.id !== id)],
      selected: productId === undefined ? null : id,
    }));
    window.dispatchEvent(new Event(libraryChanged));
    // Persisted save has succeeded. Refresh counts without risking a false
    // save failure if the follow-up read has a transient connection error.
    void refresh().catch(() => setError("unavailable"));
    return id;
  }
  async function select(id: number | null) {
    if (productId === undefined || !available || busy) return;
    setBusy(true);
    setError("");
    try {
      if (mode === "session") setLibrary(bindSessionDynamicPage(sessionStorage, productId, id));
      else {
        const response = await bindDynamicPageDraft(productId, id);
        if (!response.ok) throw Error(response.error);
        setLibrary((value) => ({
          ...value,
          selected: response.data,
          items: value.items.map((item) => ({
            ...item,
            references:
              item.references +
              (item.id === response.data ? 1 : 0) -
              (item.id === value.selected ? 1 : 0),
          })),
        }));
        void refresh().catch(() => setError("unavailable"));
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "unavailable");
    } finally {
      setBusy(false);
    }
  }
  async function remove(item: DynamicPageSummary) {
    if (!available || busy) return;
    setBusy(true);
    setError("");
    try {
      if (item.references) throw Error("referenced");
      if (mode === "session") setLibrary(deleteSessionDynamicPage(sessionStorage, item.id));
      else {
        const result = await deleteDynamicPageDraft(item.id, item.revision ?? 0);
        if (!result.ok) throw Error(result.error);
        setLibrary((value) => ({
          items: value.items.filter((row) => row.id !== item.id),
          selected: value.selected === item.id ? null : value.selected,
        }));
        void refresh().catch(() => setError("unavailable"));
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "unavailable");
    } finally {
      setBusy(false);
    }
  }
  return { library, mode, available, busy, error, load, save, select, remove, refresh };
}
