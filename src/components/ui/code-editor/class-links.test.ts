import { expect, it } from "vite-plus/test";
import {
  classLiteralAt,
  findMarkupReferences,
  findCssSelectorTargets,
  codeSelectorRangeAt,
  findCssClass,
  cssClassRangeAt,
  findClassReferences,
  referenceLocation,
  findCssClassTargets,
} from "./class-links";
it("finds exact class token only inside literal markup attrs", () => {
  const jsx = 'const Story=()=> <div className="foo fooBar hover:foo" />';
  expect(classLiteralAt(jsx, jsx.indexOf("foo") + 1, "tsx")).toBe("foo");
  expect(classLiteralAt(jsx, jsx.indexOf("fooBar") + 1, "tsx")).toBe("fooBar");
  const html = '<div class="foo bar"></div>';
  expect(classLiteralAt(html, html.indexOf("bar") + 1, "html")).toBe("bar");
  const dynamic = '<div className={getClass("foo")}/>';
  expect(classLiteralAt(dynamic, dynamic.indexOf("foo") + 1, "jsx")).toBeUndefined();
});
it("ignores false substrings/comments and resolves escaped exact selectors", () => {
  const css = "/* .foo */ .fooBar{color:red} .foo:hover{color:blue} .hover\\:foo{color:green}";
  expect(findCssClass(css, "foo")).toEqual({
    from: css.indexOf(".foo:hover"),
    to: css.indexOf(".foo:hover") + 4,
  });
  expect(findCssClass(css, "hover:foo")).toEqual({
    from: css.indexOf(".hover\\:foo"),
    to: css.indexOf(".hover\\:foo") + 11,
  });
  expect(findCssClass(".fooBar{color:red}", "foo")).toBeUndefined();
  expect(findCssClass("/* .foo */", "foo")).toBeUndefined();
});

it("reverse CSS selector hit is exact, escaped and never comments, strings or pseudos", () => {
  const css =
    '/* .foo */ .fooBar,.foo:hover,.hover\\:active:is(.bar){color:red;content:".foo"} [data-value=".foo"]{color:blue}';
  const foo = css.indexOf(".foo:hover");
  expect(cssClassRangeAt(css, foo + 2)).toEqual({ name: "foo", from: foo, to: foo + 4 });
  expect(cssClassRangeAt(css, css.indexOf(":hover") + 2)).toBeUndefined();
  expect(cssClassRangeAt(css, css.indexOf(".foo") + 1)).toBeUndefined();
  const escaped = css.indexOf(".hover\\:active");
  expect(cssClassRangeAt(css, escaped + 3)?.name).toBe("hover:active");
  expect(cssClassRangeAt(css, css.lastIndexOf(".foo") + 1)).toBeUndefined();
});
it("returns one or many exact HTML and JSX literal class references, no dynamic or prefix matches", () => {
  const html =
    '<!-- <div class="foo"></div> -->\n<div class="foo fooBar">\n  <p class="foo">Hi</p>\n</div>';
  const refs = findClassReferences(html, "foo", "html");
  expect(refs).toHaveLength(2);
  expect(refs.map((r) => html.slice(r.from, r.to))).toEqual(["foo", "foo"]);
  expect(referenceLocation(html, refs[1])).toMatchObject({
    line: 3,
    column: 13,
    snippet: '<p class="foo">Hi</p>',
  });
  expect(findClassReferences(html, "missing", "html")).toEqual([]);
  const jsx =
    'const x="class=\"foo\""; return <div className="hover:active fooBar"><p className={get("foo")}/><p className="foo"/></div>';
  expect(findClassReferences(jsx, "foo", "tsx")).toHaveLength(1);
  expect(findClassReferences(jsx, "hover:active", "jsx")).toHaveLength(1);
});

it("forward CSS collects exact selector rules, pseudo/descendants/nesting, dedupes repeated class within one rule", () => {
  const css =
    '.hero{color:red}.hero:hover{color:blue}.hero::before{content:".hero"} .hero > h1{color:green}.hero .hero{color:red} @media screen{.outer{.hero .child{color:red}}} .heroBar{color:red} /* .hero{} */';
  const found = findCssClassTargets(css, "hero");
  expect(found.map((item) => item.selector)).toEqual([
    ".hero",
    ".hero:hover",
    ".hero::before",
    ".hero > h1",
    ".hero .hero",
    "@media screen › .outer › .hero .child",
  ]);
  expect(found.every((item) => css.slice(item.from, item.to) === ".hero")).toBe(true);
  expect(findCssClassTargets(css, "missing")).toEqual([]);
});

it("resolves ID selectors and exact static markup references without matching colors or JavaScript", () => {
  const source =
    '<section id="hero"><p id={"hero"}/><p id={name}/><div id="heroExtra"/><div className="hero"/></section>';
  expect(
    findMarkupReferences(source, "hero", "tsx", "id").map((range) =>
      source.slice(range.from, range.to),
    ),
  ).toEqual(["hero", "hero"]);
  expect(
    findMarkupReferences('<!-- <p id="hero"/> --><p id="hero"/>', "hero", "html", "id"),
  ).toHaveLength(1);
  expect(
    findMarkupReferences("const text = '<p id=\"hero\"/>';", "hero", "tsx", "id"),
  ).toHaveLength(0);
  const css =
    '#hero { color:#fff; content:"#hero" } #hero:hover {color:red} #hero .child {color:red} .hero {} #heroExtra {} /* #hero {} */';
  expect(findCssSelectorTargets(css, "hero", "id").map((x) => x.selector)).toEqual([
    "#hero",
    "#hero:hover",
    "#hero .child",
  ]);
  expect(codeSelectorRangeAt(css, css.indexOf("#fff") + 1, "css")).toBeUndefined();
  expect(codeSelectorRangeAt(css, css.indexOf("#hero") + 1, "css")?.kind).toBe("id");
});
