import { AdminSearchGlyph } from "@/components/admin/search-icon";
import { SearchIcon } from "@/components/icons/customization/common/SearchIcon";
import { useFormContext } from "@pod/contexts/front/FormContext";
import { CloseCircleFilled } from "@ant-design/icons";
import classNames from "classnames";
import { useState } from "react";

interface SearchInputProps {
  value?: string;
  readOnly?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  onChange?: (value: string) => void;
  onConfirm?: () => void;
  onClear?: () => void;
}

export function SearchInput(props: SearchInputProps) {
  const { direction } = useFormContext();
  const [focused, setFocused] = useState(false);

  return (
    <div
      dir={direction}
      className={classNames(
        "admin-search-control flex h-14 w-full items-center rounded-lg border bg-[var(--color-bg,#fff)] px-3 text-[16px] leading-[1.5] transition-all duration-200 hover:border-[var(--color-focus,#1350de)]",
        focused ? "border-[var(--color-focus,#1350de)]" : "border-[var(--color-border,#d9d9d9)]",
      )}
    >
      {props.onConfirm ? (
        <button
          type="button"
          className="admin-search-song-submit cursor-pointer border-0 bg-transparent p-0"
          aria-label="Search songs"
          onClick={props.onConfirm}
        >
          <AdminSearchGlyph
            classic={
              <SearchIcon className="me-2.5 text-[20px] text-[var(--color-text-muted,#9ca3af)]" />
            }
          />
        </button>
      ) : (
        <AdminSearchGlyph
          classic={
            <SearchIcon
              className="me-2.5 text-[20px] text-[var(--color-text-muted,#9ca3af)]"
              style={{ cursor: props.readOnly ? "pointer" : undefined }}
            />
          }
        />
      )}
      <input
        autoFocus={props.autoFocus}
        placeholder={props.placeholder}
        readOnly={props.readOnly}
        style={{
          cursor: props.readOnly ? "pointer" : undefined,
        }}
        className="min-w-0 flex-1 bg-transparent pt-0.5 text-[16px] text-[var(--color-text-primary,#222)] placeholder:text-[var(--color-text-muted,#757575)] focus-visible:shadow-none focus-visible:outline-none! [&::-webkit-search-cancel-button]:hidden"
        type={"search"}
        aria-label={props.placeholder || "Search songs"}
        value={props.value}
        onChange={(e) => {
          e.stopPropagation();
          props.onChange?.(e.target.value);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && props.onConfirm && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.stopPropagation();
            props.onConfirm();
          }
        }}
      />
      {props.value && (
        <CloseCircleFilled
          className="ms-2.5 text-[var(--color-text-secondary,#6b7280)] transition-all duration-200 hover:text-[var(--color-text-muted,#9ca3af)]"
          onClick={() => {
            props.onChange?.("");
            props.onClear?.();
          }}
        />
      )}
    </div>
  );
}
