# POD 发布设计文件接入商城（原生预览）

> 历史架构记录，已停止使用。MiShop 现采用单项目内置商品定制；以下跨项目配置、插件安装与演示流程不再适用。当前配置见 [内置商品定制](native-customization.md) 和根目录 `.env.local.example`。

此流程是**本地、显式、可重复的文件桥接**：不需要跨站登录，不会调用外部商品服务，不会重写 POD 设计或活动，不会创建商城商品、订单或改动数据库。商城使用原有登录、商品和 SKU；插件目录只将已存在的商城商品/SKU 绑定至一个已发布的 POD 商品设计。目录配置默认关闭；先使用预览模式。

## 1. 无真实商品的预检

仓库包含 [合成演示配置](examples/pod-campaign-text.json)，它使用虚构 POD 编号，不代表真实商品，画布有醒目的演示标志。名字文字、包装选项和静态色块由商城原生表单和 SVG 预览。请在独立测试目录和测试商品上使用，不要开启真实交易：

```sh
pnpm exec vpx scripts/create-pod-catalog.ts \
  --campaign-file docs/examples/pod-campaign-text.json \
  --product-id 1 --sku-id 1 --pod-product-id 900002
```

上面的商城商品/SKU 1 是**示例占位编号**，仅用于无数据库的预检，不会自动查询或绑定真实商品。若确认测试环境中存在需要设置的测试商品与 SKU，才替换为它们的实际编号，使用 `--apply --out /绝对路径/新的-pod-catalog.json` 写入新文件。已有输出文件不会被覆盖。

## 2. 从实际已发布的 POD 活动获得 DTO

在有权访问的 POD 环境中，使用其已发布的 V1 storefront API。只导出用户明确选择的已发布活动（下例为本机循环回路地址和示例活动 ID，不会请求外部网站）：

```sh
curl --fail --silent --show-error \
  'http://127.0.0.1:3101/api/v1/storefront/campaigns/123' \
  --output /tmp/my-published-pod-campaign.json
```

桥接器同时接受接口的 `{ "ok": true, "data": ... }` 响应及直接的 CampaignDetail JSON。选取响应中的 `products[].productId` 作为 POD 商品编号，并明确指定对应的商城商品与商城 SKU。没有权限、未发布或接口不可用时停止，不读取草稿、不会尝试其他认证或外部来源。

```sh
pnpm exec vpx scripts/create-pod-catalog.ts \
  --campaign-file /tmp/my-published-pod-campaign.json \
  --product-id 101 --sku-id 201 --pod-product-id 301
```

以上编号同样仅为示例。默认预检不会写文件。通过后才使用 `--apply --out /绝对路径/新的-pod-catalog.json` 保存。保存的目录只包含出自发布快照的配置与用户明确绑定的编号，商城服务端从可信目录重新生成设计版本哈希、验证输入、生成显示文字和不可变定制快照；不采信浏览器提交的价格、图片、字段标签或生产配置。

## 3. 可选：明确授权的本地位图资源

当前图片设计仅支持预览，不开放交易；未同步的必要图片会使投影失败，不能将缺失图片误当作完整打印设计。桥接器不下载任何 URL。先由有权使用图片的操作者准备本地 PNG/JPEG/WebP 文件（例如从自己的 POD 媒体库导出的文件）。将允许使用的文件集中放在专用目录，编写 JSON 清单：

```json
{
  "/api/media/your-pod-media-id": "design-image.png",
  "/api/media/another-pod-media-id": "decorations/frame.webp"
}
```

清单键必须是 DTO 中完全相同的资源引用；值只能是指定授权目录内部的相对文件。支持 PNG/JPEG/WebP 静态位图，SVG、动画、非法路径及超限文件会被拒绝。图片头与尺寸检查不是完整渲染解码或印刷验收。

```sh
# 仅预检（不创建任何文件）
pnpm exec vpx scripts/import-pod-assets.ts \
  --manifest /tmp/pod-assets.json --root /绝对路径/authorized-assets

# 仅在明确授权后执行；输出映射文件必须不存在
pnpm exec vpx scripts/import-pod-assets.ts \
  --manifest /tmp/pod-assets.json --root /绝对路径/authorized-assets \
  --apply --out /tmp/pod-local-asset-map.json
```

文件按 SHA-256 内容哈希保存至商城 `public/pod-plugin-assets/`，相同内容复用；已有不同内容的文件、符号链接逃逸及路径穿越均拒绝，不覆盖。单个文件限 20MB，单次清单限 100 个文件且总计 100MB，每张图限 4,000 万像素。得到的映射传入前面的目录桥接：

```sh
pnpm exec vpx scripts/create-pod-catalog.ts \
  --campaign-file /tmp/my-published-pod-campaign.json \
  --product-id 101 --sku-id 201 --pod-product-id 301 \
  --assets /tmp/pod-local-asset-map.json
```

不要直接将第三方 URL、凭据、源服务连接信息或未授权素材放入商城公开目录。

## 4. 启动预览及当前边界

为开发环境配置目录文件绝对路径并启用预览。以下环境变量仅适用于迁移 025 之前的兼容模式（`MISHOP_PLUGIN_REGISTRY_READY=false`）。运行迁移并配置 `MISHOP_PLUGIN_REGISTRY_READY=true` 后，由店主在 `/admin/plugins` 安装插件并启用预览；环境变量不再绕过店主的插件生命周期。请参阅 [插件管理说明](pod-plugin.md)：

```sh
MISHOP_PLUGIN_REGISTRY_READY=false
MISHOP_POD_ENABLED=true
MISHOP_POD_CHECKOUT_ENABLED=false
MISHOP_POD_CATALOG_FILE=/绝对路径/新的-pod-catalog.json
```

按现有商城方式启动开发服务；使用实际测试商品打开商城商品页的定制入口。合成 DTO 不需要连接原 POD 服务。插件禁用时不会读取此目录或影响普通商品。以上环境变量只是配置示例，不能用于未经确认的生产部署。

**已支持的安全子集**：一个已发布商品的一个或多个单模板打印设计；基础单行文字（原点和绘制层级保留）、静态色块、无加价单选项。已同步授权位图可以预览，但仍禁止图片设计进入交易。整个设计投影、字段校验以及版本哈希在服务端生成。

**明确暂不支持**：多模板切换、复杂条件联动、额外收费、SKU 关联不同设计、上传照片、图片共享、透视/复杂遮罩/变形、定制字体等。遇到这些情况整个配置预检失败，而不是删除不支持的图层、创建残缺定制订单或宣称已经生成打印文件。特别是此前导入的 TeeInblue 多模板人物/宠物商品含有复杂分组剪贴画、条件和字体，不能直接作为这一初始商城交易子集。应该逐步抽取完整的 POD 渲染与生产模块，再开放上述功能。

正式打印文件、生产授权及履约能力仍需单独验证，合成演示不应进入真实结算。
