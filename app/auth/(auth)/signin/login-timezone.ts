import type { FormEvent } from "react";
export function setLoginTimezone(event: FormEvent<HTMLFormElement>) {
  const field = event.currentTarget.elements.namedItem("timezone");
  if (field instanceof HTMLInputElement)
    field.value = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
}
