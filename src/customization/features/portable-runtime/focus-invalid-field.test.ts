// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vite-plus/test";
import { focusFirstInvalidFormField } from "./focus-invalid-field";

function field(key: string, control?: HTMLElement) {
  const element = document.createElement("div");
  element.dataset.nativeFormField = key;
  element.tabIndex = -1;
  element.setAttribute("role", "group");
  const markVisible = (el: HTMLElement) =>
    Object.defineProperty(el, "getClientRects", { value: () => [new DOMRect(0, 100, 100, 40)] });
  markVisible(element);
  if (control) {
    markVisible(control);
    element.append(control);
  }
  element.scrollIntoView = vi.fn();
  document.body.append(element);
  return element;
}
const errors = (...keys: string[]) => ({ errorFields: keys.map((name) => ({ name: [name] })) });
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

it("skips hidden invalid fields and focuses the first visible input, respecting reduced motion", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const hidden = field("hidden", document.createElement("input"));
  hidden.hidden = true;
  const input = document.createElement("input"),
    visible = field("visible", input);
  expect(focusFirstInvalidFormField(errors("hidden", "visible"))).toBe(true);
  expect(document.activeElement).toBe(input);
  expect(hidden.scrollIntoView).not.toHaveBeenCalled();
  expect(visible.scrollIntoView).toHaveBeenCalledWith({
    behavior: "instant",
    block: "center",
    inline: "nearest",
  });
});

it("scrolls only the drawer's scrollable form and focuses a custom option control", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const drawer = document.createElement("div"),
    fields = document.createElement("div");
  drawer.dataset.nativeDrawerLayout = "";
  fields.dataset.nativeDrawerFields = "";
  fields.style.overflowY = "auto";
  Object.defineProperties(fields, {
    scrollHeight: { value: 1500 },
    clientHeight: { value: 400 },
    scrollTop: { value: 80, writable: true },
  });
  fields.getBoundingClientRect = () => new DOMRect(0, 0, 400, 400);
  fields.scrollTo = vi.fn();
  drawer.append(fields);
  document.body.append(drawer);
  const button = document.createElement("button"),
    wrapper = field("options", button);
  wrapper.getBoundingClientRect = () => new DOMRect(0, 300, 100, 40);
  fields.append(wrapper);
  expect(focusFirstInvalidFormField(errors("options"), { getFieldInstance: () => button })).toBe(
    true,
  );
  expect(document.activeElement).toBe(button);
  expect(fields.scrollTo).toHaveBeenCalledWith({ top: 200, behavior: "smooth" });
  expect(wrapper.scrollIntoView).not.toHaveBeenCalled();
});

it("focuses the accessible wrapper when no controls are focusable and never uses stale failures", () => {
  const wrapper = field("custom");
  expect(focusFirstInvalidFormField(errors("custom"))).toBe(true);
  expect(document.activeElement).toBe(wrapper);
  expect(focusFirstInvalidFormField({ ...errors("custom"), outOfDate: true })).toBe(false);
});
