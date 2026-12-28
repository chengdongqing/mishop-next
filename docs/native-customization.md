# MiShop 内置商品定制

本项目直接包含原生设计编辑器、素材库、买家条件表单及 SVG 渲染引擎。设计与素材通过同一个 MiShop MySQL 连接存储；用户登录、权限、商品、SKU、价格、库存、购物车及订单仍由 MiShop 管理。没有第二个 Next.js 服务、跨应用 SSO、插件安装开关或本地 npm 压缩包依赖。

## 设计库 ZIP

在设计库的设计操作菜单中导出 ZIP。在目标商城的设计库中选择分类，再导入该 ZIP。导入以草稿保存，原有商品绑定和已发布状态由目标商城维护。向同一分类重复导入同一份 ZIP 会显示“已存在导入结果”。同名不同内容的资源会分别保存。

ZIP 包含设计配置、关联分类和选项、自定义字体，以及可读取和验证的设计库媒体。资源缺失、来源未获批准或超限时，界面会显示操作失败。包上限为 100 MiB，单个资源上限为 20 MiB。请直接使用设计库导出的 ZIP；格式要求条目不压缩，并校验清单和资源的 SHA-256 摘要。

## 数据与入口

- `/admin/customization/customized-products`：关联当前商城商品和一个或多个设计，调整设计顺序并保存草稿；明确发布后，商品选购页面根据已发布设置直接展示定制字段，或从购买页面打开定制弹窗。保存草稿不会影响当前已发布快照；顾客始终使用冻结发布版本。撤回后回到草稿。新发布、商品下架、规格归属或属性版本变化会阻止继续使用无效旧配置，避免绕开必选定制。
- `/admin/customization/artworks`：设计库、全屏原生设计编辑器。其他原生素材管理页面由同组导航进入，使用 MiShop 当前语言、外观和权限。
- `/products/<productId>/buy?sku=<skuId>`：同域原生买家表单与实时样机；旧独立定制页面已删除；服务端重新验证配置、设计修订及已批准资源。未支持的字段、资源、设计特效不会被伪装成完整可交付印刷设计。
- 基线中的 素材存储：设计资源及二进制媒体表。
- 基线中的 商品绑定草稿：以 MiShop `products.id` 的规范有符号 `INT` 外键关联，事务锁定、草稿/已发布修订分离。
- 基线中的 商品定制展示：版本化规格映射、真实毫米尺寸及 DPI、样机图片和原生设计图层定位、锚点、角度、透明度和矩形裁剪，已批准图片摘要随发布存储，普通商品目录仍为唯一商品与 SKU 来源。
- 基线中的印刷任务与 PNG 证明：隔离印刷验证和正式订单人工出图共用生产图稿核心。

旧 SQLite 设计迁移使用 `docs/native-customization-migration.md`，先私有备份及只读预检，再明确确认摘要。只迁移设计、素材、引用媒体；旧 POD 商品、活动、订单、购物车不导入，不覆盖 MiShop 业务数据。旧 `docs/pod-plugin.md`、SSO、独立项目桥接文档是历史设计记录，不是当前安装指南。

## 购买及印刷的安全边界

购物车和订单统一要求 migration 024 后的定制字段与复合唯一索引；不再需要环境变量手工声明就绪。旧数据库须先完成迁移，字段缺失会拒绝读写。

