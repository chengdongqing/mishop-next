"use client";
import dynamic from "next/dynamic";
import ArtworkEditorLoading from "@pod/components/EditorWorkspace/ArtworkEditorLoading";
import { useEffect, type ReactNode } from "react";
const Editor = dynamic(() => import("@pod/features/(admin)/artwork-editor"), {
  ssr: false,
  loading: () => <ArtworkEditorLoading />,
});
export default function EditorFrame({ children }: { children: ReactNode }) {
  useEffect(() => {
    const outside = Array.from(
      document.querySelectorAll<HTMLElement>(
        "[data-admin-header], [data-admin-footer], [data-admin-frame] > aside",
      ),
    );
    const previous = outside.map((element) => element.inert);
    outside.forEach((element) => {
      element.inert = true;
    });
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      outside.forEach((element, index) => {
        element.inert = previous[index];
      });
      document.body.style.overflow = oldOverflow;
    };
  }, []);
  return (
    <div className="pod-native-editor-frame">
      <Editor>{children}</Editor>
    </div>
  );
}
