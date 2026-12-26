import { Input, type InputRef } from "antd";
import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
type Props = {
  title: string;
  isEditing: boolean;
  onIsEditingChange: (value: boolean) => void;
  onRename: (value: string) => void;
  editable?: boolean;
  placeholder: string;
  className?: string;
  style?: CSSProperties;
};
/** Shared inline layer title editor. Editors inject their own persistence rules. */
export const EditorLayerTitle = memo(function EditorLayerTitle({
  title,
  isEditing,
  onIsEditingChange,
  onRename,
  editable = true,
  placeholder,
  className,
  style,
}: Props) {
  const [draft, setDraft] = useState(title);
  const inputRef = useRef<InputRef | null>(null);
  const cancelled = useRef(false);
  const committed = useRef(false);
  useEffect(() => {
    if (isEditing) {
      cancelled.current = false;
      committed.current = false;
      inputRef.current?.select();
    } else setDraft(title);
  }, [isEditing, title]);
  function finish() {
    if (cancelled.current || committed.current) return;
    committed.current = true;
    onIsEditingChange(false);
    if (draft.trim()) onRename(draft);
    else setDraft(title);
  }
  return (
    <div
      className={className}
      style={style}
      onDoubleClick={() => {
        if (editable) {
          setDraft(title);
          onIsEditingChange(true);
        }
      }}
    >
      {!isEditing ? (
        title || "--"
      ) : (
        <Input
          ref={inputRef}
          autoFocus
          placeholder={placeholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={finish}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              finish();
            } else if (e.key === "Escape") {
              cancelled.current = true;
              onIsEditingChange(false);
            }
          }}
        />
      )}
    </div>
  );
});
