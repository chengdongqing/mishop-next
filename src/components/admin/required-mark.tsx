"use client";

import { useContext } from "react";
import { LocalizedEditingLanguageContext } from "./localized-text-input";

/** Visual suffix only. The corresponding input retains its semantic required
 * attribute (or server-side validation for composite controls). */
export default function RequiredMark() {
  return (
    <span aria-hidden="true" data-required-mark="" className="ms-1 text-[var(--color-error)]">
      *
    </span>
  );
}

/** Only the canonical field is mandatory; every authored translation is optional. */
export function LocalizedRequiredMark() {
  const scope = useContext(LocalizedEditingLanguageContext);
  return !scope || scope.locale === "zh-CN" ? <RequiredMark /> : null;
}
