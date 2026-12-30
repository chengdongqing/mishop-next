"use client";
import { useEffect, useEffectEvent, useState } from "react";
import { Button } from "antd";
import { useAdminT } from "@/i18n/admin/client";
import type {
  DynamicPageDraft,
  StoredDynamicPageDraft,
} from "@/modules/admin/dynamic-page/contracts";
import { returnFromDynamicEditor } from "./return";
import DynamicEditorLoading from "../[id]/dynamic-editor-loading";
import dynamic from "next/dynamic";
const DynamicPageEditor = dynamic(() => import("../[id]/dynamic-page-editor"), {
  ssr: false,
  loading: () => <DynamicEditorLoading standalone />,
});
import { useDynamicPageLibrary } from "../[id]/use-dynamic-page-library";
export default function DynamicEditorRoute({
  id,
  copy,
  productId,
  adminUserId,
}: {
  id?: number;
  copy?: number;
  productId?: number;
  adminUserId?: number;
}) {
  const t = useAdminT();
  const { library, mode, available, load, save, error } = useDynamicPageLibrary(productId);
  const [initial, setInitial] = useState<DynamicPageDraft & { references?: number }>();
  const [ready, setReady] = useState(false);
  const [missing, setMissing] = useState(false);
  const target =
    productId === undefined ? "/admin/products/dynamic-details" : "/admin/products/" + productId;
  const back = () => returnFromDynamicEditor(target);
  const prepare = useEffectEvent(async () => {
    if (!id && !copy) {
      setReady(true);
      return;
    }
    const original = id ?? copy!;
    const draft = await load(original, copy ? t("catalog.dynamicCopySuffix") : undefined);
    if (!draft) {
      setMissing(true);
      return;
    }
    setInitial({
      ...draft,
      references: copy
        ? 0
        : ((draft as StoredDynamicPageDraft).references ??
          library.items.find((item) => item.id === original)?.references ??
          0),
    });
    setReady(true);
  });
  useEffect(() => {
    if (available) void prepare();
  }, [available, id, copy]);
  if (!ready || !available)
    return missing || mode === "unavailable" || error ? (
      <div className="pod-native-editor-frame grid place-items-center">
        <div className="grid justify-items-center gap-4">
          <p>{t("catalog.dynamicStorageUnavailable")}</p>
          <Button onClick={back}>{t("catalog.dynamicClose")}</Button>
        </div>
      </div>
    ) : (
      <DynamicEditorLoading standalone onClose={back} />
    );
  return (
    <DynamicPageEditor
      adminUserId={adminUserId}
      initial={initial}
      references={initial?.references}
      onClose={back}
      onSaved={async (draft) => {
        await save(draft);
      }}
    />
  );
}
