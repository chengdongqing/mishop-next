import type { NativeMockupPerspective } from "../core/perspective.js";
import type { Cancellation } from "../core/renderer.js";
import { PerspectivePainter } from "../webgpu/perspective.js";

export interface PerspectiveOptions {
  pixelRatio?: number;
  signal?: Cancellation;
  force2D?: boolean;
  maxPixels?: number;
  maxDimension?: number;
  renderer?: PerspectivePainter;
}
const resources = new WeakMap<Document, PerspectivePainter>();
function sharedPerspective(owner: Document): PerspectivePainter {
  let painter=resources.get(owner);
  if (!painter) {
    painter=new PerspectivePainter(owner);
    resources.set(owner,painter);
  }
  return painter;
}
/** Render a prepared (possibly masked) raster through an exact planar
 * homography in layer-local coordinates; the caller's rotate/scale/clip,
 * opacity and composition modes stay intact. No network or SVG conversion. */
export function drawPerspective(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  perspective: NativeMockupPerspective | undefined,
  width: number,
  height: number,
  options: PerspectiveOptions = {},
): void {
  if(options.signal?.aborted)return;
  if(!perspective){ctx.drawImage(source,0,0,width,height);return;}
  const owner=ctx.canvas.ownerDocument;
  const transform=ctx.getTransform();
  const scale=Math.max(Math.hypot(transform.a,transform.b),Math.hypot(transform.c,transform.d));
  const resolution=Math.max(0.01,scale,options.pixelRatio??1);
  const isCanvas=owner.defaultView && source instanceof owner.defaultView.HTMLCanvasElement;
  let image: HTMLCanvasElement;
  if(isCanvas) image=source as HTMLCanvasElement;
  else {
    // Other image types are supported via a reusable logical source raster
    // without relying on implementation-specific width/height properties.
    image=owner.createElement("canvas");
    const r=Math.min(resolution,4096/Math.max(width,height),Math.sqrt(4_000_000/(width*height)));
    image.width=Math.max(1,Math.ceil(width*r));
    image.height=Math.max(1,Math.ceil(height*r));
    const scratch=image.getContext("2d");
    if(!scratch)throw Error("Perspective source Canvas 2D context unavailable");
    scratch.drawImage(source,0,0,image.width,image.height);
  }
  try {
    const painter=options.renderer??sharedPerspective(owner);
    const raster=painter.draw(image,perspective,width,height,resolution,{
      maxPixels:options.maxPixels,maxDimension:options.maxDimension,force2D:options.force2D,
    });
    if(!options.signal?.aborted)ctx.drawImage(raster.canvas,raster.left,raster.top,raster.width,raster.height);
  } finally {
    if(!isCanvas)image.width=image.height=0;
  }
}
export function disposePerspectiveResources(owner: Document = document): void{
  resources.get(owner)?.dispose();
  resources.delete(owner);
}
export { PerspectivePainter } from "../webgpu/perspective.js";
