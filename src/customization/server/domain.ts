import type { State, Row } from "./seed";
import { MIPOD_MARK, MIPOD_NAME } from "../brand.ts";
import { normalizeProductInput, productDetail, ProductValidationError } from "./product-bases.ts";
const categories: Record<string, string> = {
  custom_cli_part_category: "clipart_category",
  custom_color_category: "color_category",
  custom_multicolor_category: "multicolor_category",
  custom_font_category: "font_category",
  custom_material_category: "material_category",
  custom_additional_options: "additional_options",
  custom_additional_products: "additional_products",
  custom_map_styles: "map_styles",
};
const tables = new Set([
  "custom_template",
  "custom_activity",
  "custom_plan_image",
  "custom_resource_relation",
  "custom_font",
  "product",
  ...Object.keys(categories),
  "orders",
  "cart",
  "media",
]);
export function domainCollections(table: string): readonly string[] {
  if (table === "custom_activity")
    return [
      "custom_activity",
      "product",
      "custom_template",
      "custom_resource_relation",
      ...Object.keys(categories),
    ];
  if (table === "custom_template")
    return [
      "custom_template",
      "custom_activity",
      "custom_resource_relation",
      ...Object.keys(categories),
    ];
  if (table === "product")
    return [
      "product",
      "custom_activity",
      "custom_template",
      "custom_resource_relation",
      ...Object.keys(categories),
    ];
  if (table === "custom_plan_image") return ["custom_plan_image", "media"];
  if (categories[table]) return [table, "custom_resource_relation", "custom_template"];
  if (table === "custom_resource_relation") return [table, ...Object.keys(categories)];
  if (tables.has(table)) return [table];
  return [];
}
export class DomainError extends Error {}
export function rows(state: State, table: string) {
  if (!tables.has(table)) throw new DomainError("未知资源");
  return (state.records[table] ??= []);
}
const now = () => Math.floor(Date.now() / 1000);
const date = () => new Date().toISOString().slice(0, 19).replace("T", " ");
const idOf = (v: unknown) => Number(v);
const found = (list: Row[], id: unknown) => list.find((r) => r.id === idOf(id));
function discardLegacyArtworkCategory(row: Row) {
  delete row.category_id;
  delete row.categoryId;
  return row;
}
const required = (v: unknown, label: string) => {
  if (typeof v !== "string" || !v.trim()) throw new DomainError(label + "不能为空");
  return v.trim().slice(0, 200);
};
const array = (v: unknown): Row[] => (Array.isArray(v) ? v : []);
const safe = (v: Row): Row =>
  Object.fromEntries(
    Object.entries(v).filter(
      ([k]) =>
        ![
          "__proto__",
          "constructor",
          "prototype",
          "id",
          "createtime",
          "updatetime",
          "published_config",
        ].includes(k),
    ),
  );
