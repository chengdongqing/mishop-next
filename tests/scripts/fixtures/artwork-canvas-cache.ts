import { mountNativeCanvas } from "@pod/components/ArtworkCanvas/native-renderer";
import { NativeScene } from "@pod/components/ArtworkCanvas/native-scene";
import { prepareImageScene } from "@pod/components/ArtworkCanvas/native-image-paint";
const picture = document.createElement("canvas");
picture.width = 80;
picture.height = 80;
const texture = picture.getContext("2d")!;
texture.fillStyle = "#d02010";
texture.fillRect(0, 0, 40, 80);
texture.fillStyle = "#1050e0";
texture.fillRect(40, 0, 40, 80);
const imageUrl = picture.toDataURL();
const canvas = document.createElement("canvas");
canvas.style.width = "360px";
canvas.style.height = "240px";
canvas.dataset.test = "surface";
document.body.append(canvas);
const scene = new NativeScene();
scene.setSize(360, 240);
scene.setOrder([1, 2, 3, 4, 5]);
function maskLayer(i: number, changed = false) {
  const x = 10 + 85 * i,
    left = changed ? 58 : x + 8;
  return {
    id: i + 1,
    composited: true,
    prepare: () =>
      prepareImageScene({
        rect: { left, top: 18, width: changed ? 24 : 64, height: 64, angle: 0 },
        scaleX: 1,
        scaleY: 1,
        opacity: 1,
        items: [{ url: imageUrl, x: x - left, y: -8, width: 80, height: 80 }],
        mask: { width: changed ? 24 : 64, height: 64 },
      }),
  };
}
for (let i = 0; i < 4; i++) scene.setLayer(maskLayer(i));
scene.setLayer({
  id: 5,
  prepare: () => ({
    animated: true,
    retainedAnimation: true,
    draw(ctx, time = 0) {
      const p = (1 + Math.sin((time / 500) * Math.PI)) / 2;
      ctx.fillStyle = `rgb(${255 * p},0,${255 * (1 - p)})`;
      ctx.fillRect(8, 120, 60, 60);
    },
  }),
});
let stop = mountNativeCanvas(canvas, scene, null);
let frames = 0,
  masks = 0;
const clear = CanvasRenderingContext2D.prototype.clearRect;
const draw = CanvasRenderingContext2D.prototype.drawImage;
CanvasRenderingContext2D.prototype.clearRect = function (x, y, w, h) {
  if (this.canvas === canvas) frames++;
  clear.call(this, x, y, w, h);
};
CanvasRenderingContext2D.prototype.drawImage = function (
  ...args: [CanvasImageSource, ...number[]]
) {
  if (this.globalCompositeOperation === "destination-in") masks++;
  Reflect.apply(draw, this, args);
};
const commands = {
  counters: () => ({ frames, masks }),
  mutate: () => {
    scene.setLayer(maskLayer(0, true));
  },
  resize: () => {
    canvas.style.width = "540px";
    canvas.style.height = "360px";
  },
  unmount: () => {
    stop();
    canvas.remove();
    stop = () => {};
  },
};
Object.assign(window, { cacheBench: commands });
