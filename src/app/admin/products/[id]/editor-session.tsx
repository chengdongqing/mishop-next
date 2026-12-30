"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import Editor from "./editor";

type ExistingModel = Extract<ComponentProps<typeof Editor>["model"], { version: string }>;

/** Normal server revision changes remount the editor with fresh persisted
 * IDs. An independent publication action may hold a dirty user draft across
 * the resulting RSC refresh; release it only once the draft is saved. */
export default function EditorSession({
  model,
  audit,
}: {
  model: ExistingModel;
  audit?: ReactNode;
}) {
  const [retainedKey, setRetainedKey] = useState<string | null>(null);
  const key = retainedKey ?? model.version;
  return (
    <Editor
      key={key}
      model={model}
      audit={audit}
      onPreserveDraft={() => setRetainedKey((old) => old ?? key)}
      onReleaseDraft={() => setRetainedKey(null)}
    />
  );
}
