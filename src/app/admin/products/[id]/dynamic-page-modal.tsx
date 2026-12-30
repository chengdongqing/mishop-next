"use client";
import { useEffect, useEffectEvent, useState } from "react";
import { Button, ConfigProvider } from "antd";
import AdminAntdProvider from "@/components/admin/antd-provider";
import { EditorDialog } from "@pod/components/EditorWorkspace/EditorDialog";
import { useAdminT } from "@/i18n/admin/client";
import type {
  DynamicPageDraft,
  StoredDynamicPageDraft,
} from "@/modules/admin/dynamic-page/contracts";
import DynamicEditorLoading from "./dynamic-editor-loading";
import dynamic from "next/dynamic";
const DynamicPageEditor = dynamic(() => import("./dynamic-page-editor"), {
  ssr: false,
  loading: () => <DynamicEditorLoading />,
});
import { useDynamicPageLibrary } from "./use-dynamic-page-library";
/** Uses the very same full-screen dialog as the product artwork editor.
 * No product state is saved until its own Save action. */
export default function DynamicPageModal({
  pageId,
  adminUserId,
  onClose,
  onSaved,
}: {
  pageId?: number;
  adminUserId?: number;
  onClose: () => void;
  onSaved: (id: number) => void;
}) {
  const t = useAdminT();
  const { available, mode, library, load, save, error } = useDynamicPageLibrary();
  const [initial, setInitial] = useState<DynamicPageDraft>();
  const [ready, setReady] = useState(false);
  const [missing, setMissing] = useState(false);
  const prepare = useEffectEvent(async () => {
    if (pageId) {
      const draft = await load(pageId);
      if (!draft) {
        setMissing(true);
        return;
      }
      setInitial(draft);
    }
    setReady(true);
  });
  useEffect(() => {
    if (available) void prepare();
  }, [available, pageId]);
  return (
    <AdminAntdProvider>
      <ConfigProvider
        getPopupContainer={() => document.body}
        theme={{ token: { zIndexPopupBase: 1200 } }}
      >
        <EditorDialog open title={t("catalog.dynamicPageEditor")} className="dynamic-page-modal">
          {ready && available ? (
            <DynamicPageEditor
              embedded
              adminUserId={adminUserId}
              initial={initial}
              references={
                (initial as StoredDynamicPageDraft | undefined)?.references ??
                library.items.find((p) => p.id === pageId)?.references ??
                0
              }
              onClose={onClose}
              onSaved={async (draft) => {
                const id = await save(draft);
                onSaved(id);
              }}
            />
          ) : missing || error || mode === "unavailable" ? (
            <div className="grid h-full place-items-center bg-[var(--admin-surface)]">
              <div className="grid justify-items-center gap-4">
                <p>{t("catalog.dynamicStorageUnavailable")}</p>
                <Button htmlType="button" onClick={onClose}>
                  {t("catalog.dynamicClose")}
                </Button>
              </div>
            </div>
          ) : (
            <DynamicEditorLoading onClose={onClose} />
          )}
        </EditorDialog>
      </ConfigProvider>
    </AdminAntdProvider>
  );
}
