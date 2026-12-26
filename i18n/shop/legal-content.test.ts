import type { LegalContent } from "@/app/legal/document";
import { expect, it } from "vite-plus/test";
import { termsContent } from "./legal-terms";
import { privacyContent } from "./legal-privacy";
import { helpContent } from "./legal-help";

it("每种语言法律文档与帮助内容完整，无 undefined 占位或重复标识", () => {
  const documents: LegalContent[] = [termsContent, privacyContent, helpContent];
  for (const content of documents) {
    for (const document of Object.values(content)) {
      expect(document.title.trim()).not.toBe("");
      expect(document.intro.trim()).not.toBe("");
      expect(new Set(document.sections.map((section) => section.id)).size).toBe(
        document.sections.length,
      );
      expect(new Set(document.sections.map((section) => section.title)).size).toBe(
        document.sections.length,
      );
      for (const section of document.sections) {
        expect(section.title).not.toMatch(/\bundefined\b/i);
        expect(section.body.length).toBeGreaterThan(0);
        for (const paragraph of section.body) {
          expect(paragraph.trim()).not.toBe("");
          expect(paragraph).not.toMatch(/\bundefined\b/i);
        }
      }
    }
  }
});
