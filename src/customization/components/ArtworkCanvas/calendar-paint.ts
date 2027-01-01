import { loadFont } from "@pod/utils/text";
import { calendarHeartPath, type CalendarScene } from "./calendar-scene";
import type { LayerPaint } from "./paint";
export {
  describeCalendarScene,
  type CalendarScene,
  type CalendarSceneOptions,
} from "./calendar-scene";

const images = new Map<string, Promise<HTMLImageElement>>();
function imageFor(url: string) {
  let image = images.get(url);
  if (!image) {
    if (images.size >= 16) images.delete(images.keys().next().value!);
    const element = new Image();
    element.src = url;
    image = element.decode().then(() => element);
    images.set(url, image);
    image.catch(() => {
      if (images.get(url) === image) images.delete(url);
    });
  }
  return image;
}
let heart: Path2D | undefined;
let cachedPixels = 0;
const totalBudget = 12_000_000;
const layerBudget = 3_000_000;

export async function prepareCalendarPaint(
  scene: CalendarScene,
  loadImage?: (url: string) => Promise<HTMLImageElement>,
): Promise<LayerPaint> {
  if (scene.fontUrl) await loadFont(scene.fontFamily, scene.fontUrl, !!loadImage);
  const loaded = new Map<string, HTMLImageElement>();
  await Promise.all(
    scene.commands.flatMap((command) =>
      command.kind === "image" && command.url
        ? [
            (loadImage
              ? loadImage(command.url)
              : imageFor(command.url).catch(() => undefined)
            ).then((image) => {
              if (image) loaded.set(command.url!, image);
            }),
          ]
        : [],
    ),
  );
  const font = (size: number, bold: boolean) =>
    `${bold ? "bold " : ""}${size}px '${scene.fontFamily}'`;
  const drawLocal = (ctx: CanvasRenderingContext2D) => {
    for (const command of scene.commands) {
      ctx.save();
      if (command.kind === "text") {
        ctx.font = font(command.size, command.bold);
        ctx.textAlign = command.align === "middle" ? "center" : command.align;
        ctx.textBaseline = "alphabetic";
        ctx.direction = "ltr";
        ctx.lineCap = ctx.lineJoin = "round";
        const y =
          command.y +
          (command.baseline === "middle" ? ctx.measureText("x").actualBoundingBoxAscent / 2 : 0);
        const draw = () => {
          if (scene.stroke && scene.strokeWidth > 0) {
            ctx.lineWidth = scene.strokeWidth;
            ctx.strokeStyle = scene.stroke;
            ctx.strokeText(command.text, command.x, y);
          }
          ctx.fillStyle = scene.fill;
          ctx.fillText(command.text, command.x, y);
        };
        // White halo around selected day on a custom image, separate from
        // the complete calendar's group drop shadow.
        if (command.whiteGlow) {
          ctx.shadowColor = "white";
          ctx.shadowBlur = 6 * Math.hypot(ctx.getTransform().a, ctx.getTransform().b);
          for (let i = 0; i < 4; i++) draw();
          ctx.shadowColor = "transparent";
        }
        draw();
      } else if (command.kind === "heart") {
        ctx.translate(command.x, command.y);
        ctx.scale(command.size / 1024, command.size / 1024);
        ctx.fillStyle = command.color ?? "black";
        ctx.fill((heart ??= new Path2D(calendarHeartPath)));
      } else if (command.url) {
        const image = loaded.get(command.url);
        if (image?.naturalWidth && image.naturalHeight) {
          // SVG preserveAspectRatio=xMidYMid slice is centered cover.
          const source = Math.min(image.naturalWidth, image.naturalHeight);
          ctx.drawImage(
            image,
            (image.naturalWidth - source) / 2,
            (image.naturalHeight - source) / 2,
            source,
            source,
            command.x,
            command.y,
            command.size,
            command.size,
          );
        }
      }
      ctx.restore();
    }
  };
  const matrix = new DOMMatrix()
    .translate(scene.left, scene.top)
    .translate((scene.width * scene.zoom) / 2, (scene.height * scene.zoom) / 2)
    .rotate(scene.angle)
    .translate((-scene.width * scene.zoom) / 2, (-scene.height * scene.zoom) / 2)
    .scale(scene.zoom);
  let raster: { canvas: HTMLCanvasElement; scale: number; pixels: number } | undefined;
  function release() {
    if (!raster) return;
    cachedPixels -= raster.pixels;
    raster.canvas.width = raster.canvas.height = 0;
    raster = undefined;
  }
  // Include authored text bleed, image offset and outline in the local buffer.
  let left = 0,
    top = 0,
    right = scene.width,
    bottom = scene.height;
  const measure = document.createElement("canvas").getContext("2d")!;
  for (const command of scene.commands) {
    if (command.kind === "text") {
      measure.font = font(command.size, command.bold);
      measure.textAlign = command.align === "middle" ? "center" : command.align;
      const metrics = measure.measureText(command.text);
      const shift =
        command.baseline === "middle" ? measure.measureText("x").actualBoundingBoxAscent / 2 : 0;
      const pad = scene.strokeWidth + (command.whiteGlow ? 12 : 2);
      left = Math.min(left, command.x - metrics.actualBoundingBoxLeft - pad);
      right = Math.max(right, command.x + metrics.actualBoundingBoxRight + pad);
      top = Math.min(top, command.y + shift - metrics.actualBoundingBoxAscent - pad);
      bottom = Math.max(bottom, command.y + shift + metrics.actualBoundingBoxDescent + pad);
    } else {
      left = Math.min(left, command.x);
      right = Math.max(right, command.x + command.size);
      top = Math.min(top, command.y);
      bottom = Math.max(bottom, command.y + command.size);
    }
  }
  const width = Math.max(1, right - left),
    height = Math.max(1, bottom - top);
  const shadow = scene.shadow;
  // Compute the actual CSS color including optional lighting alpha.
  let shadowColor = shadow?.floodColor ?? "black";
  if (shadow) {
    measure.canvas.width = measure.canvas.height = 1;
    measure.fillStyle = shadowColor;
    measure.globalAlpha = shadow.floodOpacity;
    measure.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = measure.getImageData(0, 0, 1, 1).data;
    shadowColor = `rgba(${r},${g},${b},${a / 255})`;
  }
  return {
    animated: false,
    dispose: release,
    draw(ctx) {
      const world = ctx.getTransform().multiply(matrix);
      ctx.save();
      try {
        ctx.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
        if (!shadow) {
          drawLocal(ctx);
          return;
        }
        const scale = Math.min(
          Math.max(Math.hypot(world.a, world.b), Math.hypot(world.c, world.d)),
          4096 / Math.max(width, height),
          Math.sqrt(layerBudget / (width * height)),
        );
        if (!(scale > 0) || !Number.isFinite(scale)) return;
        if (raster && raster.scale !== scale) release();
        let local = raster;
        if (!local) {
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.ceil(width * scale));
          canvas.height = Math.max(1, Math.ceil(height * scale));
          const scratch = canvas.getContext("2d")!;
          scratch.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
          drawLocal(scratch);
          local = { canvas, scale, pixels: canvas.width * canvas.height };
          if (cachedPixels + local.pixels <= totalBudget) {
            raster = local;
            cachedPixels += local.pixels;
          }
        }
        ctx.shadowColor = shadowColor;
        ctx.shadowOffsetX = world.a * shadow.dx + world.c * shadow.dy;
        ctx.shadowOffsetY = world.b * shadow.dx + world.d * shadow.dy;
        ctx.shadowBlur =
          2 * shadow.stdDeviation * Math.sqrt(Math.abs(world.a * world.d - world.b * world.c));
        ctx.drawImage(
          local.canvas,
          left,
          top,
          local.canvas.width / local.scale,
          local.canvas.height / local.scale,
        );
        if (local !== raster) local.canvas.width = local.canvas.height = 0;
      } finally {
        ctx.restore();
      }
    },
  };
}
