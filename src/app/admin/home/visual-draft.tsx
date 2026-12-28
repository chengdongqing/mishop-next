"use client";

import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Button } from "antd";
import { useAdminT } from "@/i18n/admin/client";
import type { Result } from "@/lib/result";

type Session<T> = { expected: T; draft: T };
export function useVisualDraft<T>({
  current,
  same,
  submit,
  discardMessage,
}: {
  current: T;
  same: (a: T, b: T) => boolean;
  submit: (session: Session<T>) => Promise<Result<void>>;
  discardMessage: string;
}) {
  const t = useAdminT();
  const [session, setSession] = useState<Session<T>>();
  const [committed, setCommitted] = useState<Session<T>>();
  const awaitingRefresh = !!committed && same(current, committed.expected);
  if (committed && !awaitingRefresh) setCommitted(undefined);
  const draft = session?.draft ?? (awaitingRefresh ? committed!.draft : current);
  const [pending, start] = useTransition();
  const blocked = pending || awaitingRefresh;
  const [error, setError] = useState("");
  const dirty = !!session && !same(session.expected, session.draft);
  function change(updater: (prev: T) => T) {
    if (blocked) return;
    setError("");
    setSession((old) => ({
      expected: old?.expected ?? current,
      draft: updater(old?.draft ?? current),
    }));
  }
  function save() {
    if (!session || !dirty || blocked) return;
    start(async () => {
      try {
        const result = await submit(session);
        if (result.ok) {
          setCommitted(session);
          setSession(undefined);
          setError("");
        } else setError(result.error);
      } catch {
        setError(t("ops.save.unconfirmed"));
      }
    });
  }
  function discard() {
    setSession(undefined);
    setError("");
  }
  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    function link(event: MouseEvent) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
        return;
      const anchor = (event.target as Element | null)?.closest("a[href]");
      if (
        !(anchor instanceof HTMLAnchorElement) ||
        anchor.target === "_blank" ||
        anchor.download ||
        anchor.href === location.href
      )
        return;
      if (!window.confirm(discardMessage)) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    function route(event: Event) {
      if (!window.confirm(discardMessage)) event.preventDefault();
    }
    window.addEventListener("mishop:admin-before-navigate", route);
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", link, true);
    return () => {
      window.removeEventListener("mishop:admin-before-navigate", route);
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", link, true);
    };
  }, [dirty, discardMessage]);
  return { draft, dirty, pending, blocked, awaitingRefresh, error, change, save, discard };
}

export function VisualDraftActions({
  targetId,
  dirty,
  pending,
  blocked,
  awaitingRefresh,
  onSave,
  onDiscard,
}: {
  targetId: string;
  dirty: boolean;
  pending: boolean;
  blocked: boolean;
  awaitingRefresh: boolean;
  onSave: () => void;
  onDiscard: () => void;
}) {
  const t = useAdminT();
  const target = typeof document !== "undefined" ? document.getElementById(targetId) : null;
  const controls = dirty ? (
    <div data-visual-draft-actions className="flex flex-wrap items-center justify-end gap-2">
      <Button aria-label={t("common.cancel")} disabled={blocked} onClick={onDiscard}>
        {t("common.cancel")}
      </Button>
      <Button
        type="primary"
        size="large"
        aria-label={t("common.save")}
        disabled={blocked}
        loading={pending}
        onClick={onSave}
      >
        {t("common.save")}
      </Button>
    </div>
  ) : awaitingRefresh ? (
    <p role="status" className="text-xs text-neutral-500">
      {t("common.loading")}
    </p>
  ) : null;
  return controls && target ? createPortal(controls, target) : controls;
}
