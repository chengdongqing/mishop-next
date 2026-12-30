// @vitest-environment jsdom
import { expect, it } from "vite-plus/test";
import { readCodePreferences, saveCodePreferences } from "./dynamic-code-preferences";
it("stores local theme and size per verified account without touching global theme", () => {
  localStorage.clear();
  localStorage.setItem("theme", "light");
  expect(readCodePreferences(localStorage, 10)).toEqual({ fontSize: 14, autoBuild: true });
  saveCodePreferences(localStorage, 10, { appearance: "dark", fontSize: 19, autoBuild: true });
  expect(readCodePreferences(localStorage, 10)).toEqual({
    appearance: "dark",
    fontSize: 19,
    autoBuild: true,
  });
  expect(readCodePreferences(localStorage, 11)).toEqual({ fontSize: 14, autoBuild: true });
  saveCodePreferences(localStorage, undefined, { appearance: "dark", fontSize: 22 });
  expect(readCodePreferences(localStorage, undefined)).toEqual({ fontSize: 14, autoBuild: true });
  expect(localStorage.getItem("theme")).toBe("light");
  saveCodePreferences(localStorage, 11, { fontSize: 14, autoBuild: false });
  expect(readCodePreferences(localStorage, 11).autoBuild).toBe(false);
  saveCodePreferences(localStorage, 12, { appearance: "dark", fontSize: 40 });
  expect(readCodePreferences(localStorage, 12).fontSize).toBe(40);
  saveCodePreferences(localStorage, 12, { fontSize: 41 });
  expect(readCodePreferences(localStorage, 12).fontSize).toBe(14);
  localStorage.setItem(
    "mishop:admin:dynamic-code-editor:v1:11",
    '{"fontSize":99,"appearance":"bad"}',
  );
  expect(readCodePreferences(localStorage, 11)).toMatchObject({ fontSize: 14 });
});
