// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { ConfigProvider, Form, type FormInstance } from "antd";
import { useEventEmitter } from "ahooks";
import { expect, it, vi } from "vite-plus/test";
import type { IFormGroup, IFormItemType } from "@pod/types/preview";
import type { PreviewSession } from "@pod/stores/preview/preview-session";
import type { LayerEmitValues } from "@pod/contexts/front/FormContext";
import FormGroup from "./index";
const mock = vi.hoisted(() => ({ locale: "en" }));
vi.mock("next-intl", () => ({ useLocale: () => mock.locale }));
vi.mock("@pod/contexts/front/FormContext", () => ({
  useFormContext: () => ({
    direction: mock.locale === "ar" ? "rtl" : "ltr",
    langData: { translate: { this_field_is_required: "stale legacy pack" } },
  }),
}));
vi.mock("@pod/hooks/artwork", async () => ({
  useFormValidation: (await import("@pod/hooks/artwork/useFormValidation")).useFormValidation,
}));
vi.mock("@pod/hooks/artwork/usePreviewSession", () => ({
  usePreviewSnapshot: (_session: PreviewSession, select: () => unknown) => select(),
}));
vi.mock("@pod/features/(admin)/artwork-editor/preview-panel/customization-form", () => ({
  ParagraphLinesDisplay: () => null,
}));
vi.mock("@pod/utils/artwork/PreviewFormItem", () => ({ default: () => null }));
const types: IFormItemType[] = [
  "input",
  "textarea",
  "date",
  "numberInput",
  "imageSelect",
  "imageUpload",
  "select",
  "radio",
  "colorSelect",
  "songSelect",
  "locationPicker",
];
const groups = types.map((type, index): IFormGroup => ({
  key: `field-${index}`,
  layer: {} as IFormGroup["layer"],
  layerId: index + 1,
  layer_id: index + 1,
  label: type,
  required: true,
  children: [{ key: `item-${index}`, type, updateLayer() {} }],
}));
const optional = { ...groups[0], key: "optional", required: false };
const session = { getFieldView: () => undefined, publish: () => {} } as unknown as PreviewSession;
let instance: FormInstance;
function Fixture() {
  const [form] = Form.useForm();
  instance = form;
  const emitter = useEventEmitter<LayerEmitValues>();
  return (
    <ConfigProvider theme={{ token: { motion: false } }}>
      <Form form={form}>
        {[...groups, optional].map((g) => (
          <FormGroup
            key={g.key}
            form={form}
            formGroup={g}
            emitter={emitter}
            onChange={() => {}}
            session={session}
          />
        ))}
      </Form>
    </ConfigProvider>
  );
}
it("real AntD required validation across all shared field kinds follows selected language without changing values or optional fields", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  try {
    await act(async () => root.render(<Fixture />));
    expect(instance.getFieldError(groups[0].key)).toEqual([]);
    await act(async () => {
      await expect(instance.validateFields()).rejects.toBeDefined();
    });
    expect(instance.getFieldError(groups[0].key)).toEqual(["This field is required"]);
    for (const [locale, message] of [
      ["zh-CN", "此项为必填项"],
      ["zh-TW", "此項為必填項"],
      ["ar", "هذا الحقل مطلوب"],
    ]) {
      mock.locale = locale;
      await act(async () => root.render(<Fixture />));
      for (const group of groups) expect(instance.getFieldError(group.key)).toEqual([message]);
      expect(instance.getFieldError(optional.key)).toEqual([]);
      // AntD's ErrorList debounces the animation text after validation.
      for (let elapsed = 0; elapsed < 500 && !host.textContent?.includes(message); elapsed += 25) {
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 25));
        });
      }
      expect(host.textContent).toContain(message);
      expect(host.textContent).not.toContain("stale legacy pack");
    }
    await act(async () => {
      instance.setFieldValue(groups[0].key, "filled");
      await instance.validateFields([groups[0].key]);
    });
    expect(instance.getFieldError(groups[0].key)).toEqual([]);
    expect(instance.getFieldValue(groups[0].key)).toBe("filled");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
