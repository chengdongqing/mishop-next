import { expect, it, vi } from "vite-plus/test";
import { buildDynamicPreview, dynamicPreviewDocument } from "./preview";
it("preview keeps a CSP boundary and escapes imported closing script tags", () => {
  const preview = dynamicPreviewDocument(
    "/* fixed runtime */",
    {
      html: "<p>source</p></script><script>alert(1)</script>",
      js: "",
      css: "p{color:red}",
    },
    "html",
  );
  expect(preview).toContain("connect-src 'none'");
  expect(preview).toContain("form-action 'none'");
  expect(preview).toContain("default-src 'none'");
  expect(preview).toContain("<\\/script>");
  expect(preview.match(/<\/script>/gi)).toHaveLength(1);
  expect(preview).toContain("renderStoryHtml");
});

it("aborting a build terminates its worker and ignores stale results", async () => {
  const terminate = vi.fn(),
    postMessage = vi.fn();
  class FakeWorker {
    onerror: unknown;
    onmessage: unknown;
    terminate = terminate;
    postMessage = postMessage;
  }
  vi.stubGlobal("Worker", FakeWorker);
  const controller = new AbortController();
  try {
    const build = buildDynamicPreview(
      {
        compiler: "",
        runtime: "",
        theme: "",
        samples: { watch: "", speaker: "", fragrance: "", material: "", wrap: "", vehicle: "" },
      },
      {
        name: "test",
        format: "html",
        source: "<p>Test</p>",
        customCss: "",
        tailwind: true,
      },
      controller.signal,
    );
    controller.abort();
    await expect(build).rejects.toMatchObject({ name: "AbortError" });
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(terminate).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
