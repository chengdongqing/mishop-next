// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vite-plus/test";
import DynamicCodeInput from "./editor";
it("Tab indent, multiline Shift+Tab outdent, preserved caret, Escape releases focus", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  function Example() {
    const [value, setValue] = useState("a\nb");
    return <DynamicCodeInput label="code" language="css" value={value} onChange={setValue} />;
  }
  try {
    await act(async () => root.render(<Example />));
    const field = host.querySelector("textarea")!;
    const before = [field.style.outline, field.style.border, field.style.boxShadow];
    field.focus();
    expect([field.style.outline, field.style.border, field.style.boxShadow]).toEqual(before);
    expect(field.style.outlineStyle).toBe("none");
    expect(field.style.outlineWidth).toBe("0px");
    expect(field.style.boxShadow).toBe("none");
    const key = async (key: string, shiftKey = false) => {
      const event = new KeyboardEvent("keydown", {
        key,
        shiftKey,
        bubbles: true,
        cancelable: true,
      });
      await act(async () => field.dispatchEvent(event));
      return event.defaultPrevented;
    };
    field.setSelectionRange(1, 1);
    expect(await key("Tab")).toBe(true);
    expect(field.value).toBe("a  \nb");
    expect(field.selectionStart).toBe(3);
    field.setSelectionRange(0, field.value.length);
    expect(await key("Tab")).toBe(true);
    expect(field.value).toBe("  a  \n  b");
    expect(await key("Tab", true)).toBe(true);
    expect(field.value).toBe("a  \nb");
    expect(field.selectionEnd).toBe(field.value.length);
    await key("Escape");
    expect(await key("Tab")).toBe(false);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("closes HTML tags and Enter inserts an indented blank line with caret", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  function Example() {
    const [value, setValue] = useState("<section");
    return <DynamicCodeInput label="code" language="html" value={value} onChange={setValue} />;
  }
  try {
    await act(async () => root.render(<Example />));
    const field = host.querySelector("textarea")!;
    field.setSelectionRange(8, 8);
    await act(async () =>
      field.dispatchEvent(
        new KeyboardEvent("keydown", { key: ">", bubbles: true, cancelable: true }),
      ),
    );
    expect(field.value).toBe("<section></section>");
    expect(field.selectionStart).toBe(9);
    await act(async () =>
      field.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
      ),
    );
    expect(field.value).toBe("<section>\n  \n</section>");
    expect(field.selectionStart).toBe(12);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
it("only modifier-click on literal class jumps, and revealing a CSS range keeps source intact", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host),
    jump = vi.fn(() => true);
  const source = '<div class="foo fooBar"></div>';
  try {
    await act(async () =>
      root.render(
        <DynamicCodeInput
          label="source"
          language="html"
          value={source}
          onChange={() => {}}
          onClassClick={jump}
        />,
      ),
    );
    const field = host.querySelector("textarea")!;
    field.setSelectionRange(source.indexOf("foo") + 1, source.indexOf("foo") + 1);
    await act(async () =>
      field.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })),
    );
    expect(jump).not.toHaveBeenCalled();
    await act(async () =>
      field.dispatchEvent(
        new MouseEvent("click", { ctrlKey: true, bubbles: true, cancelable: true }),
      ),
    );
    expect(jump).toHaveBeenCalledWith("foo", { x: 0, y: 0 });
    const css = ".fooBar{}\n.foo{color:red}";
    await act(async () =>
      root.render(
        <DynamicCodeInput
          key="css"
          label="css"
          language="css"
          value={css}
          onChange={() => {}}
          reveal={{ from: 10, to: 14 }}
        />,
      ),
    );
    const target = host.querySelector("textarea")!;
    expect(target.value).toBe(css);
    expect(target.value.slice(target.selectionStart, target.selectionEnd)).toBe(".foo");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
it("local palette changes background/syntax/caret in place without changing source or selection", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const code = "<h1>Example</h1>";
  const render = (appearance: "light" | "dark") => (
    <DynamicCodeInput
      label="code"
      language="html"
      value={code}
      onChange={() => {}}
      appearance={appearance}
    />
  );
  try {
    await act(async () => root.render(render("light")));
    const field = host.querySelector("textarea")!,
      panel = host.querySelector<HTMLElement>("[data-dynamic-code-theme]")!;
    const background = panel.style.backgroundColor,
      caret = field.style.caretColor;
    field.setSelectionRange(2, 5);
    await act(async () => root.render(render("dark")));
    expect(panel.dataset.dynamicCodeTheme).toBe("dark");
    expect(panel.style.backgroundColor).not.toBe(background);
    expect(field.style.caretColor).not.toBe(caret);
    expect(host.querySelector("textarea")).toBe(field);
    expect(field.value).toBe(code);
    expect(field.selectionStart).toBe(2);
    expect(field.selectionEnd).toBe(5);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("font size changes to 40 px without replacing source or misaligning its overlay", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const render = (fontSize: number) => (
    <DynamicCodeInput
      label="code"
      language="html"
      value="<h1>Example</h1>"
      fontSize={fontSize}
      onChange={() => {}}
    />
  );
  try {
    await act(async () => root.render(render(14)));
    const field = host.querySelector("textarea")!,
      overlay = host.querySelector("pre")!;
    field.setSelectionRange(2, 4);
    await act(async () => root.render(render(40)));
    expect(field.style.fontSize).toBe("40px");
    expect(overlay.style.fontSize).toBe(field.style.fontSize);
    expect(overlay.style.lineHeight).toBe(field.style.lineHeight);
    expect(field.selectionStart).toBe(2);
    expect(field.selectionEnd).toBe(4);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
it("Cmd+Shift+ArrowLeft excludes leading indentation and preserves code/source", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host),
    source = "<section>\n  <h1>Title</h1>\n</section>",
    change = vi.fn();
  try {
    await act(async () =>
      root.render(
        <DynamicCodeInput label="code" language="html" value={source} onChange={change} />,
      ),
    );
    const field = host.querySelector("textarea")!;
    const caret = source.indexOf("\n</section>");
    field.setSelectionRange(caret, caret);
    const event = new KeyboardEvent("keydown", {
      key: "ArrowLeft",
      metaKey: true,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    await act(async () => field.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(true);
    expect(field.value.slice(field.selectionStart, field.selectionEnd)).toBe("<h1>Title</h1>");
    expect(field.selectionDirection).toBe("backward");
    expect(field.value).toBe(source);
    expect(change).not.toHaveBeenCalled();
    field.setSelectionRange(caret, caret);
    await act(async () =>
      field.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Home",
          shiftKey: true,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
    expect(field.value.slice(field.selectionStart, field.selectionEnd)).toBe("<h1>Title</h1>");
    field.setSelectionRange(caret, caret);
    await act(async () =>
      field.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "ArrowLeft",
          metaKey: true,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
    expect(field.selectionStart).toBe(source.indexOf("<h1>"));
    await act(async () =>
      field.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "ArrowRight",
          metaKey: true,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
    expect(field.selectionStart).toBe(caret);
    await act(async () =>
      field.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "ArrowRight",
          metaKey: true,
          shiftKey: true,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
    expect(field.selectionEnd).toBe(caret);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
it("reverse literal selector jump only runs for a referenced class with Cmd/Ctrl, not normal click", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host),
    jump = vi.fn(() => true);
  const css = ".foo:hover{color:red} .fooBar{color:blue}";
  try {
    await act(async () =>
      root.render(
        <DynamicCodeInput
          label="css"
          language="css"
          value={css}
          onChange={() => {}}
          canClassJump={(name) => name === "foo"}
          onClassClick={jump}
        />,
      ),
    );
    const field = host.querySelector("textarea")!;
    field.setSelectionRange(2, 2);
    await act(async () =>
      field.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })),
    );
    expect(jump).not.toHaveBeenCalled();
    await act(async () =>
      field.dispatchEvent(
        new MouseEvent("click", { metaKey: true, bubbles: true, cancelable: true }),
      ),
    );
    expect(jump).toHaveBeenCalledWith("foo", { x: 0, y: 0 });
    jump.mockClear();
    const other = css.indexOf(".fooBar") + 2;
    field.setSelectionRange(other, other);
    await act(async () =>
      field.dispatchEvent(
        new MouseEvent("click", { ctrlKey: true, bubbles: true, cancelable: true }),
      ),
    );
    expect(jump).not.toHaveBeenCalled();
    expect(field.value).toBe(css);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
it("opening tag and attribute popups accept via arrows, Enter/Tab, and equals inserts paired quotes", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const oldRect = Range.prototype.getBoundingClientRect;
  Range.prototype.getBoundingClientRect = () => new DOMRect(20, 20, 8, 18);
  function Example() {
    const [value, setValue] = useState("");
    return <DynamicCodeInput label="code" language="html" value={value} onChange={setValue} />;
  }
  try {
    await act(async () => root.render(<Example />));
    const field = host.querySelector("textarea")!;
    const type = async (value: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
          field,
          value,
        );
        field.setSelectionRange(value.length, value.length);
        field.dispatchEvent(new Event("input", { bubbles: true }));
      });
    };
    const key = async (key: string) => {
      await act(async () =>
        field.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })),
      );
    };
    await type("<");
    expect(host.querySelector('[role="listbox"]')?.textContent).toContain("div");
    await key("ArrowDown");
    await key("Enter");
    expect(field.value).toBe("<section></section>");
    expect(field.selectionStart).toBe(9);
    await type("<h");
    await key("Tab");
    expect(field.value).toBe("<h1></h1>");
    await type("<div cl");
    expect(host.querySelector('[role="listbox"]')?.textContent).toBe("class");
    await key("Tab");
    expect(field.value).toBe('<div class=""');
    expect(field.selectionStart).toBe(12);
    await type("<div class");
    await key("=");
    expect(field.value).toBe('<div class=""');
    expect(field.selectionStart).toBe(12);
    await type("<div id");
    await key("Escape");
    expect(host.querySelector('[role="listbox"]')).toBeNull();
  } finally {
    Range.prototype.getBoundingClientRect = oldRect;
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
it("format and zoom shortcuts work only inside the editor and leave source alone", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host),
    format = vi.fn(),
    size = vi.fn(),
    change = vi.fn();
  try {
    await act(async () =>
      root.render(
        <DynamicCodeInput
          label="code"
          language="css"
          value="h1{}"
          onChange={change}
          onFormat={format}
          onFontSizeChange={size}
        />,
      ),
    );
    const field = host.querySelector("textarea")!;
    const press = async (init: KeyboardEventInit) => {
      const event = new KeyboardEvent("keydown", { ...init, bubbles: true, cancelable: true });
      await act(async () => field.dispatchEvent(event));
      return event.defaultPrevented;
    };
    expect(await press({ key: "k", code: "KeyK", metaKey: true })).toBe(true);
    expect(await press({ key: "k", ctrlKey: true })).toBe(true);
    expect(format).toHaveBeenCalledTimes(2);
    expect(await press({ key: "=", metaKey: true })).toBe(true);
    expect(await press({ key: "-", ctrlKey: true })).toBe(true);
    expect(await press({ key: "+", code: "NumpadAdd", ctrlKey: true })).toBe(true);
    expect(size.mock.calls).toEqual([[1], [-1], [1]]);
    expect(change).not.toHaveBeenCalled();
    const elsewhere = new KeyboardEvent("keydown", {
      key: "k",
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    document.body.dispatchEvent(elsewhere);
    expect(elsewhere.defaultPrevented).toBe(false);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("searches only the focused editor, navigates and wraps without changing source; gutter counts logical lines", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const change = vi.fn();
  const source = "hero\nchild\nHero\n";
  try {
    await act(async () =>
      root.render(
        <DynamicCodeInput
          label="code"
          language="html"
          value={source}
          onChange={change}
          fontSize={20}
        />,
      ),
    );
    const field = host.querySelector("textarea")!;
    const gutter = host.querySelector<HTMLPreElement>("[data-code-line-gutter]")!;
    expect(gutter.textContent).toBe("1\n2\n3\n4\n");
    expect(gutter.style.fontSize).toBe(field.style.fontSize);
    expect(gutter.style.lineHeight).toBe(field.style.lineHeight);
    field.scrollTop = 49;
    await act(async () => field.dispatchEvent(new Event("scroll", { bubbles: true })));
    expect(gutter.scrollTop).toBe(49);
    field.setSelectionRange(0, 4);
    await act(async () =>
      field.dispatchEvent(
        new KeyboardEvent("keydown", { key: "f", metaKey: true, bubbles: true, cancelable: true }),
      ),
    );
    const search = host.querySelector<HTMLInputElement>("[data-code-search] input")!;
    expect(search.value).toBe("hero");
    expect(document.activeElement).toBe(search);
    expect(host.querySelector("[aria-live=polite]")?.textContent).toBe("1/2");
    const key = async (key: string, shiftKey = false) =>
      act(async () =>
        search.dispatchEvent(
          new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true }),
        ),
      );
    await key("Enter");
    expect(field.selectionStart).toBe(11);
    expect(field.selectionEnd).toBe(15);
    expect(host.querySelector("[aria-live=polite]")?.textContent).toBe("2/2");
    await key("Enter");
    expect(field.selectionStart).toBe(0);
    await key("Enter", true);
    expect(field.selectionStart).toBe(11);
    await key("Escape");
    expect(host.querySelector("[data-code-search]")).toBeNull();
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe(source);
    expect(change).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("find/replace preloads selected literal, supports replace and replace-all in single source edits", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const changes = vi.fn();
  function Example() {
    const [value, setValue] = useState("a.b a.b axb");
    return (
      <DynamicCodeInput
        label="code"
        language="css"
        value={value}
        onChange={(next) => {
          setValue(next);
          changes(next);
        }}
      />
    );
  }
  try {
    await act(async () => root.render(<Example />));
    const field = host.querySelector("textarea")!;
    field.setSelectionRange(0, 3);
    await act(async () =>
      field.dispatchEvent(
        new KeyboardEvent("keydown", { key: "r", ctrlKey: true, bubbles: true, cancelable: true }),
      ),
    );
    const search = host.querySelector<HTMLInputElement>("input[aria-label=Find]")!;
    expect(search.value).toBe("a.b");
    expect([search.selectionStart, search.selectionEnd]).toEqual([0, 3]);
    const replacement = host.querySelector<HTMLInputElement>('input[aria-label="Replace with"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        replacement,
        "x",
      );
      replacement.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const click = async (label: string) => {
      const button = Array.from(host.querySelectorAll("button")).find(
        (el) => el.textContent === label,
      )!;
      await act(async () => button.click());
    };
    await click("Replace");
    expect(field.value).toBe("x a.b axb");
    await click("Replace all");
    expect(field.value).toBe("x x axb");
    expect(changes.mock.calls).toEqual([["x a.b axb"], ["x x axb"]]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("managed history uses the same keyboard actions, prevents native undo at boundaries, and emits one change for an atomic edit", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  const undo = vi.fn(),
    redo = vi.fn(),
    changed = vi.fn();
  function Example() {
    const [value, setValue] = useState("ab");
    return (
      <DynamicCodeInput
        label="code"
        language="css"
        value={value}
        onChange={(next, meta) => {
          changed(next, meta);
          setValue(next);
        }}
        onUndo={undo}
        onRedo={redo}
      />
    );
  }
  try {
    await act(async () => root.render(<Example />));
    const field = host.querySelector("textarea")!;
    field.setSelectionRange(1, 1);
    const key = async (init: KeyboardEventInit) => {
      const event = new KeyboardEvent("keydown", { ...init, bubbles: true, cancelable: true });
      await act(async () => field.dispatchEvent(event));
      return event.defaultPrevented;
    };
    expect(await key({ key: "Tab" })).toBe(true);
    expect(field.value).toBe("a  b");
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed.mock.calls[0][1]).toMatchObject({
      before: { start: 1, end: 1 },
      after: { start: 3, end: 3 },
    });
    expect(await key({ key: "z", metaKey: true })).toBe(true);
    expect(await key({ key: "z", ctrlKey: true })).toBe(true);
    expect(await key({ key: "Z", metaKey: true, shiftKey: true })).toBe(true);
    expect(await key({ key: "z", ctrlKey: true, shiftKey: true })).toBe(true);
    expect(await key({ key: "y", ctrlKey: true })).toBe(true);
    expect(undo).toHaveBeenCalledTimes(2);
    expect(redo).toHaveBeenCalledTimes(3);
    expect(changed).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("replace all is exactly one controlled code edit and reports the pre/post selection", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  const change = vi.fn();
  function Example() {
    const [value, setValue] = useState("a.b a.b axb");
    return (
      <DynamicCodeInput
        label="code"
        language="css"
        value={value}
        onUndo={() => {}}
        onRedo={() => {}}
        onChange={(next, meta) => {
          change(next, meta);
          setValue(next);
        }}
      />
    );
  }
  try {
    await act(async () => root.render(<Example />));
    const field = host.querySelector("textarea")!;
    field.setSelectionRange(0, 3);
    await act(async () =>
      field.dispatchEvent(
        new KeyboardEvent("keydown", { key: "r", metaKey: true, bubbles: true, cancelable: true }),
      ),
    );
    const replacement = host.querySelector<HTMLInputElement>('input[aria-label="Replace with"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        replacement,
        "x",
      );
      replacement.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () =>
      Array.from(host.querySelectorAll("button"))
        .find((el) => el.textContent === "Replace all")!
        .click(),
    );
    expect(field.value).toBe("x x axb");
    expect(change).toHaveBeenCalledTimes(1);
    expect(change.mock.calls[0]?.[1]).toMatchObject({
      before: { start: 0, end: 3 },
      after: { start: 3, end: 3 },
    });
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
