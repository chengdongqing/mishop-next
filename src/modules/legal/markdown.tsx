import Markdown from "react-markdown";
import type { LegalDocumentRecord } from "./defaults";
export function legalUrl(url: string) {
  if (Array.from(url).some((c) => c.charCodeAt(0) <= 32 || c.charCodeAt(0) === 127)) return "";
  if (url.startsWith("/") && !url.startsWith("//") && !url.includes("\\") && !/[\r\n]/.test(url))
    return url;
  if (url.startsWith("#")) return url;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password ? url : "";
  } catch {
    return "";
  }
}
const dateLabels = {
  "zh-CN": "更新日期：",
  "zh-TW": "更新日期：",
  en: "Updated on ",
  ar: "تاريخ التحديث: ",
};
export default function LegalMarkdown({ record }: { record: LegalDocumentRecord }) {
  const { locale, markdown, updatedAt } = record;
  const lines = markdown.split("\n");
  const firstH2 = lines.findIndex((line) => line.startsWith("## "));
  const headingId = (lineNumber: number | undefined) => {
    if (!lineNumber) return undefined;
    const index = lineNumber - 1,
      line = lines[index] ?? "";
    const raw = line.replace(/^#{2,3}\s+/, "");
    if (record.kind === "help" && index === firstH2) return "account-recovery";
    return lines.indexOf(line) === index ? record.headingIds[raw] : undefined;
  };
  const date = new Date(updatedAt + "T00:00:00Z");
  const dateLabel =
    dateLabels[locale] +
    (Number.isNaN(date.getTime())
      ? updatedAt
      : new Intl.DateTimeFormat(locale, {
          year: "numeric",
          month: "long",
          day: "numeric",
          timeZone: "UTC",
        }).format(date));
  return (
    <article className="legal-document" lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <Markdown
        skipHtml
        urlTransform={legalUrl}
        allowedElements={[
          "h1",
          "h2",
          "h3",
          "h4",
          "p",
          "ol",
          "ul",
          "li",
          "strong",
          "em",
          "blockquote",
          "code",
          "pre",
          "hr",
          "a",
          "br",
        ]}
        components={{
          h1: ({ node, children }) => (
            <>
              <h1>{children}</h1>
              {node?.position?.start.line === 1 && <p className="legal-date">{dateLabel}</p>}
            </>
          ),
          h2: ({ node, children }) => (
            <h2 id={headingId(node?.position?.start.line)}>{children}</h2>
          ),
          h3: ({ node, children }) => (
            <h3 id={headingId(node?.position?.start.line)}>{children}</h3>
          ),
          p: ({ node, children }) => (
            <p className={node?.position?.start.line === 3 ? "legal-intro" : undefined}>
              {children}
            </p>
          ),
          a: ({ href, children }) =>
            href ? (
              <a href={href} className="text-primary hover:underline" rel="noopener noreferrer">
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
        }}
      >
        {markdown}
      </Markdown>
    </article>
  );
}