export function page(list: Row[], p: Row) {
  const term = String(p.name || p.title || p.keyword || "")
    .trim()
    .toLowerCase();
  let filtered = list.filter(
    (r) =>
      !term ||
      String(r.name || r.title || "")
        .toLowerCase()
        .includes(term),
  );
  for (const key of ["status", "pid", "type", "relation_id", "update"]) {
    if (p[key] !== undefined && p[key] !== null && p[key] !== "" && p[key] !== "all")
      filtered = filtered.filter((r) => String(r[key] ?? 0) === String(p[key]));
  }
  // Campaign publication sync and pagination are scoped to the selected
  // design using the template_id filter.
  if (p.template_id !== undefined && p.template_id !== null && p.template_id !== "") {
    const templateId = Number(p.template_id);
    filtered = filtered.filter((r) =>
      array(r.products).some((product) =>
        array(product.print).some((print) => Number(print.template_id) === templateId),
      ),
    );
  }
  const order = ["id", "name", "title", "createtime", "updatetime", "order", "price"].includes(
    p.orderBy,
  )
    ? p.orderBy
    : "id";
  if (order === "order")
    filtered = filtered.slice().sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
  else
    filtered = filtered.slice().sort((a, b) => {
      const x = a[order],
        y = b[order];
      return (
        (typeof x === "number" && typeof y === "number"
          ? x - y
          : String(x ?? "").localeCompare(String(y ?? ""))) * (p.orderType === "asc" ? 1 : -1)
      );
    });
  const total = filtered.length;
  const limit = Math.min(500, Math.max(1, Number(p.limit) || 500));
  const current = Math.max(1, Number(p.page) || 1);
  return { rows: filtered.slice((current - 1) * limit, current * limit), total };
}
function verifyArtwork(row: Row) {
  const width = Number(row.width),
    height = Number(row.high);
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 100 ||
    height < 100 ||
    width > 12000 ||
    height > 12000
  )
    throw new DomainError("设计尺寸必须为100–12000像素整数");
  const templates = array(row.templates);
  if (!templates.length || templates.length > 100) throw new DomainError("至少需要一个设计模板");
  const tids = new Set<number>();
  for (const t of templates) {
    const tid = Number(t.tid || t.id);
    if (!Number.isSafeInteger(tid) || tid <= 0 || tids.has(tid) || !Array.isArray(t.layers))
      throw new DomainError("模板标识或图层列表无效");
    tids.add(tid);
    const layers = array(t.layers);
    if (layers.length > 500) throw new DomainError("每个模板最多500个图层");
    const ids = new Set<number>();
    for (const l of layers) {
      const id = Number(l.layer_id || l.id);
      if (
        !Number.isSafeInteger(id) ||
        id <= 0 ||
        ids.has(id) ||
        ![
          "text",
          "image",
          "paragraph",
          "color",
          "group",
          "option",
          "product",
          "music",
          "calendar",
          "neon",
        ].includes(l.type)
      )
        throw new DomainError("图层标识或类型无效");
      ids.add(id);
    }
    for (const l of layers) {
      let parent = Number(l.pid || 0);
      const seen = new Set([Number(l.layer_id || l.id)]);
      while (parent) {
        if (seen.has(parent) || !ids.has(parent)) throw new DomainError("图层父子关系无效");
        seen.add(parent);
        const p = layers.find((v) => Number(v.layer_id || v.id) === parent);
        parent = Number(p?.pid || 0);
      }
    }
  }
  row.width = width;
  row.high = height;
}
function tree(list: Row[], pid = 0, path = new Set<number>()): Row[] {
  return list
    .filter((r) => Number(r.pid || 0) === pid && !path.has(r.id))
    .map((r) => {
      const next = new Set(path);
      next.add(r.id);
      const children = tree(list, r.id, next);
      return {
        ...r,
        children,
        isLeaf: !children.length,
        has_child: !!children.length,
      };
    });
}
export function resourcePool(state: State, artwork: Row): Row[] {
  const ids = new Set<number>();
  const collect = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    for (const [key, v] of Object.entries(value)) {
      if (
        ["valueCategoryId", "styleCategoryId", "clipartCategoryId", "fontCategory"].includes(key) &&
        Number(v) > 0
      )
        ids.add(Number(v));
      if (
        [
          "materialSelectCategory",
          "fontSelectCategory",
          "colorSelectCategory",
          "multicolorSelectCategory",
          "category",
        ].includes(key) &&
        typeof v === "object" &&
        v &&
        "value" in v &&
        Number(v.value) > 0
      )
        ids.add(Number(v.value));
      if (typeof v === "object") collect(v);
    }
  };
  for (const template of array(artwork.templates))
    for (const layer of array(template.layers)) collect(layer.property);
  const result = new Map<number, Row>();
  const cliparts = rows(state, "custom_cli_part_category");
  const addTree = (id: number) => {
    if (result.has(id)) return;
    const row = found(cliparts, id);
    if (!row) return;
    result.set(id, decorate(state, "custom_cli_part_category", row));
    for (const child of cliparts.filter((r) => Number(r.pid) === id)) addTree(child.id);
  };
  for (const id of ids) {
    for (const table of Object.keys(categories)) {
      const row = found(rows(state, table), id);
      if (row) {
        if (table === "custom_cli_part_category") addTree(id);
        else result.set(id, decorate(state, table, row));
      }
    }
  }
  for (const old of array(artwork.clipart_categories))
    if (ids.has(Number(old.id)) && !result.has(old.id)) result.set(old.id, old);
  return [...result.values()];
}
function resourceAssetFields(row: Row) {
  const image_url = row.image_url || row.image || "";
  const thumbnail = row.thumb_image_url || row.thumb_image || "";
  // Fonts have a binary file URL, not an image. Never fall back to a
  // WOFF/TTF file as the thumbnail supplied to browser image elements.
  return {
    image_url,
    thumb_image_url:
      row.type === "font" ? (thumbnail !== image_url ? thumbnail : "") : thumbnail || image_url,
  };
}
function decorate(state: State, table: string, row: Row): Row {
  if (categories[table]) {
    const list = rows(state, "custom_resource_relation")
      .filter((r) => Number(r.relation_id) === row.id)
      .sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
      .map((r) => ({
        ...r,
        ...resourceAssetFields(r),
      }));
    const hasChild = rows(state, table).some((r) => Number(r.pid) === row.id);
    return {
      ...row,
      category_type: categories[table],
      list,
      children: [],
      isLeaf: !hasChild,
      has_child: hasChild,
      thumb_image_url: row.thumb_image_url || row.thumb_image || "",
      json: row.json || {},
    };
  }
  if (table === "custom_template")
    return discardLegacyArtworkCategory({
      ...row,
      templates: array(row.templates),
      clipart_categories: resourcePool(state, row),
    });
  if (table === "custom_activity") {
    const { published_config: _, ...record } = row;
    return campaign(state, record);
  }
  if (table === "custom_resource_relation")
    return {
      ...row,
      ...resourceAssetFields(row),
    };
  if (table === "custom_plan_image")
    return {
      ...row,
      image_url: row.image_url || row.image,
      create_time_text: row.create_time_text || row.createtime_text || date(),
      update_time_text: row.update_time_text || row.updatetime_text || date(),
    };
  return row;
}
function campaign(state: State, row: Row, publicOnly = false): Row {
  const products: Row[] = array(row.products)
    .map((p) => {
      const product = found(rows(state, "product"), p.product_id);
      if (!product) return null;
      if (publicOnly && product.status !== "1") return null;
      const detail = productDetail(product, row.id);
      const print = array(p.print)
        .map((t) => {
          const artwork = found(rows(state, "custom_template"), t.template_id);
          if (!artwork || (publicOnly && !artwork.publish)) return null;
          return {
            ...t,
            weight: t.weight || artwork.width,
            height: t.height || artwork.high,
            template_name: artwork.name,
            preview_image: artwork.preview_image,
            template_config: decorate(state, "custom_template", artwork),
            template_config_file: undefined,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
      return {
        ...p,
        print,
        ...detail,
        product_id: product.id,
        product_title: product.title,
        id: product.id,
        images: array(p.images).length ? p.images : detail.imageList,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  return {
    ...row,
    products,
    activity_model: products.flatMap((p) => p?.print.map((t: Row) => t.template_name) || []),
    activity_model_count: products.reduce((sum, p) => sum + (p?.print.length || 0), 0),
    product_id: products[0]?.product_id,
    fullurl: "/preview?id=" + row.id + "&preview=1",
    product_url: "/preview?id=" + row.id,
  };
}
function releaseCampaign(state: State, r: Row) {
  if (!array(r.products).length) throw new DomainError("请先关联商品");
  for (const product of array(r.products)) {
    if (!found(rows(state, "product"), product.product_id)) throw new DomainError("关联商品不存在");
    if (!array(product.print).length) throw new DomainError("请为每件商品关联至少一个设计");
    if (!array(product.images).length) throw new DomainError("请配置商品模型");
    if (
      !array(product.images).some(
        (image) =>
          array(image.config).some((layer) => layer.type === "print") ||
          array(image.layers).some((layer) => layer.type === "print"),
      )
    )
      throw new DomainError("请在模型中至少放置一个打印区域");
    for (const t of array(product.print)) {
      const artwork = found(rows(state, "custom_template"), t.template_id);
      if (!artwork || !array(artwork.templates).length) throw new DomainError("关联设计无效");
      artwork.publish = true;
    }
  }
  const snapshot = campaign(state, r, true);
  delete snapshot.published_config;
  r.published_config = snapshot;
  r.update = "1";
}
function storefrontCampaign(state: State, r: Row) {
  const snapshot = r.published_config as Row | undefined;
  if (!snapshot) return campaign(state, r, true);
  const products = array(snapshot.products).flatMap((p) => {
    const live = found(rows(state, "product"), p.product_id);
    return live?.status === "1"
      ? [{ ...p, ...productDetail(live, r.id), product_title: live.title }]
      : [];
  });
  return { ...snapshot, products, status: r.status };
}
const readActions = new Set([
  "getList",
  "getActivityList",
  "getTreeList",
  "getTreeResourceList",
  "getParentIds",
  "read",
  "indexRead",
  "getListAll",
  "getProductSkuList",
  "getShopConfig",
  "getGoogleFamilyList",
  "getGoogleFonts",
  "list",
  "preCheck",
  "recommended_music_list",
  "search_music_list",
  "importProgress",
  "transltion",
  "catalog",
  "getOrder",
]);
export const isRead = (action: string) => readActions.has(action);
export function domain(
  state: State,
  table: string,
  action: string,
  p: Row,
  admin = false,
): unknown {
  if (table === "common" && action === "getShopConfig")
    return {
      domain: "",
      shoplogo: MIPOD_MARK,
      shopname: MIPOD_NAME,
    };
  if (table === "custom_activity" && action === "preCheck")
    return { exceeded_limit: 0, jump_link: "" };
  if (table === "lang")
    return [
      { lang: "zh-cn", name: "简体中文" },
      { lang: "en", name: "English" },
    ];
  if (table === "custom" && action === "transltion")
    return {
      lang_back: "zh-cn",
      lang_font: "Arial",
      translate: {
        customize_price: "定制费用",
        this_field_is_required: "此项为必填项",
        preview: "预览",
        choose_another_image: "更换图片",
        choose_an_image: "选择图片",
        re_customize: "重新定制",
        ok: "确定",
        cancel: "取消",
        close_preview: "关闭预览",
        add_to_cart: "加入购物车",
        start_customize: "开始定制",
        customization: "个性化定制",
        unavailable: "暂不可用",
        show: "显示",
      },
    };
  if (table === "img_make" && action === "list")
    return ["grayscale", "mirror", "rotate90"].map((a, i) => ({
      id: a,
      name: ["黑白", "水平翻转", "旋转 90°"][i],
      status: 1,
      price: 0,
      action: a,
      typeCode: a,
      loadTime: 0,
    }));
  if (table === "custom_template" && action === "importProgress") return { status: "success" };
  if (table === "product" && action === "catalog")
    return rows(state, "custom_activity")
      .filter((r) => r.status === "1")
      .map((r) => {
        const campaign = storefrontCampaign(state, r);
        return {
          id: campaign.id,
          name: campaign.name,
          products: array(campaign.products)
            .filter((p) => array(p.print).length)
            .map((p) => ({
              product_id: p.product_id,
              product_title: p.product_title,
              detail: {
                price: p.detail.price,
                image: p.detail.image,
                content: p.detail.content,
              },
              images: array(p.images).map((i) => ({ image_url: i.image_url })),
              print: array(p.print).map((t) => ({ template_id: t.template_id })),
            })),
        };
      })
      .filter((r) => r.products.length);
  if (table === "custom_activity" && action === "indexRead") {
    const r = found(rows(state, table), p.id);
    if (!r || r.status !== "1") throw new DomainError("活动未发布或不存在");
    return storefrontCampaign(state, r);
  }
  const list = rows(state, table);
  if (action === "getTreeList") return tree(list.map((r) => decorate(state, table, r)));
  if (action === "getParentIds") {
    const ids: number[] = [];
    let r = found(list, p.id);
    while (r?.pid && !ids.includes(r.pid)) {
      ids.unshift(r.pid);
      r = found(list, r.pid);
    }
    return ids;
  }
  if (action === "getTreeResourceList") {
    const r = found(list, p.id);
    if (!r) return [];
    const decorated = list.map((v) => decorate(state, table, v));
    const result: Row[] = [];
    const seen = new Set<number>();
    const collect = (root: number) => {
      if (seen.has(root)) return;
      seen.add(root);
      const node = found(decorated, root);
      if (node) result.push(node);
      for (const child of decorated.filter((d) => Number(d.pid) === root)) collect(child.id);
    };
    collect(r.id);
    return result;
  }
  if (action === "getListAll") return list.map((r) => decorate(state, table, r));
  if (action === "getList" || action === "getActivityList" || action === "getProductSkuList") {
    const q =
      table === "custom_resource_relation" ? { ...p, orderBy: "order", orderType: "asc" } : p;
    const result = page(list, q);
    return {
      total: result.total,
      rows: result.rows.map((r) => {
        if (action === "getProductSkuList")
          return { ...r, sku_price: r.skuPrice || [], is_sku: r.is_sku || 0 };
        if (table === "custom_template") {
          const {
            templates: _unusedTemplates,
            clipart_categories: _unusedClipart_categories,
            img_pool: _unusedImg_pool,
            simple_templates: _unusedSimple_templates,
            ...summary
          } = r;
          return discardLegacyArtworkCategory(summary);
        }
        if (table === "custom_activity") {
          const products = array(r.products);
          const names = products.flatMap((p) =>
            array(p.print)
              .map(
                (t) =>
                  found(rows(state, "custom_template"), t.template_id)?.name || t.template_name,
              )
              .filter(Boolean),
          );
          const { published_config: _unusedPublished_config, products: _, ...summary } = r;
          return {
            ...summary,
            activity_model: names,
            activity_model_count: names.length,
            product_id: products[0]?.product_id,
            fullurl: "/preview?id=" + r.id + "&preview=1",
            product_url: "/preview?id=" + r.id,
          };
        }
        return decorate(state, table, r);
      }),
    };
  }
  if (action === "read") {
    const r = found(list, p.id);
    if (!r) throw new DomainError("记录不存在");
    if (table === "product") return productDetail(r);
    return decorate(state, table, r);
  }
  if (!admin) throw new DomainError("需要管理员权限");
  if (action === "create") {
    const data = safe(p);
    if (!["custom_resource_relation", "custom_plan_image"].includes(table))
      data[table === "product" ? "title" : "name"] = required(
        data[table === "product" ? "title" : "name"],
        table === "product" ? "商品名称" : "名称",
      );
    const id = state.nextId++;
    let r: Row = {
      ...data,
      id,
      createtime: now(),
      updatetime: now(),
      createtime_text: date(),
      updatetime_text: date(),
    };
    if (categories[table]) {
      r = { pid: 0, type: "1", ...r };
      r.pid = Number(r.pid || 0);
      if (r.pid && !found(list, r.pid)) throw new DomainError("上级分类不存在");
    }
    if (table === "custom_template") {
      r = {
        status: "0",
        publish: false,
        type: "1",
        style: "PNG-RGB",
        clipart_categories: [],
        templates: [],
        ...r,
      };
      discardLegacyArtworkCategory(r);
      verifyArtwork(r);
    }
    if (table === "custom_activity") r = { status: "0", update: "0", products: [], ...r };
    if (table === "product") {
      try {
        r = { ...r, ...normalizeProductInput(state, data, undefined, id) };
        delete r.variants;
        delete r.variantDimension;
        delete r.gallery;
      } catch (e) {
        if (e instanceof ProductValidationError) throw new DomainError(e.message);
        throw e;
      }
    }
    if (table === "custom_plan_image") {
      const m = rows(state, "media").find((m) => "/api/customization/media/" + m.key === r.image);
      r = {
        ...r,
        width: m?.width || 100,
        height: m?.height || 100,
        image_url: r.image,
      };
    }
    if (table === "custom_resource_relation") {
      r.relation_id = Number(r.relation_id);
      if (!Object.keys(categories).some((t) => found(rows(state, t), r.relation_id)))
        throw new DomainError("资源分类不存在");
      r = {
        name: "",
        order: list.filter((x) => Number(x.relation_id) === r.relation_id).length + 1,
        ...r,
      };
    }
    if (table === "custom_font")
      r = {
        ...r,
        url_append: r.url,
        thumbnail: "",
        thumbnail_url: "",
        create_time_text: date(),
      };
    list.push(r);
    return decorate(state, table, r);
  }
  if (action === "order") {
    const ids = String(p.ids || "")
      .split(",")
      .map(Number);
    ids.forEach((id, i) => {
      const r = found(list, id);
      if (r) r.order = i + 1;
    });
    return true;
  }
  const r = found(list, p.id);
  if (!r) throw new DomainError("记录不存在");
  if (action === "update") {
    const data = safe(p);
    if (categories[table]) {
      if (data.pid !== undefined) {
        let parent = found(list, data.pid);
        const visited = new Set<number>([r.id]);
        while (parent) {
          if (visited.has(parent.id)) throw new DomainError("分类不能成为自己的子级");
          visited.add(parent.id);
          parent = found(list, parent.pid);
        }
      }
    }
    if (table === "custom_template") {
      discardLegacyArtworkCategory(data);
      verifyArtwork({ ...r, ...data });
      discardLegacyArtworkCategory(r);
    }
    if (table === "product") {
      try {
        Object.assign(data, normalizeProductInput(state, data, r, r.id));
        delete data.variants;
        delete data.variantDimension;
        delete data.gallery;
      } catch (e) {
        if (e instanceof ProductValidationError) throw new DomainError(e.message);
        throw e;
      }
    }
    Object.assign(r, data, { updatetime: now(), updatetime_text: date() });
    if (table === "custom_activity") r.update = "0";
    if (table === "custom_template")
      for (const c of rows(state, "custom_activity"))
        if (array(c.products).some((p) => array(p.print).some((t) => t.template_id === r.id)))
          c.update = "0";
    return decorate(state, table, r);
  }
  if (action === "delete") {
    if (list.some((v) => v.pid === r.id)) throw new DomainError("请先删除子分类");
    if (
      table === "custom_template" &&
      rows(state, "custom_activity").some((v) =>
        array(v.products).some((p) => array(p.print).some((t) => t.template_id === r.id)),
      )
    )
      throw new DomainError("设计仍被营销活动使用");
    if (
      table === "product" &&
      rows(state, "custom_activity").some((v) =>
        array(v.products).some((p) => p.product_id === r.id),
      )
    )
      throw new DomainError("商品仍被营销活动使用");
    list.splice(list.indexOf(r), 1);
    return true;
  }
  if (action === "clone") {
    const copy: Row = {
      ...structuredClone(r),
      id: state.nextId++,
      name: String(r.name || r.title) + " 副本",
      createtime: now(),
      updatetime: now(),
      updatetime_text: date(),
    };
    if (table === "custom_template") {
      discardLegacyArtworkCategory(copy);
      Object.assign(copy, { publish: false, status: "0" });
    }
    if (table === "custom_activity") {
      Object.assign(copy, { status: "0", update: "0" });
      delete copy.published_config;
    }
    list.push(copy);
    if (categories[table])
      for (const v of rows(state, "custom_resource_relation").filter((v) => v.relation_id === r.id))
        rows(state, "custom_resource_relation").push({
          ...structuredClone(v),
          id: state.nextId++,
          relation_id: copy.id,
        });
    return decorate(state, table, copy);
  }
  if (action === "updateStatus") {
    if (table === "orders") {
      const next =
        r.status === "pending_review" ? "ready" : r.status === "ready" ? "completed" : null;
      if (p.status !== next) throw new DomainError("无效的订单状态");
      r.status = next;
    } else {
      if (table === "custom_activity" && String(p.status) === "1" && !r.published_config)
        releaseCampaign(state, r);
      r.status = String(p.status) === "1" ? "1" : "0";
    }
    return true;
  }
  if (action === "updateActivity") {
    releaseCampaign(state, r);
    return true;
  }
  throw new DomainError("暂不支持此操作");
}
