# particle-lattice

A browser-only TypeScript particle reveal with no runtime dependencies. A free-moving field runs until the caller supplies a finished image. The same positions seed the assembly, followed by an immediate crossfade to the content underneath.

[中文说明](README.zh-CN.md) · [Standalone Canvas and file picker](examples/index.html)

## Use

Add the directory as a workspace dependency or copy it into a project with a TypeScript-aware bundler. The package entry exports TypeScript source. For native browser ESM, run `tsc -p tsconfig.json` with TypeScript 6+ in this directory and import `./dist/index.js`. Serve this directory over HTTP and open `examples/index.html` to try both inputs without a framework.

Place an empty, positioned, white overlay over the final media. Give it a nonzero size and mark it aria-hidden when decorative. Keep the underlying media mounted and ready to show during the fade.

```ts
import { startParticles } from "particle-lattice";

const host = document.querySelector<HTMLElement>("#overlay")!;
const image = document.querySelector<HTMLImageElement>("#photo")!;
const intro = startParticles(host, { onDone: () => (host.hidden = true) });
image.decode().then(
  () => intro.ready(image),
  () => intro.ready(null),
);
// Call intro.dispose() on unmount, including during loading.
```

For a canvas, call `intro.ready(canvas)` after drawing. The first ready call wins. HTML images, HTML canvases, ImageBitmap and OffscreenCanvas are supported. Use same-origin or CORS-enabled sources. The package makes no image requests. For an SVG document, load it into an image or rasterize the composed view in the host app.

## Lifecycle

- Instead of calling ready, supply `poll` to check readiness roughly every 80 ms. Return `undefined` to keep loading, a source to sample, or `null` to assemble the ambient pattern. Asynchronous capture can return `{ sample: async signal => sampleSource(canvas) }`. Honor the abort signal and release owned resources.
- Sampling uses a 152 px long edge. Unreadable, sparse or timed-out samples (1.6 s) use the ambient pattern. WebGPU setup gets 850 ms before Canvas 2D takes over, limited to 3,200 particles. Device loss during assembly resumes on Canvas 2D.
- After preparation the timeline lasts 1,400 ms for assembly and 400 ms for crossfade. Reduced motion waits for readiness and skips the effect. Without a usable rendering context the host completes immediately upon readiness.
- The host owns no other children. Completion clears its canvases, sets opacity to zero and calls `onDone` once. Cancellation via `dispose()` restores the initial opacity and does not call onDone. Use a fresh controller for each reveal.
- Inspect `data-particle-status`, `data-particle-backend` and `data-particle-count` on the host. Run `vp test packages/particle-lattice` from the workspace root for sampling, motion and lifecycle tests.
