// @vitest-environment jsdom
import { expect, it } from "vite-plus/test";
import { renderToStaticMarkup } from "react-dom/server";

import { allDefaultLegalRecords, metadataFromMarkdown } from "./defaults";
import LegalMarkdown, { legalUrl } from "./markdown";
import { termsContent } from "@/i18n/shop/legal-terms";
import { privacyContent } from "@/i18n/shop/legal-privacy";
import { helpContent } from "@/i18n/shop/legal-help";
it("12 original documents preserve all headings, numbered paragraphs and locale direction in shared renderer", () => {
  const source = { terms: termsContent, privacy: privacyContent, help: helpContent };
  const records = allDefaultLegalRecords();
  expect(records).toHaveLength(12);
  for (const record of records) {
    const orig = source[record.kind][record.locale];
    const doc = new DOMParser().parseFromString(
      renderToStaticMarkup(<LegalMarkdown record={record} />),
      "text/html",
    );
    expect(doc.querySelector("h1")?.textContent).toBe(orig.title);
    expect(doc.querySelector(".legal-intro")?.textContent).toBe(orig.intro);
    expect([...doc.querySelectorAll("h2,h3")].map((e) => e.textContent)).toEqual(
      orig.sections.map((s) => s.title),
    );
    expect(
      [...doc.querySelectorAll("p:not(.legal-date):not(.legal-intro)")].map((e) => e.textContent),
    ).toEqual(orig.sections.flatMap((s) => s.body));
    expect(doc.querySelector("article")?.dir).toBe(record.locale === "ar" ? "rtl" : "ltr");
    expect(metadataFromMarkdown(record.markdown).title).toBe(orig.title);
  }
});
it("XSS/raw HTML/tracking images and unsafe links cannot enter the preview or public page", () => {
  const record = allDefaultLegalRecords()[0];
  const html = renderToStaticMarkup(
    <LegalMarkdown
      record={{
        ...record,
        markdown:
          "# Fixture\n\n<script>alert(1)</script>\n\n![track](https://evil.test/x)\n\n[unsafe](javascript:alert%281%29)\n\n[safe](/legal/help)",
      }}
    />,
  );
  const doc = new DOMParser().parseFromString(html, "text/html");
  expect(doc.querySelector("script,img")).toBeNull();
  expect([...doc.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual([
    "/legal/help",
  ]);
  for (const value of [
    "//evil.test",
    "/\\evil.test",
    "/\t/evil.test",
    "javascript:alert(1)",
    "data:text/html,abc",
  ])
    expect(legalUrl(value)).toBe("");
});
