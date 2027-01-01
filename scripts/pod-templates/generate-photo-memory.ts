/** Generate the editable built-in Photo Memory template entirely offline.
 * Run `vpx scripts/pod-templates/generate-photo-memory.ts` from the repo root.
 * The default landscape, alpha mask and frame are original authored vector
 * drawings rasterized into safe archive assets. The thumbnail comes from
 * the project's real Canvas design capture, not a separate illustration. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { zipSync } from "fflate";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { LayerType, ImageLayerOption } from "@pod/enums/layer";
import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";

const width = 1080,
  height = 1350;
const ref = (name: string) => `/api/customization/media/photo-memory-${name}`;
const photo = ref("sunset-coast"),
  shape = ref("arch-mask"),
  frame = ref("arch-frame"),
  preview = ref("preview");
const palette = {
  night: "#142E38",
  teal: "#547E7D",
  ivory: "#F1E6D2",
  sun: "#ED986B",
  ink: "#17343D",
  muted: "#C3D0C1",
  gold: "#C59A72",
};
let id = 0;
function layer(
  type: LayerType,
  title: string,
  tools: Partial<IArtworkLayer["tools"]>,
  property: IArtworkLayer["property"] = {},
  url?: string,
): IArtworkLayer {
  id++;
  return {
    id,
    layer_id: id,
    index_layer: id,
    index_preview: id,
    type,
    title,
    visible: true,
    selectable: true,
    pid: 0,
    property,
    ...(url ? { url } : {}),
    tools: {
      left: 0,
      top: 0,
      width: 40,
      height: 40,
      angle: 0,
      originX: "left",
      originY: "top",
      ...tools,
    },
  };
}
const color = (
  title: string,
  left: number,
  top: number,
  width: number,
  height: number,
  fill: string,
) =>
  layer(
    LayerType.COLOR,
    title,
    { left, top, width, height, fill },
    { base_color: { layerToggleOn: false, layerDefaultEnable: true, option: 0, colorOption: 2 } },
  );
function text(
  title: string,
  value: string,
  left: number,
  top: number,
  width: number,
  size: number,
  fill: string,
  family: string,
  align: "left" | "center" | "right" = "left",
  editable = false,
  letterSpacing = 0,
) {
  return layer(
    LayerType.TEXT,
    title,
    {
      left,
      top,
      width,
      height: Math.round(size * 1.22),
      originX: align,
      originY: "center",
      fontSize: size,
      fontFamily: family,
      fontType: 1,
      textAlign: align,
      text: value,
      fill,
      letterSpacing,
    },
    {
      base_text: {
        text: value,
        option: 1,
        ...(editable ? { scaleOn: true, fixedWidth: width } : {}),
      },
      individuation_text: {
        option: editable ? 1 : 0,
        inputType: 1,
        inputParse: 1,
        colorOption: 2,
        layerToggleOn: false,
        layerDefaultEnable: true,
        title,
        placeholder: value,
      },
    },
  );
}
const image = (
  title: string,
  url: string,
  tools: Partial<IArtworkLayer["tools"]>,
  property: IArtworkLayer["property"] = {
    individuation_image: {
      option: ImageLayerOption.NO,
      layerToggle: false,
      layerDefaultEnable: true,
    },
  },
) => layer(LayerType.IMAGE, title, tools, property, url);
const layers: IArtworkLayer[] = [
  color("深海蓝 · 背景色", 0, 0, width, height, palette.night),
  color("左侧细线", 38, 38, 2, 1274, palette.teal),
  color("右侧细线", 1040, 38, 2, 1274, palette.teal),
  color("顶部细线", 38, 38, 1004, 2, palette.teal),
  color("底部细线", 38, 1310, 1004, 2, palette.teal),
  text(
    "旅行系列 · 标记",
    "FIELD NOTES    /    017",
    72,
    87,
    620,
    27,
    palette.sun,
    "Courier New",
    "left",
    false,
    120,
  ),
  text(
    "发行年份",
    "EST. 2026",
    1008,
    87,
    240,
    25,
    palette.muted,
    "Courier New",
    "right",
    false,
    100,
  ),
  text("自定义主标题", "Somewhere", 72, 181, 855, 106, palette.ivory, "Georgia", "left", true),
  text(
    "旅行短语",
    "THE ART OF GETTING LOST",
    76,
    239,
    900,
    25,
    palette.muted,
    "Arial",
    "left",
    false,
    190,
  ),
  image("主照片 · 米白拱形相框", frame, {
    left: 80,
    top: 268,
    width: 784,
    height: 784,
    shadowEnabled: true,
    shadowFollowLight: true,
    shadowDistance: 22,
    shadowBlur: 18,
    shadowColor: "rgba(3,16,22,0.58)",
  }),
];
const main = image(
  "上传您的旅行照片（自定义形状 / 重新定位）",
  photo,
  {
    left: 94,
    top: 282,
    width: 756,
    height: 756,
    __left: 68,
    __top: 256,
    __width: 808,
    __height: 808,
    __angle: 0,
  },
  {
    individuation_image: {
      option: ImageLayerOption.UPLOAD_PHOTO,
      layerToggle: false,
      layerDefaultEnable: true,
    },
    imageUpload: {
      title: "上传您的旅行照片",
      requiredOn: false,
      type: 3,
      useCutOut: false,
      minimumSize: { enabled: false },
      customShape: { enabled: true, type: 2, uploadShapeUrl: shape },
      uploadRemark: "照片会同时更新主相框和右下角共享相片。可打开重新定位，自由调整裁剪。",
    },
  },
);
layers.push(
  main,
  color("右侧装饰色带", 890, 298, 112, 8, palette.sun),
  text("侧面注记", "01", 945, 359, 100, 54, palette.ivory, "Georgia", "center"),
  text(
    "侧面注记小字",
    "SLOW",
    945,
    410,
    105,
    18,
    palette.muted,
    "Courier New",
    "center",
    false,
    150,
  ),
  text(
    "侧面注记小字二",
    "DAYS",
    945,
    436,
    105,
    18,
    palette.muted,
    "Courier New",
    "center",
    false,
    150,
  ),
  color("右侧竖向刻度", 943, 467, 2, 255, palette.teal),
  image("共享照片 · 米白小相框", frame, {
    left: 758,
    top: 775,
    width: 257,
    height: 257,
    angle: 8,
    shadowEnabled: true,
    shadowFollowLight: true,
    shadowDistance: 12,
    shadowBlur: 11,
    shadowColor: "rgba(3,16,22,0.7)",
  }),
  image(
    "共享主照片 · 纪念相片",
    photo,
    { left: 767, top: 784, width: 239, height: 239, angle: 8 },
    {
      individuation_image: {
        option: ImageLayerOption.SHARE_LAYER,
        layerToggle: false,
        layerDefaultEnable: true,
      },
      anotherLayer: { layer: main.layer_id },
    },
  ),
  color("照片小标签底色", 104, 984, 295, 46, palette.sun),
  text(
    "照片小标签",
    "POSTCARD   0 1",
    123,
    1007,
    270,
    20,
    palette.ink,
    "Courier New",
    "left",
    false,
    100,
  ),
  color("米白纪念信息底板", 62, 1070, 956, 215, palette.ivory),
  text("自定义旅行地点", "PACIFIC COAST", 89, 1141, 690, 59, palette.ink, "Georgia", "left", true),
  text(
    "自定义纪念日期",
    "17 OCT 2026",
    988,
    1102,
    260,
    25,
    palette.ink,
    "Courier New",
    "right",
    true,
    30,
  ),
  text(
    "纪念语",
    "A little piece of forever.",
    90,
    1205,
    700,
    35,
    palette.ink,
    "Georgia",
    "left",
    true,
  ),
  color("信息区分割线", 90, 1241, 900, 2, palette.gold),
  text(
    "坐标注记",
    "38.1° N  /  122.9° W",
    90,
    1261,
    480,
    18,
    palette.ink,
    "Courier New",
    "left",
    false,
    45,
  ),
  text(
    "版记",
    "KEEP THE LIGHT",
    988,
    1261,
    360,
    18,
    palette.ink,
    "Courier New",
    "right",
    false,
    130,
  ),
);
const artwork: IArtwork = {
  id: 1,
  name: "光影旅行·照片纪念",
  width,
  high: height,
  status: "0",
  publish: false,
  update: false,
  type: "1",
  style: "PNG-RGB",
  preview_image: preview,
  thumb_image: preview,
  clipart_categories: [],
  img_pool: [photo, shape, frame],
  plan_config: {
    type: 1,
    title: "旅行纪念定制",
    placeholder: "上传照片并填写您的故事",
    materialLight: { angle: 225, power: 80, elevation: 40 },
  },
  templates: [
    { id: 1, tid: 1, name: "光影旅行 / Field Notes", sort: 1, thumb_image: preview, layers },
  ],
};

// Original scenic illustration: a sunlit Pacific fjord, layered misty islands,
// lake reflections and a dark pine-covered foreground. The grain is seeded.
let seed = 0x718a4e09;
const random = () => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) / 4294967296;
};
const lines = Array.from({ length: 310 }, () => {
  const y = 680 + random() * 520,
    x = random() * 1200;
  const wide = (3 + random() * 62) * (0.35 + (y - 680) / 520);
  const glow = Math.abs(x - 850) < 115 + (y - 680) * 0.22;
  const stroke = glow ? `#F8BC89` : random() > 0.5 ? "#9AB6A9" : "#143D46";
  return `<path d="M ${x.toFixed(1)} ${y.toFixed(1)} h ${wide.toFixed(1)}" stroke="${stroke}" stroke-width="${(0.6 + random() * 2).toFixed(1)}" opacity="${(0.07 + random() * 0.26).toFixed(2)}" stroke-linecap="round"/>`;
}).join("");
function tree(x: number, y: number, scale: number, color: string) {
  return `<g transform="translate(${x},${y}) scale(${scale})" fill="${color}"><path d="M-2 0H2V26H-2Z M0 -92 L-12 -53 L-4 -55 L-24 -29 L-9 -32 L-34 -3 L-15 -8 L-37 12 H37L15 -8L34 -3L9 -32L24 -29L4 -55L12 -53Z"/></g>`;
}
const trees = Array.from({ length: 27 }, (_, i) => {
  const x = i < 19 ? 12 + i * 29 + random() * 24 : 925 + (i - 19) * 43 + random() * 20;
  const left = i < 19;
  const y = left ? 1006 + x * 0.18 + random() * 25 : 1124 - (x - 925) * 0.3 + random() * 28;
  const scale = (left ? 0.8 : 0.55) + random() * 0.85;
  return tree(x, y, scale, i % 4 === 0 ? "#193C40" : "#102A2E");
}).join("");
const landscapeSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1200" width="1200" height="1200">
<defs>
 <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#294D6C"/><stop offset=".43" stop-color="#8B8F99"/><stop offset=".71" stop-color="#E5AB8E"/><stop offset="1" stop-color="#F9D3A0"/></linearGradient>
 <radialGradient id="glow"><stop stop-color="#FFE1A9" stop-opacity=".9"/><stop offset="1" stop-color="#FFD3A0" stop-opacity="0"/></radialGradient>
 <linearGradient id="water" x2="0" y2="1"><stop stop-color="#B09487"/><stop offset=".25" stop-color="#577F83"/><stop offset=".62" stop-color="#38656B"/><stop offset="1" stop-color="#173D45"/></linearGradient>
 <linearGradient id="mount" x2=".2" y2="1"><stop stop-color="#405D70"/><stop offset="1" stop-color="#75918B"/></linearGradient>
 <linearGradient id="cliff" x2=".8" y2="1"><stop stop-color="#284655"/><stop offset=".65" stop-color="#22494E"/><stop offset="1" stop-color="#16373A"/></linearGradient>
 <linearGradient id="light" x2="0" y2="1"><stop stop-color="#F5D5A6" stop-opacity=".36"/><stop offset="1" stop-color="#EDB18B" stop-opacity="0"/></linearGradient>
</defs>
<rect width="1200" height="720" fill="url(#sky)"/>
<circle cx="830" cy="350" r="300" fill="url(#glow)"/>
<circle cx="830" cy="350" r="90" fill="#FEE4AF"/>
<path d="M0 240 C180 240 235 267 365 253 S605 207 714 240 S895 252 1200 208" stroke="#E7B5A0" stroke-width="10" opacity=".26" fill="none"/>
<path d="M160 308 Q414 328 545 309 T883 302 T1198 300" stroke="#F2C7A3" stroke-width="5" opacity=".46" fill="none"/>
<path d="M0 511 L78 480 137 438 221 503 280 392 350 430 411 472 463 408 526 489 568 456 637 520 711 478 777 533 852 483 910 550 1003 467 1062 493 1142 431 1200 482 V713 H0Z" fill="#8B8D8F" opacity=".76"/>
<path d="M0 479 L94 439 179 348 238 389 304 323 365 416 431 387 521 500 598 520 659 476 717 524 785 535 851 581 974 541 1028 469 1104 405 1200 476 V720 H0Z" fill="url(#mount)"/>
<path d="M179 348L238 389 252 416 217 402 201 377 173 390Z M304 323L365 416 333 394 315 362 286 355Z M1104 405L1200 476 1152 469 1119 432 1085 453Z" fill="#BFD0CD" opacity=".42"/>
<path d="M0 560 L108 483 191 523 294 461 410 544 508 578 624 603 688 584 760 625 858 612 952 574 1032 540 1123 495 1200 516V694H0Z" fill="#496E73"/>
<path d="M0 630 Q290 589 515 649 T1200 611 V695H0Z" fill="#6F9692" opacity=".55"/>
<path d="M0 645 Q257 624 470 651 T1200 647" fill="none" stroke="#D3C4AE" stroke-width="16" opacity=".26"/>
<rect y="680" width="1200" height="520" fill="url(#water)"/>
<path d="M798 680 L867 680 L1042 1200 H648Z" fill="url(#light)"/>
<path d="M0 676L160 649 271 614 358 668 442 666 578 694H0Z" fill="#355E65"/>
<path d="M1200 662L1059 591 1008 628 928 665 858 676 755 692H1200Z" fill="#3B6067"/>
${lines}
<path d="M0 553 L79 484 154 533 210 610 264 655 296 747 252 835 173 881 0 903Z" fill="url(#cliff)"/>
<path d="M0 587 L72 543 133 575 165 636 202 652 242 725 214 786 147 823 0 862" fill="none" stroke="#76958F" stroke-width="7" opacity=".41"/>
<path d="M1200 675 L1156 619 1094 632 1057 716 1000 756 1077 805 1200 824Z" fill="#315356"/>
<path d="M0 1067 L101 1018 206 1006 280 1060 423 1067 555 1165 691 1200H0Z" fill="#26484B"/>
<path d="M0 1100 L114 1050 234 1063 340 1100 486 1147 568 1200 H0Z" fill="#102A2E"/>
<path d="M1200 974 L1134 1002 1064 1031 998 1085 877 1152 829 1200H1200Z" fill="#1C373C"/>
${trees}
<path d="M780 857 Q815 837 845 850 Q825 856 806 871Z" fill="#102E36"/><path d="M815 842 v-35 l19 26 h-19" fill="#E2CAB4" opacity=".88"/>
<g stroke="#39495B" stroke-width="2" stroke-linecap="round" fill="none"><path d="M756 252 q9-6 16 0 q8-6 16 0"/><path d="M790 222 q7-5 14 0 q6-5 13 0"/></g>
</svg>`;
const archPath = "M 0 1200 V 600 A 600 600 0 0 1 1200 600 V 1200 Z";
const archSvg = (fill: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200"><path fill="${fill}" d="${archPath}"/></svg>`;
const assets = new Map<string, { bytes: Buffer; mime: string }>();
const raw = await sharp(Buffer.from(landscapeSvg)).removeAlpha().raw().toBuffer();
for (let i = 0; i < raw.length; i += 3) {
  const noise = Math.round((random() + random() - 1) * 13);
  for (let c = 0; c < 3; c++) raw[i + c] = Math.max(0, Math.min(255, raw[i + c] + noise));
}
assets.set(photo, {
  bytes: await sharp(raw, { raw: { width: 1200, height: 1200, channels: 3 } })
    .webp({ quality: 92 })
    .toBuffer(),
  mime: "image/webp",
});
assets.set(shape, {
  bytes: await sharp(Buffer.from(archSvg("white")))
    .png()
    .toBuffer(),
  mime: "image/png",
});
assets.set(frame, {
  bytes: await sharp(Buffer.from(archSvg(palette.ivory)))
    .webp({ lossless: true })
    .toBuffer(),
  mime: "image/webp",
});
const work = mkdtempSync(join(tmpdir(), "mishop-photo-memory-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const js = join(work, "preview.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/render-builtin-photo-memory.ts",
    "--bundle",
    "--loader:.svg=dataurl",
    "--platform=browser",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    '--define:process.env.NEXT_PUBLIC_DEBUG_MODE="false"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage({ viewport: { width, height } });
  await page.route("http://localhost/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/")
      return route.fulfill({ contentType: "text/html", body: "<body></body>" });
    const asset = assets.get(url.pathname);
    return asset ? route.fulfill({ contentType: asset.mime, body: asset.bytes }) : route.abort();
  });
  await page.goto("http://localhost/");
  await page.addScriptTag({ path: js });
  const data = await page.evaluate((design) => window.renderPhotoMemory(design), artwork);
  const full = Buffer.from(data.split(",")[1], "base64");
  assert.equal((await sharp(full).metadata()).width, width);
  assert.equal((await sharp(full).metadata()).height, height);
  const thumb = await sharp(full).resize({ width: 720 }).webp({ quality: 91 }).toBuffer();
  assets.set(preview, { bytes: thumb, mime: "image/webp" });
  const {
    id: _id,
    status: _status,
    publish: _publish,
    update: _update,
    clipart_categories: _categories,
    ...design
  } = artwork;
  const sha = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");
  const files: Record<string, Uint8Array> = {};
  const assetList = [...assets]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ref, data]) => {
      const digest = sha(data.bytes);
      files[`assets/${digest}`] = data.bytes;
      return { ref, sha256: digest, mime: data.mime, bytes: data.bytes.length };
    });
  const manifest = JSON.stringify({
    kind: "mishop.design-archive",
    version: 1,
    design,
    categories: [],
    options: [],
    fonts: [],
    assets: assetList,
  });
  files["manifest.json"] = new TextEncoder().encode(manifest);
  files["manifest.sha256"] = new TextEncoder().encode(sha(manifest));
  mkdirSync("public/pod-templates", { recursive: true });
  mkdirSync("src/customization/builtin-templates", { recursive: true });
  writeFileSync("public/pod-templates/photo-memory.webp", thumb);
  writeFileSync(
    "src/customization/builtin-templates/photo-memory.zip",
    zipSync(files, { level: 0, mtime: new Date("2020-01-01T00:00:00Z") }),
  );
  writeFileSync("/tmp/mishop-photo-memory-preview.png", full);
  console.log(
    `Photo Memory built: ${layers.length} editable layers, ${assets.size} archived assets, ${thumb.length} preview bytes.`,
  );
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
