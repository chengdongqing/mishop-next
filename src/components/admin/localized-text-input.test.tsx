// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import LocalizedTextInput from "./localized-text-input";
import type { LocalizedTextTranslations } from "@/i18n/localized-content";

vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));

it("one controlled input switches four languages, keeps default and other translations, permits optional entries and Arabic RTL", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const submit = vi.fn();
  function Example() {
    const [value, setValue] = useState("默认内容");
    const [translations, setTranslations] = useState<LocalizedTextTranslations>({
      en: "English",
      ar: "العربية",
    });
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <LocalizedTextInput
          label="名称"
          value={value}
          translations={translations}
          onChange={(base, tr) => {
            setValue(base);
            setTranslations(tr);
          }}
          required
          name="name"
          translationsName="nameTranslations"
          multiline
          rows={4}
          maxLength={80}
          translationMaxLength={150}
          historyField
        />
      </form>
    );
  }
  try {
    await act(async () => root.render(<Example />));
    const form = host.querySelector("form")!;
    const field = () => host.querySelector<HTMLTextAreaElement>("textarea")!;
    expect(field().value).toBe("默认内容");
    expect(field().required).toBe(true);
    expect(field().rows).toBe(4);
    expect(field().name).toBe("name");
    expect(field().maxLength).toBe(80);
    expect(field().hasAttribute("data-variant-history-field")).toBe(true);
    const switchTo = async (language: string) => {
      await act(async () =>
        host
          .querySelector(".ant-select")!
          .dispatchEvent(new MouseEvent("mousedown", { bubbles: true })),
      );
      const options = [...document.querySelectorAll<HTMLElement>(".ant-select-item-option")];
      expect(options.find((el) => el.textContent?.includes("简体中文"))?.textContent).toBe(
        "简体中文",
      );
      expect(options.find((el) => el.textContent?.includes("English"))?.textContent).toContain("✓");
      const chosen = options.find((el) => el.textContent?.includes(language));
      expect(chosen).toBeDefined();
      await act(async () => chosen!.click());
    };
    const write = async (text: string) =>
      act(async () => {
        const el = field();
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
          el,
          text,
        );
        el.dispatchEvent(new Event("input", { bubbles: true }));
      });
    await switchTo("繁體中文");
    expect(field().value).toBe("");
    expect(field().required).toBe(false);
    expect(field().name).toBe("");
    expect(field().maxLength).toBe(150);
    expect(form.checkValidity()).toBe(true);
    await act(async () => form.requestSubmit());
    expect(submit).toHaveBeenCalledTimes(1);
    await write("繁體內容");
    await switchTo("English");
    expect(field().value).toBe("English");
    await write("New English");
    await switchTo("العربية");
    expect(field().value).toBe("العربية");
    expect(field().dir).toBe("rtl");
    expect(field().style.textAlign).toBe("right");
    await switchTo("简体中文");
    expect(field().value).toBe("默认内容");
    expect(field().dir).toBe("ltr");
    expect(field().required).toBe(true);
    expect(new FormData(form).get("name")).toBe("默认内容");
    expect(JSON.parse(new FormData(form).get("nameTranslations") as string)).toEqual({
      "zh-TW": "繁體內容",
      en: "New English",
      ar: "العربية",
    });
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("base-only read-only locks structural text but leaves translated field editable; disabled excludes native form fields", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  const change = vi.fn();
  try {
    const render = async (disabled = false) =>
      act(async () =>
        root.render(
          <form>
            <LocalizedTextInput
              value="SKU"
              translations={{ en: "Name" }}
              label="SKU"
              onChange={change}
              baseReadOnly
              required
              name="sku"
              disabled={disabled}
            />
          </form>,
        ),
      );
    await render();
    const field = () => host.querySelector<HTMLInputElement>("input.ant-input")!;
    expect(field().readOnly).toBe(true);
    await act(async () =>
      host
        .querySelector(".ant-select")!
        .dispatchEvent(new MouseEvent("mousedown", { bubbles: true })),
    );
    const english = [...document.querySelectorAll<HTMLElement>(".ant-select-item-option")].find(
      (el) => el.textContent?.includes("English"),
    )!;
    await act(async () => english.click());
    expect(field().readOnly).toBe(false);
    expect(field().value).toBe("Name");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        field(),
        "English SKU",
      );
      field().dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(change).toHaveBeenCalledWith("SKU", { en: "English SKU" });
    await render(true);
    expect(field().disabled).toBe(true);
    expect(new FormData(host.querySelector("form")!).has("sku")).toBe(false);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("a missing required default still blocks native submission if an alternate language is selected", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host),
    submit = vi.fn();
  try {
    await act(async () =>
      root.render(
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <LocalizedTextInput
            value=""
            translations={{ en: "Only English" }}
            label="标题"
            onChange={() => {}}
            required
            name="title"
          />
        </form>,
      ),
    );
    const form = host.querySelector("form")!;
    expect(host.querySelector('[role="combobox"]')?.getAttribute("aria-label")).toContain("标题");
    await act(async () =>
      host
        .querySelector(".ant-select")!
        .dispatchEvent(new MouseEvent("mousedown", { bubbles: true })),
    );
    const english = [...document.querySelectorAll<HTMLElement>(".ant-select-item-option")].find(
      (el) => el.textContent?.includes("English"),
    )!;
    await act(async () => english.click());
    const field = () => host.querySelector<HTMLInputElement>("input.ant-input")!;
    expect(field().value).toBe("Only English");
    expect(field().required).toBe(false);
    await act(async () => form.requestSubmit());
    expect(submit).not.toHaveBeenCalled();
    expect(field().value).toBe("");
    expect(field().required).toBe(true);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
