import type { RowDataPacket } from "mysql2";

/** Dynamic legacy collections inherit the database driver's column type; specific input validation remains in domain services. */
export type Row = Record<string, RowDataPacket[string]>;
export type State = { nextId: number; records: Record<string, Row[]> };

export function createSeed(): State {
  const now = Math.floor(Date.now() / 1000);
  const timestamp = new Date(now * 1000).toISOString().slice(0, 19).replace("T", " ");
  const categories = [{ id: 1, name: "示例设计", pid: 0, createtime: now, children: [] }];
  const items = [
    {
      id: 2,
      title: "示例 · 定制马克杯",
      image: "/pod-demo/mug.svg",
      price: "39.00",
      width: 500,
      height: 400,
      text: "HELLO",
      artId: 4,
    },
    {
      id: 3,
      title: "示例 · 定制 T 恤",
      image: "/pod-demo/shirt.svg",
      price: "69.00",
      width: 500,
      height: 500,
      text: "YOUR NAME",
      artId: 5,
    },
  ];
  const products = items.map((item) => ({
    id: item.id,
    title: item.title,
    image: item.image,
    image_url: item.image,
    images: [item.image],
    images_arr: [item.image],
    images_cdn_arr: [item.image],
    price: item.price,
    original_price: item.price,
    status: "1",
    status_text: "已启用",
    stock: 100,
    stock_text: 100,
    is_sku: 0,
    category_ids: "",
    category_name: "测试商品",
    type: "normal",
    type_text: "自定义商品",
    createtime: now,
    updatetime: now,
    updatetime_text: timestamp,
    content: "用于验证 POD 定制流程的测试商品，不进行真实交易。",
    skuList: [],
    skuPrice: [
      {
        id: item.id * 100,
        product_id: item.id,
        product_sku_ids: "",
        product_sku_text: [],
        image: item.image,
        image_url: item.image,
        price: item.price,
        original_price: item.price,
        stock: 100,
        status: "1",
        sn: "DEMO-" + item.id,
      },
    ],
  }));
  const artworks = items.map((item) => ({
    id: item.artId,
    name: item.title.replace("定制", "文字设计 "),
    preview_image:
      item.image.replace(".svg", "").replace("/pod-demo/", "/pod-demo/design-") + ".svg",
    thumb_image: item.image.replace(".svg", "").replace("/pod-demo/", "/pod-demo/design-") + ".svg",
    status: "1",
    publish: true,
    type: "1",
    update: false,
    width: item.width,
    high: item.height,
    category_id: 1,
    style: "PNG-RGB",
    clipart_categories: [],
    plan_config: { type: 1, title: "个性化文字", placeholder: "输入您的文字" },
    templates: [
      {
        id: 1,
        tid: 1,
        name: "默认模板",
        sort: 1,
        layers: [
          {
            id: 1,
            layer_id: 1,
            title: "自定义文字",
            type: "text",
            pid: 0,
            index_layer: 1,
            index_preview: 1,
            visible: true,
            selectable: true,
            property: {
              base_text: { text: item.text, option: 1 },
              individuation_text: {
                option: 1,
                inputType: 1,
                inputParse: 1,
                title: "输入文字",
                placeholder: "请输入文字",
                layerToggleOn: false,
                layerDefaultEnable: true,
                colorOption: 2,
              },
            },
            tools: {
              width: 300,
              height: 90,
              top: item.height / 2,
              left: item.width / 2,
              angle: 0,
              originX: "center",
              originY: "center",
              fontSize: 60,
              fontFamily: "Arial",
              fontType: 1,
              fill: "#26344a",
              textAlign: "center",
              text: item.text,
            },
          },
        ],
      },
    ],
    createtime: now,
    updatetime: now,
  }));
  const campaigns = items.map((item, i) => ({
    id: 6 + i,
    name: item.title + "活动",
    status: "1",
    update: "1",
    createtime: now,
    updatetime: now,
    createtime_text: timestamp,
    updatetime_text: timestamp,
    has_preview_btn: 1,
    open_by_drawer: 1,
    thumbnail_preview_enabled: 1,
    preview_image_quality: 0.8,
    available_products_title: "可定制商品",
    products: [
      {
        product_id: item.id,
        product_title: item.title,
        images: [
          {
            id: item.id,
            image: item.image,
            image_url: item.image,
            config: [
              {
                id: 1,
                name: "打印区域",
                sort: "1",
                type: "print",
                json: {
                  left: i === 0 ? 260 : 320,
                  top: i === 0 ? 315 : 310,
                  width: i === 0 ? 230 : 160,
                  height: i === 0 ? 184 : 160,
                  angle: 0,
                  scaleX: 1,
                  scaleY: 1,
                  opacity: 1,
                  artwork_id: item.artId,
                  src: "",
                  originX: "center",
                  originY: "center",
                },
              },
            ],
          },
        ],
        print: [
          {
            id: 1,
            print_id: 1,
            name: "正面",
            sort: 1,
            weight: item.width,
            height: item.height,
            template_id: item.artId,
            template_name: artworks[i].name,
            preview_image: item.image,
          },
        ],
      },
    ],
  }));
  const shirt = products.find((p) => p.id === 3)!;
  const sizeOptions = [
    {
      id: 21,
      name: "M",
      image: "",
      pid: 20,
      product_id: 3,
      weigh: 1,
      children: [],
    },
    {
      id: 22,
      name: "L",
      image: "",
      pid: 20,
      product_id: 3,
      weigh: 2,
      children: [],
    },
  ];
  Object.assign(shirt, {
    is_sku: 1,
    stock: 80,
    stock_text: 80,
    skuList: [
      {
        id: 20,
        name: "尺码",
        image: "",
        pid: 0,
        product_id: 3,
        weigh: 1,
        children: sizeOptions,
      },
    ],
    skuPrice: sizeOptions.map((size, i) => ({
      id: 301 + i,
      product_id: 3,
      product_sku_ids: String(size.id),
      product_sku_text: [size.name],
      image: shirt.image,
      image_url: shirt.image,
      price: i ? "79.00" : "69.00",
      original_price: i ? "79.00" : "69.00",
      stock: 40,
      status: "1",
      sn: "DEMO-SHIRT-" + size.name,
    })),
  });
  Object.assign(campaigns[1].products[0].images[0], { sku_ids: "301,302" });
  const shirtLayer = artworks[1].templates[0].layers[0];
  Object.assign(shirtLayer.property.individuation_text, {
    inputColorChangeOn: true,
    colorOption: 1,
    colorSelectCategory: { value: 8, valueDefault: 9 },
  });
  const photoArtwork = structuredClone(artworks[0]);
  Object.assign(photoArtwork, {
    id: 12,
    name: "示例 · 照片与文字组合设计",
    publish: false,
    status: "0",
    preview_image: "/pod-demo/photo.svg",
    thumb_image: "/pod-demo/photo.svg",
  });
  photoArtwork.templates[0].layers[0].tools.top = 335;
  photoArtwork.templates[0].layers.push({
    id: 2,
    layer_id: 2,
    title: "上传照片",
    type: "image",
    pid: 0,
    index_layer: 2,
    index_preview: 2,
    visible: true,
    selectable: true,
    url: "/pod-demo/photo.svg",
    property: {
      individuation_image: {
        option: 3,
        layerToggle: false,
        layerDefaultEnable: true,
      },
      imageUpload: {
        title: "上传照片",
        type: 2,
        requiredOn: false,
        minimumSize: { enabled: false },
      },
    },
    tools: {
      width: 175,
      height: 175,
      top: 60,
      left: 160,
      angle: 0,
      originX: "left",
      originY: "top",
    },
  } as unknown as typeof shirtLayer);
  artworks.push(photoArtwork);
  const clipartResources = [
    {
      id: 14,
      name: "星形",
      image: "/pod-shapes/6.svg",
      image_url: "/pod-shapes/6.svg",
    },
    {
      id: 15,
      name: "圆形",
      image: "/pod-shapes/1.svg",
      image_url: "/pod-shapes/1.svg",
    },
    {
      id: 16,
      name: "心形",
      image: "/pod-shapes/4.svg",
      image_url: "/pod-shapes/4.svg",
    },
  ].map((r, i) => ({
    ...r,
    type: "image",
    relation_id: 13,
    order: i + 1,
    width: "100",
    height: "100",
    thumb_image: r.image,
    thumb_image_url: r.image_url,
  }));
  return {
    nextId: 30,
    records: {
      custom_category: categories,
      product: products,
      custom_template: artworks,
      custom_activity: campaigns,
      custom_cli_part_category: [
        {
          id: 13,
          name: "示例图形剪贴画",
          pid: 0,
          type: "1",
          category_type: "clipart_category",
          json: { showThumbnails: "1", placeholder: "选图", switch: true },
        },
      ],
      custom_color_category: [
        {
          id: 8,
          name: "示例调色板",
          type: "1",
          category_type: "color_category",
          json: { showThumbnails: "1", placeholder: "选择颜色", switch: true },
        },
      ],
      custom_resource_relation: [
        ...clipartResources,
        {
          id: 9,
          name: "海军蓝",
          color: "#26344a",
          type: "color",
          relation_id: 8,
          order: 1,
        },
        {
          id: 10,
          name: "暖金色",
          color: "#c38a42",
          type: "color",
          relation_id: 8,
          order: 2,
        },
        {
          id: 11,
          name: "森林绿",
          color: "#305b48",
          type: "color",
          relation_id: 8,
          order: 3,
        },
      ],
    },
  };
}
