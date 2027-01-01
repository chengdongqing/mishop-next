import { expect, it } from "vite-plus/test";
import { sanitizePublicSnapshot } from "./public-snapshot";
it("inert snapshot parser removes active elements, encoded URLs and unsafe attributes even after parser normalization", () => {
  const input =
    '</template><section class="hero" data-value="x"><h1>Shown</h1><img src="javascript&#58;alert(1)" onerror="alert(1)"><svg><foreignObject><script>alert(1)</script></foreignObject><path d="M0 0" onload="evil()"/></svg><a href="https://evil.example" ping="/private">x</a><iframe src="/admin"></iframe><form action="/checkout"><button>Go</button></form><custom-widget></custom-widget></section>';
  const result = sanitizePublicSnapshot(input);
  expect(result).toContain('<section class="hero" data-value="x"><h1>Shown</h1>');
  expect(result).toContain('<path d="M0 0"></path>');
  expect(result).not.toMatch(
    /template|javascript|onerror|onload|script|foreignObject|https:|ping|iframe|form|custom-widget/,
  );
});
it("keeps original approved visual media and CSS while stripping srcset", () => {
  const html =
    '<video src="https://cdn.cnbj1.fds.api.mi-img.com/product-images/xiaomi-13-Ulimited-edition1byfh9/video_show.mp4" muted playsinline controls></video><div style="width:100%;color:red"><button type="button">Select</button></div><img src="https://unknown.test/m.png" srcset="https://unknown.test/x.png">';
  const result = sanitizePublicSnapshot(html);
  expect(result).toContain("video_show.mp4");
  expect(result).toContain('style="width:100%;color:red"');
  expect(result).toContain('<button type="button">Select</button>');
  expect(result).toContain("https://unknown.test/m.png");
  expect(result).not.toContain("srcset");
});

it("keeps template styles in the initial HTML before interactive code loads", () => {
  const html =
    '<section><style media="screen" onload="bad()">.hero{color:red}</style><h1 class="hero">Title</h1></section>';
  expect(sanitizePublicSnapshot(html)).toBe(html.replace(' onload="bad()"', ""));
});

it("drops unsafe template styles without dropping the content", () => {
  expect(
    sanitizePublicSnapshot(
      '<style>@import "https://example.com";</style><style>div{background:url(/admin)}</style><div>Title</div>',
    ),
  ).toBe("<div>Title</div>");
});
