import { expect, it, vi } from "vite-plus/test";
import { textSourceMetadata } from "../server/imports/teeinblue-text";

it("copies genuine source canvas text without ever prefilling a buyer answer", () => {
  const source = {
    type: "text",
    name: "dog name",
    form_label: "Pet Name",
    form_placeholder: "Type a name",
    form_input_type: "text",
    editable: true,
    required: true,
    text: "Hachi",
    max_length: 6,
  };
  for (const form_default_value of ["Max", "", null, undefined]) {
    const result = textSourceMetadata({ ...source, form_default_value }, vi.fn());
    expect(result.text).toBe("Hachi");
    expect(result.setting).not.toHaveProperty("defaultValue");
  }
  expect(textSourceMetadata({ ...source, text: undefined }, vi.fn()).text).toBe("");
  expect(
    textSourceMetadata({ ...source, text: undefined, default_value: "Lulu" }, vi.fn()).text,
  ).toBe("Lulu");
});
it("preserves original paragraph whitespace and explicit canvas empty text", () => {
  const quote = "I love my dog \nforever and ever";
  const result = textSourceMetadata({ type: "paragraph", editable: true, text: quote }, vi.fn());
  expect(result.text).toBe(quote);
  expect(result.setting).not.toHaveProperty("defaultValue");
  expect(textSourceMetadata({ text: "", default_value: "not authoritative" }, vi.fn()).text).toBe(
    "",
  );
});
