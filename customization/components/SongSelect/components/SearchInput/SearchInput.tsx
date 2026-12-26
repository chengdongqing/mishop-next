import { SearchIcon } from "@/components/icons/customization/common/SearchIcon";
import { useFormContext } from "@pod/contexts/front/FormContext";
import { CloseCircleFilled } from "@ant-design/icons";
import classNames from "classnames";
import { useState } from "react";
import styles from "./SearchInput.module.css";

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
    <div dir={direction} className={classNames(styles.SearchInput, focused && styles.focused)}>
      {props.onConfirm ? (
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Search songs"
          onClick={props.onConfirm}
        >
          <SearchIcon className={styles.searchIcon} />
        </button>
      ) : (
        <SearchIcon
          className={styles.searchIcon}
          style={{
            cursor: props.readOnly ? "pointer" : undefined,
          }}
        />
      )}
      <input
        autoFocus={props.autoFocus}
        placeholder={props.placeholder}
        readOnly={props.readOnly}
        style={{
          cursor: props.readOnly ? "pointer" : undefined,
        }}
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
          className={styles.clearIcon}
          onClick={() => {
            props.onChange?.("");
            props.onClear?.();
          }}
        />
      )}
    </div>
  );
}
