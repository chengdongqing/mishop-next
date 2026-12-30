// @vitest-environment jsdom
import { act, type ComponentProps, useContext } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vite-plus/test";
import Editor from "./editor";

const metrics = vi.hoisted(() => ({
  decimal: 0,
  localized: 0,
  localizedLabels: [] as string[],
  numeric: 0,
  sharedRender: 0,
  groupThumbs: [] as string[],
}));
vi.mock("@/components/ui/form-fields", () => ({
  FormInput: (props: ComponentProps<"input">) => {
    if (props.inputMode === "decimal") metrics.decimal++;
    if (props.inputMode === "decimal" || props.type === "number") metrics.numeric++;
    return <input {...props} />;
  },
}));
vi.mock("@/components/admin/localized-text-input", async (original) => {
  const actual = await original<typeof import("@/components/admin/localized-text-input")>();
  const Stub = (props: ComponentProps<typeof actual.default>) => {
    const scope = useContext(actual.LocalizedEditingLanguageContext);
    metrics.localized++;
    metrics.localizedLabels.push(props.label);
    return (
      <>
        {props.pageLanguage && (
          <button type="button" data-switch-test-language="" onClick={() => scope?.setLocale("en")}>
            English
          </button>
        )}
        <input
          aria-label={props.label}
          data-variant-history-field={props.historyField ? "" : undefined}
          value={scope?.locale === "en" ? (props.translations?.en ?? "") : props.value}
          onChange={(event) =>
            scope?.locale === "en"
              ? props.onChange(props.value, { ...props.translations, en: event.target.value })
              : props.onChange(event.target.value, props.translations ?? {})
          }
        />
      </>
    );
  };
  return { ...actual, default: Stub };
});
vi.mock("./variant-media-editor", async (original) => {
  const actual = await original<typeof import("./variant-media-editor")>();
  return {
    ...actual,
    default: (props: ComponentProps<typeof actual.default>) => {
      metrics.sharedRender++;
      return <actual.default {...props} />;
    },
  };
});
vi.mock("../thumbnail", () => ({
  default: ({ src }: { src?: string | null }) => {
    if (src?.startsWith("/group-")) metrics.groupThumbs.push(src);
    return <span />;
  },
}));
vi.mock("./presentation-editor", () => ({ default: () => null }));
vi.mock("./item-report", () => ({ default: () => null }));
vi.mock("../../actions", () => ({ updateCatalog: vi.fn(), importCatalogDraft: vi.fn() }));
vi.mock("@/components/admin/media-upload", () => ({ default: () => null }));
vi.mock("@/components/admin/image-list-editor", () => ({ default: () => null }));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));
vi.mock("next-intl", async (original) => ({
  ...(await original<typeof import("next-intl")>()),
  useLocale: () => "zh-CN",
}));

function model(count: number): ComponentProps<typeof Editor>["model"] {
  return {
    version: "test",
    canEdit: true,
    canPublish: true,
    categories: [{ id: 1, name: "手机", parentId: 0 }],
    labels: [],
    snapshot: {
      id: 104,
      name: "手机",
      slug: null,
      pictureUrl: "/main.png",
      categoryId: 1,
      enabled: false,
      description: null,
      staticDetails: null,
      detailMode: "static",
      detailTemplate: null,
      labelIds: [],
      variantMedia: {
        axis: "颜色",
        groups: ["黑色", "白色"].map((value, i) => ({
          value,
          pictureUrl: "/group-" + i + ".png",
          gallery: [],
        })),
      },
      variants: Array.from({ length: count }, (_, i) => ({
        id: i + 1,
        name: "版本" + i,
        attributes: [
          { name: "容量", value: String(i) },
          { name: "颜色", value: i % 2 ? "白色" : "黑色" },
        ],
        attributeRevision: 1,
        price: "10",
        originalPrice: null,
        costPrice: null,
        stocks: 1,
        limits: null,
        pictureUrl: "/old.png",
        gallery: [],
        mediaOverride: false,
      })),
    },
  };
}

