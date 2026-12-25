"use client";
import { useLocale } from "next-intl";
import { useMemo } from "react";
import { parseLocale } from "../locales";
import { editorMessages } from "./editor";
import { editorExtraMessages } from "./editor-extra";
const allEditorMessages = { ...editorMessages, ...editorExtraMessages };
export type EditorPhrase = keyof typeof allEditorMessages;
export function useEditorT() {
  const locale = parseLocale(useLocale());
  return useMemo(() => {
    const index = { "zh-CN": 0, "zh-TW": 1, en: 2, ar: 3, ug: 0 }[locale];
    return (key: EditorPhrase): string => allEditorMessages[key][index];
  }, [locale]);
}

/** Translate JSX labels held by static menu/collapse configuration without changing their IDs. */
export function EditorLabel({ phrase }: { phrase: EditorPhrase }) {
  return useEditorT()(phrase);
}
