import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vite-plus/test";
import { PureSelect } from "./PureSelect";

const fixture = vi.hoisted(() => ({ direction: "rtl" }));
vi.mock("@pod/contexts/front/FormContext", () => ({
  useFormContext: () => ({ direction: fixture.direction }),
}));
vi.mock("antd", () => ({
  Select: ({ classNames, value }: { classNames: { popup: { root: string } }; value?: number }) => (
    <div data-popup-class={classNames.popup.root} data-selected={value} />
  ),
}));

it("resource dropdown keeps the selected option and RTL portal style without the removed module", () => {
  const element = <PureSelect options={[{ id: 1, name: "One" }]} value={1} />;
  expect(renderToStaticMarkup(element)).toContain('data-popup-class="[direction:rtl]!"');
  expect(renderToStaticMarkup(element)).toContain('data-selected="1"');
  fixture.direction = "ltr";
  expect(renderToStaticMarkup(element)).toContain('data-popup-class=""');
});