async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
for (const count of [17, 500]) {
  it(`keeps unrelated SKU inputs from rendering for ${count} rows`, async () => {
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
    try {
      await act(async () => root.render(<Editor model={model(count)} />));
      await act(async () =>
        host
          .querySelectorAll<HTMLInputElement>('[data-editor-switch] input[type="radio"]')[1]
          .click(),
      );
      const rows = host.querySelectorAll<HTMLElement>("[data-variant-card]");
      expect(rows).toHaveLength(count);
      const price = rows[0].querySelector<HTMLInputElement>('input[inputmode="decimal"]')!;
      const label = rows[0].querySelector<HTMLInputElement>('input[aria-label="规格简称"]')!;
      const color = rows[0].querySelector<HTMLInputElement>('input[aria-label="颜色"]')!;
      const capacity = rows[0].querySelector<HTMLInputElement>('input[aria-label="容量"]')!;
      const measured = [];
      for (const [kind, input, value] of [
        ["price", price, "11"],
        ["shortName", label, "名称"],
        ["unrelatedAttribute", capacity, "999"],
        ["color", color, "蓝色"],
      ] as const) {
        metrics.decimal = 0;
        metrics.localized = 0;
        metrics.localizedLabels = [];
        metrics.numeric = 0;
        metrics.sharedRender = 0;
        metrics.groupThumbs = [];
        const start = performance.now();
        await type(input, value);
        measured.push({
          kind,
          decimal: metrics.decimal,
          localized: metrics.localized,
          localizedLabels: [...metrics.localizedLabels],
          numeric: metrics.numeric,
          sharedRender: metrics.sharedRender,
          groupThumbs: [...metrics.groupThumbs],
          durationMs: Math.round(performance.now() - start),
        });
        expect(input.value).toBe(value);
      }
      console.log("SKU render counts", count, JSON.stringify(measured));
      for (const result of measured) {
        expect(result.numeric).toBe(result.kind === "price" ? 1 : 0);
        expect(result.decimal).toBe(result.kind === "price" ? 1 : 0);
        const expectedLabels =
          result.kind === "price"
            ? []
            : result.kind === "shortName"
              ? ["规格简称"]
              : result.kind === "unrelatedAttribute"
                ? ["容量", "规格简称"]
                : ["颜色", "规格简称"];
        expect(result.localizedLabels).toEqual(expectedLabels);
        expect(result.sharedRender).toBe(result.kind === "color" ? 1 : 0);
        expect(result.groupThumbs).toEqual(result.kind === "color" ? ["/group-0.png"] : []);
      }
      // Two panels have been opened; editing the active white group must
      // re-render only its summary and retained editor, not the hidden black panel.
      const blackChoice = host.querySelector<HTMLButtonElement>(
        '[data-variant-media-choice="黑色"]',
      )!;
      const whiteChoice = host.querySelector<HTMLButtonElement>(
        '[data-variant-media-choice="白色"]',
      )!;
      await act(async () => blackChoice.click());
      await act(async () => whiteChoice.click());
      const whiteMain = host.querySelector<HTMLInputElement>(
        '[data-variant-media-group="白色"] input:not([type="file"])',
      )!;
      metrics.sharedRender = 0;
      metrics.groupThumbs = [];
      metrics.decimal = 0;
      await type(whiteMain, "/group-white-new.png");
      expect(metrics.sharedRender).toBe(1);
      expect(metrics.groupThumbs).toEqual(["/group-white-new.png", "/group-white-new.png"]);
      expect(metrics.decimal).toBe(0);
      console.log("SKU media-group edit counts", count, {
        sharedRender: metrics.sharedRender,
        groupThumbs: metrics.groupThumbs,
      });
      await act(async () =>
        host.querySelector<HTMLButtonElement>("[data-switch-test-language]")!.click(),
      );
      metrics.decimal = 0;
      metrics.localized = 0;
      metrics.sharedRender = 0;
      metrics.groupThumbs = [];
      await type(capacity, "Capacity 999");
      expect(metrics.decimal).toBe(0);
      expect(metrics.sharedRender).toBe(0);
      expect(metrics.groupThumbs).toEqual([]);
      metrics.decimal = 0;
      metrics.localized = 0;
      metrics.sharedRender = 0;
      metrics.groupThumbs = [];
      // Black is shared by every even-index row except row zero, which was
      // just changed to blue. Only those actual matching rows should render.
      const shared = rows[2].querySelector<HTMLInputElement>('input[aria-label="颜色"]')!;
      await type(shared, "Black");
      const affected = Math.ceil(count / 2) - 1;
      expect(metrics.decimal).toBe(0);
      expect(metrics.localized).toBe(affected * 2);
      expect(metrics.sharedRender).toBe(1);
      expect(metrics.groupThumbs).toEqual(["/group-0.png", "/group-0.png"]);
      expect(rows[4].querySelector<HTMLInputElement>('input[aria-label="颜色"]')!.value).toBe(
        "Black",
      );
      expect(rows[1].querySelector<HTMLInputElement>('input[aria-label="颜色"]')!.value).toBe("");
      console.log("SKU shared translation counts", count, {
        affected,
        decimal: metrics.decimal,
        localized: metrics.localized,
      });
    } finally {
      await act(async () => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
    }
  }, 30000);
}
