import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";
import { emptyPresentation } from "@/modules/customization/product-presentation-model";
import PresentationEditor from "./presentation-editor";
vi.mock("next-intl", () => ({ useLocale: () => "en" }));

const value = {
  ...emptyPresentation(),
  regions: [{ artworkId: 1, widthMm: 30, heightMm: 40, dpi: 300 }],
  skuRules: [
    { skuId: 11, designs: [{ artworkId: 1, templateId: 3 }] },
    { skuId: 12, designs: [{ artworkId: 1 }] },
  ],
};
const props = {
  value,
  onChange: vi.fn(),
  artworks: [
    { id: 1, name: "Artwork", width: 300, height: 400, templates: [{ id: 3, name: "A template" }] },
  ],
  skus: [
    { id: 11, name: "Red SKU" },
    { id: 12, name: "Blue SKU" },
    { id: 13, name: "Green SKU" },
  ],
  disabled: false,
};
describe("customization workspace sections", () => {
  it("shows only the active variant mapping, without removing other saved rules", () => {
    const html = renderToStaticMarkup(
      <PresentationEditor {...props} section="mapping" skuId={11} />,
    );
    expect(html).toContain("Red SKU");
    expect(html).not.toContain("Blue SKU");
    expect(html).not.toContain("Width (mm)");
    expect(html).not.toContain("Form layout");
    expect(value.skuRules).toHaveLength(2);
  });
  it("offers a mapping for an unmapped active variant", () => {
    const html = renderToStaticMarkup(
      <PresentationEditor {...props} section="mapping" skuId={13} />,
    );
    expect(html).toContain("Select store variant");
    expect(html).not.toContain("Red SKU");
    expect(html).not.toContain("Blue SKU");
  });
  it("new print-size configuration suggests pixel-derived dimensions without saving until confirmed", () => {
    const newRegion = renderToStaticMarkup(
      <PresentationEditor {...props} value={emptyPresentation()} section="regions" />,
    );
    expect(newRegion).toContain("Print size scope");
    expect(newRegion).toContain("Red SKU");
    expect(newRegion).toContain("Choose print design");
    expect(newRegion).toContain("Width (mm)");
    expect(newRegion).toContain("Height (mm)");
    expect(newRegion).toContain('value="25.4"');
    expect(newRegion).toContain("Confirm against the actual product.");
    expect(props.onChange).not.toHaveBeenCalled();
    const savedShared = renderToStaticMarkup(<PresentationEditor {...props} section="regions" />);
    expect(savedShared).toContain("Shared print size");
  });
  it("keeps production dimensions and display settings separate", () => {
    const region = renderToStaticMarkup(<PresentationEditor {...props} section="regions" />);
    expect(region).toContain("Width (mm)");
    expect(region).toContain("DPI");
    expect(region).not.toContain("Form layout");
    const display = renderToStaticMarkup(<PresentationEditor {...props} section="display" />);
    expect(display).toContain("Form layout");
    expect(display).toContain("Inline");
    expect(display).toContain("Drawer");
    expect(display).not.toContain("Width (mm)");
  });
});
