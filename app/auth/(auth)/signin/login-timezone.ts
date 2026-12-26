import type { FormEvent } from "react";
export function setLoginTimezone(event: FormEvent<HTMLFormElement>) {
  const field = event.currentTarget.elements.namedItem("timezone");
  if (field instanceof HTMLInputElement)
    field.value = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
}

export function setOAuthLoginContext(event: FormEvent<HTMLFormElement>) {
  setLoginTimezone(event);
  const field = event.currentTarget.elements.namedItem("callback");
  if (field instanceof HTMLInputElement)
    field.value = new URLSearchParams(location.search).get("callback") || "/";
}
