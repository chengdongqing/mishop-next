"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";

import { ChevronUpIcon, ChevronDownIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { findCodeRanges } from "./search";
import { closingTag, pairDelimiter } from "./pairs";
import { newlineCode } from "./newline";
import { expandTagAbbreviation } from "./abbreviations";
import { indentCode } from "./indentation";
import { navigateCodeLine } from "./selection";
import {
  attributeCompletion,
  attributeEqualsEdit,
  codeSuggestions,
  tagCompletion,
  htmlAttributeQuotePair,
} from "./completion";
import { codeCaretRect, codeOffsetAtPoint } from "./geometry";
import {
  codeSelectorRangeAt,
  type SelectorLink,
  type SelectorKind,
  type CodeRange,
} from "./class-links";

import { codePalettes, syntaxPieces, markLinkRange, type CodeAppearance } from "./syntax";
import type { CodeLanguage as Language } from "./pairs";
import CompletionMenu from "./completion-menu";
import CodeScrollbars, { CODE_SCROLL_RAIL } from "./scrollbars";
import type { CodeEditMetadata, CodeSelection } from "./history";

export type CodeEditorProps = {
  label: string;
  language: Language;
  value: string;
  onChange: (value: string, metadata?: CodeEditMetadata) => void;
  /** Optional controlled history; otherwise preserve native textarea history. */
  onUndo?: () => void;
  onRedo?: () => void;
  historySelection?: CodeSelection;
  onFormat?: () => void;
  onClassClick?: (name: string, point?: { x: number; y: number }, kind?: SelectorKind) => boolean;
  canClassJump?: (name: string, kind?: SelectorKind) => boolean;
  reveal?: CodeRange;
  appearance?: CodeAppearance;
  fontSize?: number;
  onFontSizeChange?: (delta: 1 | -1) => void;
  readOnly?: boolean;
  instructions?: string;
  scrollLabels?: { vertical: string; horizontal: string };
  searchLabels?: {
    placeholder: string;
    previous: string;
    next: string;
    close: string;
    replacement?: string;
    replace?: string;
    replaceAll?: string;
  };
};
export default function CodeEditor({
  label,
  language,
  value,
  onChange,
  onUndo,
  onRedo,
  historySelection,
  onFormat,
  onClassClick,
  canClassJump,
  reveal,
  appearance = "light",
  fontSize = 14,
  onFontSizeChange,
  readOnly = false,
  instructions = "Tab indents two spaces. Escape then Tab moves focus out of the editor.",
  scrollLabels = { vertical: "Vertical code scrollbar", horizontal: "Horizontal code scrollbar" },
  searchLabels = {
    placeholder: "Find",
    previous: "Previous match",
    next: "Next match",
    close: "Close find",
  },
}: CodeEditorProps) {
  const palette = codePalettes[appearance];
  const layer = useRef<HTMLPreElement>(null);
  const gutter = useRef<HTMLPreElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const beforeInputSelection = useRef<CodeSelection | undefined>(undefined);
  const managedHistory = !!onUndo && !!onRedo;
  const readSelection = (field: HTMLTextAreaElement): CodeSelection => ({
    start: field.selectionStart,
    end: field.selectionEnd,
    direction: field.selectionDirection,
  });
  useEffect(() => {
    const field = fieldRef.current;
    if (!field || !managedHistory) return;
    const beforeInput = (event: InputEvent) => {
      beforeInputSelection.current = readSelection(field);
      // Native Edit-menu operations use beforeinput rather than keydown.
      if (
        (event.inputType === "historyUndo" || event.inputType === "historyRedo") &&
        event.cancelable
      ) {
        event.preventDefault();
        if (event.inputType === "historyUndo") onUndo?.();
        else onRedo?.();
      }
    };
    field.addEventListener("beforeinput", beforeInput);
    return () => field.removeEventListener("beforeinput", beforeInput);
  }, [managedHistory, onUndo, onRedo]);
  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field || !historySelection) return;
    field.focus({ preventScroll: true });
    field.setSelectionRange(
      historySelection.start,
      historySelection.end,
      historySelection.direction,
    );
  }, [historySelection]);
  const releaseTab = useRef(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const searchAnchor = useRef(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [replacement, setReplacement] = useState("");
  const [query, setQuery] = useState("");
  const [matchIndex, setMatchIndex] = useState(0);
  const matches = useMemo(() => findCodeRanges(value, query), [value, query]);
  const currentMatch = matches[matchIndex % (matches.length || 1)];
  function openSearch(showReplace = false) {
    const field = fieldRef.current;
    if (field) {
      searchAnchor.current = field.selectionStart;
      const selection = field.value.slice(field.selectionStart, field.selectionEnd);
      if (selection && !selection.includes("\n")) {
        const found = findCodeRanges(value, selection);
        setQuery(selection);
        setMatchIndex(
          Math.max(
            0,
            found.findIndex((range) => range.from >= searchAnchor.current),
          ),
        );
      } else {
        setMatchIndex(
          Math.max(
            0,
            matches.findIndex((range) => range.from >= searchAnchor.current),
          ),
        );
      }
    }
    setSearchOpen(true);
    setReplaceOpen(showReplace && !readOnly);
    setSuggestions(undefined);
    if (searchOpen) {
      searchInput.current?.focus();
      searchInput.current?.select();
    }
  }
  function closeSearch() {
    setSearchOpen(false);
    setReplaceOpen(false);
    fieldRef.current?.focus();
  }
  function replaceMatches(all: boolean) {
    const field = fieldRef.current;
    if (!field || readOnly || !currentMatch || !query) return;
    const selected = all ? matches : [currentMatch];
    const from = selected[0].from,
      to = selected.at(-1)!.to;
    const chunks: string[] = [];
    let cursor = from;
    for (const range of selected) {
      chunks.push(value.slice(cursor, range.from), replacement);
      cursor = range.to;
    }
    const inserted = chunks.join("");
    const end = from + inserted.length;
    if (value.length - (to - from) + inserted.length > field.maxLength) return;
    // A single edit (even Replace All) keeps the browser's native undo history.
    field.focus();
    applyEdit(field, { from, to, replacement: inserted, start: end, end });
    searchAnchor.current = end;
    const next = findCodeRanges(value.slice(0, from) + inserted + value.slice(to), query);
    setMatchIndex(
      Math.max(
        0,
        next.findIndex((range) => range.from >= end),
      ),
    );
    searchInput.current?.focus();
  }
  function moveMatch(delta: number) {
    if (matches.length) setMatchIndex((index) => (index + delta + matches.length) % matches.length);
  }
  useLayoutEffect(() => {
    if (searchOpen) {
      searchInput.current?.focus();
      searchInput.current?.select();
    }
  }, [searchOpen]);
  const pendingJump = useRef<(SelectorLink & { x: number; y: number }) | undefined>(undefined);
  const pointer = useRef<{ x: number; y: number } | undefined>(undefined);
  const [hovered, setHovered] = useState<SelectorLink>();
  const [suggestions, setSuggestions] = useState<
    NonNullable<ReturnType<typeof codeSuggestions>> & { index: number }
  >();
  const [suggestionPosition, setSuggestionPosition] = useState<{
    x: number;
    y: number;
    above: boolean;
  }>();
  const listId = useId();
  const updateSuggestions = (field: HTMLTextAreaElement) => {
    const result =
      !readOnly && field.selectionStart === field.selectionEnd
        ? codeSuggestions(field.value, field.selectionStart, language)
        : undefined;
    setSuggestions(result ? { ...result, index: 0 } : undefined);
  };
  useLayoutEffect(() => {
    const field = fieldRef.current,
      overlay = layer.current;
    if (!suggestions || !field || !overlay) return;
    const caret = codeCaretRect(overlay, suggestions.to),
      box = field.getBoundingClientRect();
    if (!caret) return;
    const x = Math.max(8, Math.min(caret.right - box.left, field.clientWidth - 190));
    const y = caret.bottom - box.top;
    const above = y > field.clientHeight - 160;
    setSuggestionPosition({ x, y: above ? caret.top - box.top : y, above });
  }, [suggestions, value, fontSize]);
  function applyEdit(
    field: HTMLTextAreaElement,
    edit: ReturnType<typeof indentCode>,
    direction = field.selectionDirection,
  ) {
    if (
      readOnly ||
      field.value.length - (edit.to - edit.from) + edit.replacement.length > field.maxLength
    )
      return;
    if (field.value.slice(edit.from, edit.to) === edit.replacement) return;
    const next = field.value.slice(0, edit.from) + edit.replacement + field.value.slice(edit.to);
    if (managedHistory) {
      const before = readSelection(field);
      field.value = next;
      field.setSelectionRange(edit.start, edit.end, direction);
      onChange(next, { before, after: readSelection(field) });
      setSuggestions(undefined);
      return;
    }
    field.setSelectionRange(edit.from, edit.to);
    const inserted =
      typeof document.execCommand === "function" &&
      document.execCommand("insertText", false, edit.replacement);
    if (!inserted || field.value !== next) {
      field.value = next;
      onChange(next);
    }
    field.setSelectionRange(edit.start, edit.end, direction);
    setSuggestions(undefined);
  }
  const chooseSuggestion = (name: string) => {
    const field = fieldRef.current;
    if (!field || !suggestions) return;
    field.focus();
    applyEdit(
      field,
      suggestions.kind === "tag"
        ? tagCompletion(field.value, suggestions, name, language)
        : attributeCompletion(field.value, suggestions, name, language),
      "none",
    );
  };
  const clearHover = useCallback(() => {
    pointer.current = undefined;
    setHovered(undefined);
  }, []);
  const refreshHover = useCallback(
    (point: { x: number; y: number } | undefined, held: boolean) => {
      const field = fieldRef.current,
        overlay = layer.current;
      if (!held || !point || !field || !overlay || !canClassJump) {
        setHovered(undefined);
        return;
      }
      const offset = codeOffsetAtPoint(field, overlay, point);
      const hit = offset === undefined ? undefined : codeSelectorRangeAt(value, offset, language);
      const next = hit && canClassJump(hit.name, hit.kind) ? hit : undefined;
      setHovered((previous) =>
        previous?.from === next?.from && previous?.to === next?.to && previous?.name === next?.name
          ? previous
          : next,
      );
    },
    [value, language, canClassJump, fontSize],
  );
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "Meta" || event.key === "Control")
        refreshHover(pointer.current, event.metaKey || event.ctrlKey);
    };
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", clearHover);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", clearHover);
    };
  }, [refreshHover, clearHover]);
  useEffect(() => {
    clearHover();
  }, [value, language, fontSize, clearHover]);

  const helpId = useId();
  const fieldId = useId();
  function revealRange(range: CodeRange, focus: boolean) {
    const field = fieldRef.current;
    if (!field) return;
    if (focus) field.focus();
    field.setSelectionRange(range.from, range.to);
    const before = field.value.slice(0, range.from),
      lines = before.split("\n");
    const computed = getComputedStyle(field);
    const lineHeight = parseFloat(computed.lineHeight) || 22;
    field.scrollTop = Math.max(0, (lines.length - 1) * lineHeight - field.clientHeight / 2);
    const width = (parseFloat(computed.fontSize) || 14) * 0.6;
    field.scrollLeft = Math.max(0, (lines.at(-1)?.length ?? 0) * width - field.clientWidth / 2);
    if (layer.current) {
      layer.current.scrollTop = field.scrollTop;
      layer.current.scrollLeft = field.scrollLeft;
    }
    if (gutter.current) gutter.current.scrollTop = field.scrollTop;
  }
  useLayoutEffect(() => {
    if (reveal) revealRange(reveal, true);
  }, [reveal]);
  useLayoutEffect(() => {
    if (searchOpen && currentMatch) revealRange(currentMatch, false);
  }, [searchOpen, currentMatch, fontSize]);
  const colors: Record<string, string> = palette;
  const paletteStyle = {
    backgroundColor: palette.background,
    color: palette.text,
    "--dynamic-code-selection": palette.selection,
    "--dynamic-code-text": palette.text,
  } as CSSProperties;
  const highlighted = useMemo(() => syntaxPieces(value, language), [value, language]);
  const pieces = useMemo(
    () => markLinkRange(highlighted, hovered ?? (searchOpen ? currentMatch : undefined)),
    [highlighted, hovered, searchOpen, currentMatch],
  );
  const fontStyle = { fontSize, lineHeight: 1.625 };
  const lineCount = useMemo(() => value.split("\n").length, [value]);
  const lineNumbers = useMemo(
    () => Array.from({ length: lineCount }, (_, i) => String(i + 1)).join("\n"),
    [lineCount],
  );
  const searchHeight = searchOpen ? (replaceOpen ? 76 : 40) : 0;
  const gutterWidth = Math.max(36, Math.ceil(String(lineCount).length * fontSize * 0.65 + 18));
  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (field && gutter.current) gutter.current.scrollTop = field.scrollTop;
    if (field && layer.current) {
      layer.current.scrollTop = field.scrollTop;
      layer.current.scrollLeft = field.scrollLeft;
    }
  }, [fontSize, value, gutterWidth]);

  const shared =
    "absolute inset-0 m-0 block h-full w-full overflow-auto whitespace-pre border-0 bg-transparent p-4 font-mono text-sm leading-relaxed outline-none [tab-size:2]";
  return (
    <div
      data-dynamic-code-theme={appearance}
      style={paletteStyle}
      className="relative min-h-0 flex-1"
    >
      {searchOpen && (
        <div
          data-code-search=""
          className="absolute inset-x-0 top-0 z-10 grid grid-cols-[minmax(0,200px)_max-content] auto-rows-[32px] items-center justify-end gap-x-1 gap-y-1 border-b px-2 py-1 text-xs"
          style={{
            height: replaceOpen ? 76 : 40,
            backgroundColor: palette.background,
            borderColor: appearance === "dark" ? "#343b46" : "#e2e8f0",
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              closeSearch();
            } else if (
              (event.metaKey || event.ctrlKey) &&
              ["r", "f"].includes(event.key.toLowerCase())
            ) {
              event.preventDefault();
              event.stopPropagation();
              setReplaceOpen(event.key.toLowerCase() === "r" && !readOnly);
              searchInput.current?.focus();
              searchInput.current?.select();
            }
          }}
        >
          <div className="contents">
            <input
              ref={searchInput}
              aria-label={searchLabels.placeholder}
              placeholder={searchLabels.placeholder}
              value={query}
              className="h-7 w-full min-w-0 rounded border px-2 py-1 [outline:none]! focus:[outline:none]! focus-visible:[outline:none]! [box-shadow:none]! focus:[box-shadow:none]! focus-visible:[box-shadow:none]!"
              style={{
                background: palette.background,
                color: palette.text,
                borderColor: appearance === "dark" ? "#5b6471" : "#cbd5e1",
                outline: "none",
                boxShadow: "none",
              }}
              onChange={(event) => {
                const next = event.target.value;
                const found = findCodeRanges(value, next);
                setQuery(next);
                setMatchIndex(
                  Math.max(
                    0,
                    found.findIndex((range) => range.from >= searchAnchor.current),
                  ),
                );
              }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  closeSearch();
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  event.stopPropagation();
                  moveMatch(event.shiftKey ? -1 : 1);
                }
              }}
            />
            <div className="flex h-8 min-w-0 items-center justify-end gap-1">
              <span
                aria-live="polite"
                className="w-24 shrink-0 text-center text-[11px] tabular-nums"
              >
                {matches.length ? (matchIndex % matches.length) + 1 : 0}/{matches.length}
              </span>
              {(
                [
                  [searchLabels.previous, ChevronUpIcon, () => moveMatch(-1)],
                  [searchLabels.next, ChevronDownIcon, () => moveMatch(1)],
                  [searchLabels.close, XMarkIcon, closeSearch],
                ] as const
              ).map(([name, Icon, action], index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={name}
                  title={name}
                  disabled={index < 2 && !matches.length}
                  className="grid size-7 shrink-0 place-items-center rounded hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                  onClick={action}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
          {replaceOpen && (
            <div className="contents">
              <input
                aria-label={searchLabels.replacement ?? "Replace with"}
                placeholder={searchLabels.replacement ?? "Replace with"}
                value={replacement}
                className="h-7 w-full min-w-0 rounded border px-2 py-1 [outline:none]! focus:[outline:none]! focus-visible:[outline:none]! [box-shadow:none]! focus:[box-shadow:none]! focus-visible:[box-shadow:none]!"
                style={{
                  background: palette.background,
                  color: palette.text,
                  borderColor: appearance === "dark" ? "#5b6471" : "#cbd5e1",
                  outline: "none",
                  boxShadow: "none",
                }}
                onChange={(event) => setReplacement(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    event.stopPropagation();
                    replaceMatches(false);
                  }
                }}
              />
              <div className="flex h-8 min-w-0 items-center justify-end gap-1">
                <button
                  type="button"
                  className="shrink-0 rounded px-2 py-1 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                  disabled={!matches.length}
                  onClick={() => replaceMatches(false)}
                >
                  {searchLabels.replace ?? "Replace"}
                </button>
                <button
                  type="button"
                  className="shrink-0 rounded px-2 py-1 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                  disabled={!matches.length}
                  onClick={() => replaceMatches(true)}
                >
                  {searchLabels.replaceAll ?? "Replace all"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      <pre
        data-code-line-gutter=""
        ref={gutter}
        aria-hidden="true"
        dir="ltr"
        className="pointer-events-none absolute inset-y-0 left-0 m-0 overflow-hidden whitespace-pre border-e py-4 pe-2 text-right font-mono tabular-nums [scrollbar-width:none]"
        style={{
          ...fontStyle,
          width: gutterWidth,
          top: searchHeight,
          bottom: CODE_SCROLL_RAIL,
          color: appearance === "dark" ? "#8993a2" : "#7d8792",
          backgroundColor: palette.background,
          borderColor: appearance === "dark" ? "#343b46" : "#e2e8f0",
        }}
      >
        {lineNumbers + "\n"}
      </pre>
      <div
        data-code-content=""
        className="absolute inset-y-0 right-0 overflow-hidden"
        style={{
          left: gutterWidth,
          top: searchHeight,
          right: CODE_SCROLL_RAIL,
          bottom: CODE_SCROLL_RAIL,
        }}
      >
        <pre
          ref={layer}
          aria-hidden="true"
          data-dynamic-highlight=""
          dir="ltr"
          style={fontStyle}
          className={shared + " pointer-events-none [scrollbar-width:none]"}
        >
          {pieces.map((item, index) => (
            <span
              key={index}
              data-dynamic-class-hover={item.link && hovered ? "true" : undefined}
              data-code-search-match={item.link && !hovered && searchOpen ? "true" : undefined}
              style={
                item.link
                  ? {
                      color: palette.link,
                      backgroundColor: palette.linkBackground,
                      textDecoration: hovered ? "underline" : "none",
                    }
                  : item.kind
                    ? { color: colors[item.kind] }
                    : undefined
              }
            >
              {item.text}
            </span>
          ))}
        </pre>
        <span id={helpId} className="sr-only">
          {instructions}
        </span>
        <textarea
          id={fieldId}
          data-dynamic-source-input=""
          ref={fieldRef}
          aria-describedby={helpId}
          aria-autocomplete="list"
          aria-controls={suggestions ? listId : undefined}
          aria-expanded={!!suggestions}
          aria-activedescendant={suggestions ? listId + "-" + suggestions.index : undefined}
          aria-label={label}
          dir="ltr"
          spellCheck={false}
          readOnly={readOnly}
          maxLength={100000}
          value={value}
          wrap="off"
          onChange={(event) => {
            if (managedHistory) {
              const inputType = (event.nativeEvent as InputEvent).inputType;
              if (inputType === "historyUndo" || inputType === "historyRedo") {
                if (inputType === "historyUndo") onUndo?.();
                else onRedo?.();
                return;
              }
              const before = beforeInputSelection.current;
              const after = readSelection(event.currentTarget);
              const group =
                before && before.start === before.end && after.start === after.end
                  ? inputType === "insertText"
                    ? "typing"
                    : inputType === "deleteContentBackward"
                      ? "deleting"
                      : undefined
                  : undefined;
              onChange(event.target.value, { before, after, group, at: Date.now() });
              beforeInputSelection.current = undefined;
            } else onChange(event.target.value);
            updateSuggestions(event.currentTarget);
          }}
          onPointerMove={(event) => {
            pointer.current = { x: event.clientX, y: event.clientY };
            refreshHover(pointer.current, (event.metaKey || event.ctrlKey) && event.buttons === 0);
          }}
          onPointerLeave={clearHover}
          onPointerDown={(event) => {
            pendingJump.current = undefined;
            setSuggestions(undefined);
            if (
              !onClassClick ||
              !canClassJump ||
              (!event.metaKey && !event.ctrlKey) ||
              event.button !== 0 ||
              !layer.current
            )
              return;
            const offset = codeOffsetAtPoint(event.currentTarget, layer.current, {
              x: event.clientX,
              y: event.clientY,
            });
            const hit =
              offset === undefined ? undefined : codeSelectorRangeAt(value, offset, language);
            if (hit && canClassJump(hit.name, hit.kind)) {
              // Keep the active field mounted until click completes; switching on
              // pointerdown lets mouseup collapse the new field's selection.
              pendingJump.current = { ...hit, x: event.clientX, y: event.clientY };
              event.preventDefault();
            }
          }}
          onPointerCancel={() => {
            pendingJump.current = undefined;
          }}
          onClick={(event) => {
            const pending = pendingJump.current;
            pendingJump.current = undefined;
            if (!onClassClick || (!event.metaKey && !event.ctrlKey)) return;
            const field = event.currentTarget;
            const target =
              pending ??
              hovered ??
              codeSelectorRangeAt(field.value, field.selectionStart, language);
            if (target && (!canClassJump || canClassJump(target.name, target.kind))) {
              const point = pending
                ? { x: pending.x, y: pending.y }
                : { x: event.clientX, y: event.clientY };
              const didJump =
                target.kind === "class"
                  ? onClassClick(target.name, point)
                  : onClassClick(target.name, point, target.kind);
              if (didJump) event.preventDefault();
            }
          }}
          onContextMenu={(event) => {
            const pending = pendingJump.current;
            if (!pending || !event.ctrlKey || !onClassClick) return;
            event.preventDefault();
            pendingJump.current = undefined;
            window.setTimeout(() => {
              if (!canClassJump || canClassJump(pending.name, pending.kind)) {
                const point = { x: pending.x, y: pending.y };
                if (pending.kind === "class") onClassClick(pending.name, point);
                else onClassClick(pending.name, point, pending.kind);
              }
            }, 0);
          }}
          onBlur={() => {
            releaseTab.current = false;
            clearHover();
            setSuggestions(undefined);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (searchOpen && event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              closeSearch();
              return;
            }
            if ((event.metaKey || event.ctrlKey) && !event.altKey) {
              const key = event.key.toLowerCase();
              if (
                managedHistory &&
                (key === "z" || (!event.metaKey && event.ctrlKey && key === "y"))
              ) {
                event.preventDefault();
                event.stopPropagation();
                setSuggestions(undefined);
                if (!readOnly) {
                  if (event.shiftKey || key === "y") onRedo?.();
                  else onUndo?.();
                }
                return;
              }
              if (["f", "r"].includes(event.key.toLowerCase())) {
                event.preventDefault();
                event.stopPropagation();
                openSearch(event.key.toLowerCase() === "r");
                return;
              }
              if (
                !readOnly &&
                (event.code === "KeyK" || event.key.toLowerCase() === "k") &&
                !event.shiftKey &&
                onFormat
              ) {
                event.preventDefault();
                setSuggestions(undefined);
                onFormat();
                return;
              }
              if (
                onFontSizeChange &&
                (["+", "=", "Add", "-", "Subtract"].includes(event.key) ||
                  ["NumpadAdd", "NumpadSubtract"].includes(event.code))
              ) {
                event.preventDefault();
                setSuggestions(undefined);
                onFontSizeChange(
                  event.key === "-" || event.key === "Subtract" || event.code === "NumpadSubtract"
                    ? -1
                    : 1,
                );
                return;
              }
            }

            if (suggestions) {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                setSuggestions(undefined);
                return;
              }
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                const delta = event.key === "ArrowDown" ? 1 : -1;
                setSuggestions((previous) =>
                  previous
                    ? {
                        ...previous,
                        index:
                          (previous.index + delta + previous.options.length) %
                          previous.options.length,
                      }
                    : previous,
                );
                return;
              }
              if (
                (event.key === "Enter" || event.key === "Tab") &&
                !event.shiftKey &&
                !event.altKey &&
                !event.ctrlKey &&
                !event.metaKey
              ) {
                event.preventDefault();
                chooseSuggestion(suggestions.options[suggestions.index]);
                return;
              }
              if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key))
                setSuggestions(undefined);
            }
            if (
              !event.altKey &&
              !event.ctrlKey &&
              ((event.metaKey && ["ArrowLeft", "ArrowRight"].includes(event.key)) ||
                (!event.metaKey && event.shiftKey && ["Home", "End"].includes(event.key)))
            ) {
              event.preventDefault();
              clearHover();
              const field = event.currentTarget;
              const side = event.key === "ArrowLeft" || event.key === "Home" ? "left" : "right";
              const selection = navigateCodeLine(
                field.value,
                field.selectionStart,
                field.selectionEnd,
                field.selectionDirection,
                side,
                event.shiftKey,
              );
              field.setSelectionRange(selection.start, selection.end, selection.direction);
              return;
            }
            if (event.key === "Escape") {
              releaseTab.current = true;
              return;
            }
            if (event.key !== "Tab" && event.key !== "Shift") releaseTab.current = false;
            if (readOnly || event.ctrlKey || event.metaKey || event.altKey) return;
            const field = event.currentTarget;
            const direction = field.selectionDirection;
            const start = field.selectionStart,
              end = field.selectionEnd;
            let edit: ReturnType<typeof indentCode> | undefined;
            if (event.key === "Tab") {
              if (releaseTab.current) {
                releaseTab.current = false;
                return;
              }
              event.preventDefault();
              edit =
                (!event.shiftKey && start === end
                  ? expandTagAbbreviation(field.value, start, language)
                  : undefined) ?? indentCode(field.value, start, end, event.shiftKey);
            } else if (event.key === "Enter") {
              edit = newlineCode(field.value, start, end, language);
            } else if (event.key === "=" && start === end) {
              edit = attributeEqualsEdit(field.value, start, language);
            } else if (event.key === ">" && start === end) {
              const close = closingTag(field.value, start, language);
              if (close)
                edit = {
                  from: start,
                  to: end,
                  replacement: ">" + close,
                  start: start + 1,
                  end: start + 1,
                };
            } else if (start === end) {
              if (
                ((language !== "html" && [")", "]", "}", '"', "'", "`"].includes(event.key)) ||
                  (language === "html" && (event.key === '"' || event.key === "'"))) &&
                field.value[start] === event.key &&
                field.value[start - 1] !== "\\"
              ) {
                event.preventDefault();
                field.setSelectionRange(start + 1, start + 1);
                return;
              }
              const close =
                htmlAttributeQuotePair(field.value, start, event.key, language) ??
                pairDelimiter(field.value, start, event.key, language);
              if (close)
                edit = {
                  from: start,
                  to: end,
                  replacement: event.key + close,
                  start: start + 1,
                  end: start + 1,
                };
            }
            if (!edit) return;
            event.preventDefault();
            applyEdit(field, edit, direction);
          }}
          onScroll={(event) => {
            clearHover();
            setSuggestions(undefined);
            if (layer.current) {
              layer.current.scrollTop = event.currentTarget.scrollTop;
              layer.current.scrollLeft = event.currentTarget.scrollLeft;
            }
            if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop;
          }}
          style={{
            ...fontStyle,
            cursor: hovered ? "pointer" : "text",
            color: "transparent",
            backgroundColor: "transparent",
            caretColor: palette.text,
            outlineStyle: "none",
            outlineWidth: 0,
            outlineColor: "transparent",
            outlineOffset: 0,
            borderWidth: 0,
            borderStyle: "none",
            boxShadow: "none",
          }}
          className={
            shared +
            " resize-none [scrollbar-width:none] overscroll-contain focus:outline-none! focus-visible:outline-none! focus:ring-0! focus:shadow-none! selection:bg-[var(--dynamic-code-selection)] selection:text-[var(--dynamic-code-text)]"
          }
        />
        {suggestions && suggestionPosition && (
          <CompletionMenu
            id={listId}
            options={suggestions.options}
            index={suggestions.index}
            position={suggestionPosition}
            palette={palette}
            onChoose={chooseSuggestion}
          />
        )}
      </div>
      <CodeScrollbars
        field={fieldRef}
        value={value}
        fontSize={fontSize}
        appearance={appearance}
        controls={fieldId}
        top={searchHeight}
        left={gutterWidth}
        labels={scrollLabels}
      />
    </div>
  );
}
