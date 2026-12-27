"use client";
import { useState } from "react";
import AdminSkeleton from "@/components/admin/admin-skeleton";
import { readEditorSettings } from "@pod/stores/artwork/editor-settings";

export default function ArtworkEditorLoading({ embedded = false }: { embedded?: boolean }) {
  const [settings] = useState(readEditorSettings);
  return <AdminSkeleton variant="editor" embedded={embedded} previewOpen={settings.showPreview} />;
}
