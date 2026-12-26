import type { FormInstance } from "antd";

type FieldName = string | number | Array<string | number>;
const focusableSelector = [
  'input:not([type="hidden"]):not([disabled])',
  "textarea:not([disabled])",
  "select:not([disabled])",
  "button:not([disabled])",
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function visible(element: HTMLElement) {
  if (element.closest('[hidden],[inert],[aria-hidden="true"]')) return false;
  const css = getComputedStyle(element);
  return (
    css.display !== "none" && css.visibility !== "hidden" && element.getClientRects().length > 0
  );
}

function validationFields(error: unknown): FieldName[] {
  if (
    !error ||
    typeof error !== "object" ||
    !("errorFields" in error) ||
    !Array.isArray(error.errorFields) ||
    ("outOfDate" in error && error.outOfDate === true)
  )
    return [];
  return error.errorFields.flatMap<FieldName>((entry: unknown) => {
    if (!entry || typeof entry !== "object" || !("name" in entry)) return [];
    const name = entry.name;
    if (typeof name === "string" || typeof name === "number") return [name];
    return Array.isArray(name) &&
      name.length > 0 &&
      name.every((part) => typeof part === "string" || typeof part === "number")
      ? [name]
      : [];
  });
}

/** Locate only a mounted, visible buyer field belonging to the active form.
 * Drawer scrolling stays within its own visible content container. */
export function focusFirstInvalidFormField(
  error: unknown,
  form?: Pick<FormInstance, "getFieldInstance">,
) {
  const behavior: ScrollBehavior =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth";
  for (const name of validationFields(error)) {
    const key = (Array.isArray(name) ? name : [name]).join("_");
    const instance: unknown = form?.getFieldInstance?.(name);
    const dom =
      instance instanceof HTMLElement
        ? instance
        : instance &&
            typeof instance === "object" &&
            "nativeElement" in instance &&
            instance.nativeElement instanceof HTMLElement
          ? instance.nativeElement
          : undefined;
    const own = dom?.closest<HTMLElement>("[data-native-form-field]");
    const candidates = own
      ? [own]
      : [...document.querySelectorAll<HTMLElement>("[data-native-form-field]")].filter(
          (el) => el.dataset.nativeFormField === key,
        );
    const field = candidates.find(visible);
    if (!field) continue;
    const control = [...field.querySelectorAll<HTMLElement>(focusableSelector)].find(
      (el) => visible(el) && el.getAttribute("aria-disabled") !== "true",
    );
    (control ?? field).focus({ preventScroll: true });
    const drawer = field.closest<HTMLElement>("[data-native-drawer-layout]");
    const fields = field.closest<HTMLElement>("[data-native-drawer-fields]");
    const scrolling = [fields, drawer].find(
      (el) =>
        el &&
        el.scrollHeight > el.clientHeight &&
        /^(auto|scroll)$/.test(getComputedStyle(el).overflowY),
    );
    if (scrolling) {
      const fieldRect = field.getBoundingClientRect(),
        containerRect = scrolling.getBoundingClientRect();
      scrolling.scrollTo({
        top: Math.max(
          0,
          scrolling.scrollTop +
            fieldRect.top -
            containerRect.top -
            (scrolling.clientHeight - fieldRect.height) / 2,
        ),
        behavior,
      });
    } else {
      field.scrollIntoView?.({ behavior, block: "center", inline: "nearest" });
    }
    return true;
  }
  return false;
}
