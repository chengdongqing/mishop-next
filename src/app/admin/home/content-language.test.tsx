// @vitest-environment jsdom
import { act, useContext, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import LocalizedTextInput, {
  LocalizedEditingLanguageContext,
} from "@/components/admin/localized-text-input";
import { HomeContentLanguageScope, HomeContentLanguagePicker } from "./content-language";
import InlineName from "./inline-name";

vi.mock("next-intl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl")>()),
  useLocale: () => "zh-CN",
}));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));

function Fixture({ alternate = false }: { alternate?: boolean }) {
  const scope = useContext(LocalizedEditingLanguageContext)!;
  const [base, setBase] = useState("名称");
  const [values, setValues] = useState({ en: "Name", ar: "اسم" });
  const [row, setRow] = useState({ name: "分类", translations: { en: { name: "Category" } } });
  return (
    <>
      <HomeContentLanguagePicker />
      <button onClick={() => scope.setLocale("en")}>English</button>
      <button onClick={() => scope.setLocale("zh-CN")}>Default</button>
      {!alternate ? (
        <>
          <LocalizedTextInput
            label="名称"
            value={base}
            translations={values}
            required
            onChange={(name, translations) => {
              setBase(name);
              setValues(translations as typeof values);
            }}
          />
          <InlineName
            value={row.name}
            translations={row.translations}
            label="修改分类"
            onRename={(name) => setRow({ ...row, name })}
            onTranslations={(name, translations) =>
              setRow({ name, translations: translations as typeof row.translations })
            }
          />
        </>
      ) : (
        <LocalizedTextInput
          label="其他页面"
          value="其他"
          translations={{ en: "Other" }}
          onChange={() => {}}
        />
      )}
    </>
  );
}

it("shares one language selector across homepage fields and route views, preserving canonical names and translations", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const render = (alternate = false) =>
    root.render(
      <HomeContentLanguageScope>
        <Fixture alternate={alternate} />
      </HomeContentLanguageScope>,
    );
  const clickText = (text: string) =>
    Array.from(host.querySelectorAll("button"))
      .find((b) => b.textContent === text)!
      .click();
  const input = () => host.querySelector<HTMLInputElement>("[data-localized-text-input] input")!;
  try {
    await act(async () => render());
    expect(host.querySelectorAll('[role="combobox"]')).toHaveLength(1);
    expect(input().value).toBe("名称");
    await act(async () => clickText("English"));
    expect(input().value).toBe("Name");
    expect(host.textContent).toContain("Category");
    await act(async () => {
      const row = Array.from(host.querySelectorAll("button")).find(
        (b) => b.textContent === "Category",
      )!;
      row.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    });
    const inline = host.querySelector<HTMLInputElement>('input[aria-label="修改分类"]')!;
    expect(inline.value).toBe("Category");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        inline,
        "Edited category",
      );
      inline.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () =>
      inline.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })),
    );
    expect(host.textContent).toContain("Edited category");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        input(),
        "Edited",
      );
      input().dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => clickText("Default"));
    expect(input().value).toBe("名称");
    expect(host.textContent).toContain("分类");
    await act(async () => clickText("English"));
    expect(input().value).toBe("Edited");
    expect(host.textContent).toContain("Edited category");
    await act(async () => render(true));
    expect(host.querySelectorAll('[role="combobox"]')).toHaveLength(1);
    expect(input().value).toBe("Other");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