正式商城可通过明确配置开放定制结算及真钱支付，配货管理员可为核验到账的订单请求并下载 PNG，随后人工加工与履约。见 [正式商城人工加工](./native-production-parity.md#正式商城人工加工)。

隔离印刷证明仅能在 `development/test` 且 `MISHOP_NATIVE_CHECKOUT_TEST=1`、独立的 `127.0.0.1` 非 3306 端口 `/mishop_test` 数据库、明确的 `/tmp/mishop-native-*/profile.json` 匹配印刷区域、独立渲染密钥及测试同域地址同时满足时运行；真实本地开发库另有下述模拟结算模式，永远不运行该印刷工人。已有订单的定制快照仍保存，不因旧插件 UI 移除而丢弃。

隔离回归文件：`scripts/test-native-customization-fixture.ts`、`scripts/test-native-customization-ui-browser.ts`、`scripts/test-native-product-binding-browser.ts`、`scripts/test-native-rich-fixture.ts`、`scripts/test-native-rich-preview-browser.ts`、`scripts/test-native-print-profile.ts`、`scripts/test-native-checkout-browser.ts`、`src/modules/customization/native-checkout-db.test.ts`。这些脚本要求隔离测试数据库或明确合成会话，禁止对真实商店数据使用。

在已安装本地 `mysql:latest` Docker 镜像、Chrome 和项目依赖的情况下，执行 `MISHOP_NATIVE_INTEGRATED_TEST=1 bash scripts/test-native-checkout-fixture.sh` 可自动创建并清理唯一的隔离测试服务。不会拉取镜像或启动真实商城。

## 旧营销活动功能对照（持续迁移）

已迁移：商城商品关联多个有序设计；模板、条件、原生文字/图片资源；针对主商品规格选择设计/固定模板；实体毫米尺寸和 DPI 配置；样机底图上传、多个设计层、平移/缩放/角度/透明度/矩形裁剪/锚点/层序；默认平铺或可选同域弹出表单和样机预览；配置草稿、明确发布、当前修订验证。

已补充：样机透视显示及预览导出质量、授权买家 PNG/JPEG/WebP 原图及服务器裁剪保留（042）、普通文字及已批准字体/颜色选择、模板/文字超额字符/选项定制附加费的服务器重新核价和订单冻结摘要。完全不支持的独立附加商品库存联动及复杂生产渲染仍拒绝；买家照片原图只能经授权订单独立下载。真实定制支付与履约仍关闭；不能将模拟成功等同真实交易上线。旧项目保留，不能在功能对照、备份和独立运行验证完成前删除。

2026-12-25：本机开发库 029/030 已在独立真实 MySQL/Chromium 通过后追加应用，事前私有备份并验证原 47 张表、3,478 行不变。唯一示例配置为已存在的零库存测试商品 #154 / SKU #103，关联已导入马克杯设计 #4（原设计 500×400 像素），**草稿**明确用测试物理尺寸约 42.333×33.867 mm @300 DPI，无样机、未发布、未产生订单或修改商品价格库存。实际商品印刷尺寸应由真实供货方确认。

See [native production parity and verified candidate](native-production-parity.md) for the experimental static renderer scope, measured raster/mockup evidence and unresolved design-specific requirements.

## Local checkout testing

`MISHOP_NATIVE_CHECKOUT_LOCAL=1` explicitly enables local checkout in `next dev` or a local `next start` build only when the database is loopback `/mishop` and `MISHOP_PAYMENT_SIMULATION_ENABLED=true`, with all real payment provider enable switches off. This never enables external payment or the real production print worker. Cross-site mutation requests are rejected. The existing disposable `/mishop_test` fixture is unchanged.

For a product, select the designs and SKU-specific mappings, configure physical print-region width and height in millimetres and 300–600 DPI for every selected design, save and publish the current revision. The local mode requires verified current publication, complete physical print regions and validated selection/assets; it cannot fall back to a temporary fixture profile. A logged-in buyer can then customize, add to cart, place an order using current trusted prices/stock, and use the explicitly simulated payment action in either local Next runtime. Every local native checkout line carries an immutable server-generated `localTest` marker. After verified canonical inputs, approved resources and ownership, only explicit known unsupported geometry/print-quality failures may be retained as a blocked print status for local business-flow testing; missing/changed/unapproved assets and unknown failures remain rejected. All marked lines are permanently barred from production printing and fulfillment, even with a future configuration change. A simulated receipt is never a genuine provider payment. An administrator with order read and fulfillment permission may explicitly generate and download verified local-test PNGs (TEST-prefixed filename, `testOnly` proof) only on same-origin loopback with both local flags still enabled and a matching simulated ledger. Only a known source-resolution shortfall may be exported for explicit manual quality review: PNG preserves physical output dimensions/DPI, proof records the warning, filename carries REVIEW. Authenticated native clipart/group placement may be materialized using the same verified relative-position algorithm for explicit operator review; unsupported image modes and invalid geometry remain blocked. Other blocked profiles remain ineligible; test files never authorize real production or fulfillment. Verified real orders can generate files from paid/packing through completed, without modifying order status. If Next does not reload environment changes automatically, restart the development server. Keep this option disabled for deployments.
