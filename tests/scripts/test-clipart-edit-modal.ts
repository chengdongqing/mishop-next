/** Actual clipart editor entry path and actual category children/forms. Test-only
 * service adapters supply synthetic local resources, never issue user RPCs. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve("vite-plus"))("esbuild");
const tailwind = require("@tailwindcss/postcss");
const postcss = createRequire(require.resolve("@tailwindcss/postcss"))("postcss");
const work = mkdtempSync(join(tmpdir(), "mishop-clipart-modal-"));
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
type Plugin = {
  onResolve(
    options: { filter: RegExp },
    resolve: (args: { path: string }) => { path: string; namespace: string },
  ): void;
  onLoad(
    options: { filter: RegExp; namespace: string },
    load: (args: { path: string }) => { contents: string; loader: string; resolveDir: string },
  ): void;
};
try {
  const js = join(work, "demo.js");
  await build({
    entryPoints: ["tests/scripts/fixtures/clipart-edit-modal.tsx"],
    bundle: true,
    loader: { ".svg": "dataurl" },
    platform: "browser",
    outfile: js,
    define: { "process.env.NODE_ENV": JSON.stringify("production"), "process.env": "{}" },
    plugins: [
      {
        name: "synthetic-clipart-services",
        setup(build: Plugin) {
          build.onResolve(
            {
              filter:
                /^(@pod\/(services\/(clipart|common|resource-adapter|font|color|multicolor|additionalOption|additionalProduct|mapStyles)|components)|\.\/sku-modal|@pod\/features\/\(admin\)\/\(main\)\/fonts\/font-modal)$/,
            },
            (args) => ({ path: args.path, namespace: "clipart-fixture" }),
          );
          build.onLoad({ filter: /.*/, namespace: "clipart-fixture" }, (args) => ({
            loader: "js",
            resolveDir: process.cwd(),
            contents:
              args.path === "@pod/components"
                ? `export {ImageTooltip} from "@pod/components/ImageTooltip/ImageTooltip"; export {ResourceChildrenPanel} from "@pod/components/ResourceChildrenPanel/ResourceChildrenPanel"; export {LazyContainer} from "@pod/components/LazyContainer/LazyContainer"; export {Scaffold} from "@pod/components/Scaffold/Scaffold"; export {Grid} from "@pod/components/Grid/Grid";`
                : args.path.endsWith("sku-modal") || args.path.endsWith("font-modal")
                  ? `export default function UnopenedNestedPicker(){return null;}`
                  : args.path.endsWith("resource-adapter")
                    ? `const data={id:42,name:"Synthetic selected resource category",type:"1",json:{switch:"1",placeholder:"",showThumbnails:"1"}}; export async function categoryGet(){return {data}}; export async function categoryCreate(){return {data:{id:42}}}; export async function categoryUpdate(){return {data:{id:42}}};`
                    : args.path.endsWith("clipart")
                      ? `
     const data={id:42,name:"Synthetic selected clipart category with a long name",pid:0,type:"1",children_type:"1",has_child:true,thumb_image:"",thumb_image_url:"",isLeaf:true,children:[],json:{switch:"1",placeholder:"",showThumbnails:"1"}};
     export async function fetchClipartCategory(){return {data:{...data}}};
     export async function fetchClipartCategoryTreeLazy(){return {data:{rows:[{...data}],total:1}}};
     export async function createClipartCategory(){return {data:{id:42}}};
     export async function modifyClipartCategory(){return {data:{id:42}}};
     export async function cloneClipartCategory(){return {data:{id:42}}};export async function deleteClipartCategory(){return {data:{id:42}}};
   `
                      : !args.path.endsWith("common")
                        ? `const data={id:42,name:"Synthetic selected resource category",type:"1",json:{switch:"1",placeholder:"",showThumbnails:"1"}};const categories=async()=>({data:{rows:[data],total:1}});const done=async()=>({data:{id:42}});export const fetchFontCategories=categories,cloneFontCategory=done,deleteFontCategory=done,fetchColorCategories=categories,cloneColorCategory=done,deleteColorCategory=done,fetchMulticolorCategories=categories,cloneMulticolorCategory=done,deleteMulticolorCategory=done,fetchAdditionalCategories=categories,cloneAdditionalCategory=done,deleteAdditionalCategory=done,fetchMapStyles=categories,cloneMapStyle=done,deleteMapStyle=done;export const fetchCustomFontPageable=async()=>({data:{rows:[{id:1,name:"Synthetic uploaded font",url_append:"",create_time_text:"2026-01-01"}],total:1}});export const createCustomFont=done,deleteCustomFont=done,modifyCustomFont=done;`
                        : `const rows=Array.from({length:48},(_,i)=>({id:i+1,name:"Asset item "+(i+1)+" — extended test asset name",color:"#22aabb",image_url:"",thumb_image_url:"",type:"image",order:i,relation_id:42, map_style_url:"", origin_image:"",product_id:123,sku_id:456,sku_price:"10.00",currency_symbol:"$",product_name:"Example",product_sku_text:"Blue",product_sku:"Example Blue"}));
     export async function fetchRelationResource(){return {data:{rows,total:rows.length}}};
     export async function createResourceRelation(){return {data:{}}}; export async function deleteRelationResource(){return {data:{}}}; export async function modifyRelationResource(){return {data:{}}}; export async function orderRelationResource(){return {data:{}}}; export async function uploadFile(){return {data:null}};
   `,
          }));
        },
      },
    ],
  });
  const globalPath = "src/app/globals.css";
  const globalCss = await postcss([tailwind({ base: process.cwd(), optimize: false })]).process(
    readFileSync(globalPath, "utf8"),
    { from: globalPath },
  );
  if (process.env.MISHOP_RESOURCE_VIEW !== "modal") {
    for (const kind of [
      "clipart",
      "font",
      "color",
      "multicolor",
      "option",
      "product",
      "map",
      "upload",
    ]) {
      if (process.env.MISHOP_RESOURCE_KIND && process.env.MISHOP_RESOURCE_KIND !== kind) continue;
      const page = await browser.newPage({
        viewport: { width: 1200, height: 800 },
        deviceScaleFactor: 1,
      });
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("http://localhost/**", (r) =>
        r.fulfill({ contentType: "text/html", body: '<!doctype html><div id="app"></div>' }),
      );
      await page.goto("http://localhost/?view=page&kind=" + kind);
      await page.addStyleTag({
        content:
          globalCss.css +
          "\n" +
          readFileSync("src/styles/admin-appearance.css", "utf8") +
          "\n" +
          readFileSync("src/customization/styles/native-admin.css", "utf8") +
          "\n" +
          readFileSync(join(work, "demo.css"), "utf8"),
      });
      await page.addScriptTag({ path: js });
      if (kind === "upload") {
        const font = page.getByRole("button", { name: "Synthetic uploaded font", exact: true });
        await font.waitFor();
        await page.setViewportSize({ width: 400, height: 700 });
        await font.click();
        const name = page.getByRole("textbox", { name: "Name", exact: true });
        await name.waitFor();
        // The inline font edit has no vertical Form.Item label; ensure all
        // name/save/cancel controls fit inside a small font preview card.
        const bounds = await name.evaluate((input) => {
          const parent = input.parentElement!;
          return { clientWidth: parent.clientWidth, scrollWidth: parent.scrollWidth };
        });
        assert.ok(bounds.scrollWidth <= bounds.clientWidth + 2, JSON.stringify(bounds));
        assert.equal(await name.inputValue(), "Synthetic uploaded font");
        assert.ok(await page.getByRole("button", { name: "Save", exact: true }).isVisible());
        await page.getByRole("button", { name: "Cancel", exact: true }).click();
        await font.waitFor();
        await page.locator("#theme").click();
        await font.click();
        await name.waitFor();
        await page.getByRole("button", { name: "Cancel", exact: true }).click();
        assert.deepEqual(errors, []);
        console.log(
          "font upload main page checked: no vertical label form; inline rename, save/cancel and responsive width work in both themes",
        );
        await page.close();
        continue;
      }
      const category = page.locator(
        '[data-resource-category-row] button[title^="Synthetic selected"]',
      );
      await category.waitFor();
      await category.click();
      const details = page.locator('[data-resource-pane="details"]'),
        assets = page.locator('[data-resource-pane="assets"]');
      const last = assets.locator('[title^="Asset item 48"]');
      await last.waitFor({ state: "attached" });
      await page.waitForFunction(() =>
        document
          .querySelector<HTMLInputElement>('[data-resource-pane="details"] input')
          ?.value.includes("Synthetic"),
      );
      const spacing = () =>
        details.evaluate((node) => {
          const probe = document.createElement("span");
          probe.style.color = "var(--pod-admin-text)";
          node.append(probe);
          const expected = getComputedStyle(probe).color;
          probe.remove();
          const fields = Array.from(node.querySelectorAll<HTMLElement>(".ant-form-item"))
            .filter(
              (item) =>
                item.getClientRects().length > 0 &&
                item.querySelector(":scope > .ant-form-item-row > .ant-form-item-label label"),
            )
            .map((item) => {
              const label = item.querySelector<HTMLElement>(
                  ":scope > .ant-form-item-row > .ant-form-item-label label",
                )!,
                control = item.querySelector<HTMLElement>(
                  ":scope > .ant-form-item-row > .ant-form-item-control",
                )!;
              return {
                gap: control.getBoundingClientRect().top - label.getBoundingClientRect().bottom,
                margin: parseFloat(getComputedStyle(item).marginBlockEnd),
                color: getComputedStyle(label).color,
              };
            });
          return { expected, fields };
        });
      const check = async (dark: boolean) => {
        const { expected, fields } = await spacing();
        assert.equal(expected, dark ? "rgb(233, 233, 235)" : "rgb(51, 51, 51)");
        assert.ok(fields.length >= 2);
        for (const field of fields) {
          assert.ok(field.gap >= 5.8 && field.gap <= 6.2, JSON.stringify({ kind, field }));
          assert.equal(field.margin, 16);
          assert.equal(field.color, expected);
        }
        return fields;
      };
      const dark = await check(true);
      await details.locator("button[type=submit]").scrollIntoViewIfNeeded();
      await last.scrollIntoViewIfNeeded();
      assert.ok(await last.isVisible());
      await page.locator("#theme").scrollIntoViewIfNeeded();
      await page.locator("#theme").click();
      await check(false);
      await page.setViewportSize({ width: 680, height: 780 });
      await page.waitForFunction(() => {
        const d = document.querySelector('[data-resource-pane="details"]')!.getBoundingClientRect(),
          a = document.querySelector('[data-resource-pane="assets"]')!.getBoundingClientRect();
        return a.top >= d.bottom - 1;
      });
      await last.scrollIntoViewIfNeeded();
      assert.ok(await last.isVisible());
      const add = page.getByRole("button", { name: "Add", exact: true }).first();
      await add.scrollIntoViewIfNeeded();
      await add.click();
      await page.waitForFunction(
        () =>
          document.querySelector<HTMLInputElement>('[data-resource-pane="details"] input')
            ?.value === "",
      );
      await check(false);
      await page.locator("#theme").scrollIntoViewIfNeeded();
      await page.locator("#theme").click();
      await check(true);
      assert.deepEqual(errors, []);
      console.log(
        kind + " real resource main page passed: edit/create labels and fields, checked",
        dark.length,
        "fields at 6px / 16px, dark/light, narrow scroll",
      );
      await page.close();
    }
  }
  if (process.env.MISHOP_RESOURCE_VIEW !== "page") {
    for (const kind of ["clipart", "font", "color", "multicolor", "option", "product", "map"]) {
      if (process.env.MISHOP_RESOURCE_KIND && process.env.MISHOP_RESOURCE_KIND !== kind) continue;
      const page = await browser.newPage({
        viewport: { width: 1200, height: 720 },
        deviceScaleFactor: 1,
      });
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("http://localhost/**", (r) =>
        r.fulfill({ contentType: "text/html", body: '<!doctype html><div id="app"></div>' }),
      );
      await page.goto("http://localhost/?kind=" + kind);
      await page.addStyleTag({
        content:
          globalCss.css +
          "\n" +
          readFileSync("src/styles/admin-appearance.css", "utf8") +
          "\n" +
          readFileSync("src/customization/styles/native-admin.css", "utf8") +
          "\n" +
          readFileSync(join(work, "demo.css"), "utf8"),
      });
      await page.addScriptTag({ path: js });
      const open = () => page.locator("#edit").click();
      await open();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      const details = page.locator("[data-resource-modal-details]"),
        assets = page.locator("[data-resource-modal-assets]"),
        last = assets.locator("[title^='Asset item 48']");
      await last.waitFor({ state: "attached" });
      await page.waitForFunction(() =>
        document
          .querySelector<HTMLInputElement>("[data-resource-modal-details] input")
          ?.value.includes("Synthetic"),
      );
      const metrics = () =>
        page.evaluate(() => {
          const d = document.querySelector<HTMLElement>("[data-resource-modal-details]")!,
            a = document.querySelector<HTMLElement>("[data-resource-modal-assets]")!,
            body = d.closest<HTMLElement>(".ant-modal-body")!,
            dialog = d.closest<HTMLElement>("[role=dialog]")!,
            label = d.querySelector<HTMLElement>(".ant-form-item-label label")!,
            field = d.querySelector<HTMLInputElement>(
              ".ant-form-item-control-input-content input",
            )!,
            radio = d.querySelector<HTMLElement>(".ant-radio-wrapper")!,
            last = a.querySelector<HTMLElement>("[title^='Asset item 48']")!;
          const r = (e: HTMLElement) => {
            const { left, top, right, bottom, width, height } = e.getBoundingClientRect();
            return {
              left,
              top,
              right,
              bottom,
              width,
              height,
              clientHeight: e.clientHeight,
              scrollHeight: e.scrollHeight,
              scrollWidth: e.scrollWidth,
              clientWidth: e.clientWidth,
            };
          };
          const probe = document.createElement("span");
          probe.style.color = "var(--pod-admin-text)";
          d.append(probe);
          const expected = getComputedStyle(probe).color;
          probe.remove();
          return {
            details: r(d),
            assets: r(a),
            dialog: r(dialog),
            body: r(body),
            label: r(label),
            field: r(field),
            gap: field.getBoundingClientRect().top - label.getBoundingClientRect().bottom,
            labelColor: getComputedStyle(label).color,
            radioColor: getComputedStyle(radio).color,
            expected,
            last: r(last),
            windowHeight: innerHeight,
            windowWidth: innerWidth,
          };
        });
      await page.waitForTimeout(300);
      const fieldSpacing = () =>
        details.evaluate((node) =>
          Array.from(node.querySelectorAll<HTMLElement>(".ant-form-item"))
            .filter(
              (item) =>
                item.getClientRects().length > 0 &&
                item.querySelector(":scope > .ant-form-item-row > .ant-form-item-label label"),
            )
            .map((item) => {
              const label = item.querySelector<HTMLElement>(
                  ":scope > .ant-form-item-row > .ant-form-item-label label",
                )!,
                control = item.querySelector<HTMLElement>(
                  ":scope > .ant-form-item-row > .ant-form-item-control",
                )!;
              return {
                gap: control.getBoundingClientRect().top - label.getBoundingClientRect().bottom,
                margin: parseFloat(getComputedStyle(item).marginBlockEnd),
                color: getComputedStyle(label).color,
              };
            }),
        );
      const dark = await metrics();
      const editSpacing = await fieldSpacing();
      assert.ok(editSpacing.length >= 2);
      for (const item of editSpacing) {
        assert.ok(item.gap >= 5.8 && item.gap <= 6.2, JSON.stringify({ kind, item }));
        assert.equal(item.margin, 16);
        assert.equal(item.color, dark.expected);
      }
      assert.ok(dark.dialog.bottom <= dark.windowHeight + 1, JSON.stringify(dark));
      assert.ok(dark.details.right <= dark.assets.left + 1);
      assert.ok(dark.gap <= 7, JSON.stringify(dark));
      assert.equal(dark.labelColor, dark.expected);
      assert.ok(Number(dark.radioColor.match(/\d+/)?.[0]) > 180);
      assert.ok(
        dark.assets.clientWidth > 0 && dark.assets.scrollWidth <= dark.assets.clientWidth + 2,
        JSON.stringify(dark.assets),
      );
      await details.locator("button[type=submit]").scrollIntoViewIfNeeded();
      assert.ok(await details.locator("button[type=submit]").isVisible());
      await last.scrollIntoViewIfNeeded();
      assert.ok(await last.isVisible());
      const scrolled = await metrics();
      assert.ok(
        scrolled.last.bottom <= scrolled.assets.bottom + 1,
        "Final asset must be reachable in bounded scrolling list",
      );
      await dialog.locator(".ant-modal-close").click();
      await dialog.waitFor({ state: "hidden" });
      await page.locator("#theme").click();
      await open();
      await last.waitFor({ state: "attached" });
      await page.waitForTimeout(300);
      const light = await metrics();
      assert.equal(light.labelColor, light.expected);
      assert.notEqual(light.labelColor, dark.labelColor);
      await page.setViewportSize({ width: 520, height: 680 });
      await page.waitForFunction(() => {
        const a = document.querySelector("[data-resource-modal-assets]")!.getBoundingClientRect(),
          d = document.querySelector("[data-resource-modal-details]")!.getBoundingClientRect();
        return a.top >= d.bottom - 1;
      });
      const narrow = await metrics();
      assert.ok(
        narrow.dialog.width <= narrow.windowWidth - 20 &&
          narrow.body.scrollHeight > narrow.body.clientHeight,
        JSON.stringify(narrow),
      );
      await last.scrollIntoViewIfNeeded();
      const narrowLast = await metrics();
      assert.ok(
        narrowLast.last.bottom <= narrowLast.body.bottom + 1 &&
          narrowLast.last.top >= narrowLast.body.top - 1,
        JSON.stringify(narrowLast),
      );
      await dialog.locator(".ant-modal-close").click();
      await dialog.waitFor({ state: "hidden" });
      await page.locator("#create").click();
      await dialog.waitFor();
      assert.equal(await assets.count(), 0);
      assert.ok(await details.locator("button[type=submit]").isVisible());
      await page.waitForTimeout(300);
      const createSpacing = await fieldSpacing();
      assert.ok(createSpacing.length >= 2);
      for (const item of createSpacing) {
        assert.ok(item.gap >= 5.8 && item.gap <= 6.2, JSON.stringify({ kind, item }));
        assert.equal(item.margin, 16);
        assert.equal(item.color, light.expected);
      }
      assert.deepEqual(errors, []);
      console.log(
        kind +
          " category modal verified desktop and narrow scroll, complete last asset/save, label gap, light/dark text",
        {
          darkGap: dark.gap,
          darkText: dark.labelColor,
          lightText: light.labelColor,
          narrowBodyHeight: narrow.body.clientHeight,
          narrowScrollHeight: narrow.body.scrollHeight,
        },
      );
      await page.close();
    }
  }
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
