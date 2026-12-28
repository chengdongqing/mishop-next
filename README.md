<div align="center">

<img src="public/logo.png" alt="小米 Logo" width="64" height="64" />

# 小米商城

个人开发演示项目，非小米官方商城。基于 Next.js，包含商品个性化定制（POD）、设计编辑器和运营管理后台。

**Next.js 16 · React 19 · Ant Design 6 · TypeScript 6 · Vite+**

[English](./README.en.md) · [快速开始](#-快速开始) · [功能](#-功能一览) · [开发文档](#-开发文档)

<img src="readme/home.png" alt="新版商城首页" width="430" /> <img src="readme/buy.png" alt="新版商品购买页与规格选择" width="430" />

</div>

## ✨ 功能一览

小米商城是一个完整的全栈电商实践，涵盖消费者商城、可视化商品定制、运营管理与系统管理。既关注用户体验，也关注服务端架构、实时数据与安全边界。

### 🛍️ 商城与运营管理

- **商城业务**：首页导航及商品楼层可视化配置、商品分类、SPU/SKU、规格库存、闪购、新品首发、收藏、购物车、订单支付、售后退款、商品评价与视频管理。
- **运营后台**：商品、分类、客户、订单、评价、首发/闪购与首页内容管理；可视化统计图、访问行为、销售及订单趋势，结合 Socket.IO 实时更新。
- **视觉化配置**：首页首屏分类、顶部导航、快捷入口与商品楼层预览；草稿统一保存/取消、拖拽排序、双击原地编辑。商品图片与分组支持层级式拖拽排序。
- **系统管理**：管理员、可分配角色权限、操作审计、日志诊断与异常追踪（时间、状态、耗时、关联请求、已验证用户和连接 IP）；敏感信息脱敏，权限在服务端校验。

### 🎨 原生 POD 定制与设计编辑器

- **内置可视化设计工作台**：SVG/Canvas 图层编辑、文字与字体、图片/剪贴画、模板、分组、条件可见性、图层顺序、旋转/缩放、裁剪和定位；Zustand 与响应式表单联动。
- **高级图像处理**：WebGL（glfx）样机透视变换、叠加图层、实时效果图、买家图片上传与裁剪；Sharp、浏览器渲染实现图片生成与转换，支持 PNG/WebP 输出。
- **素材与设计包**：素材、字体、颜色、选项等资源管理；授权私有文件存储、设计 ZIP 导入/导出、商品链接导入、资源完整性校验与去重，便于跨环境迁移设计。
- **商品个性化**：每个 SKU 可关联设计与印刷区域，动态表单、必填/条件校验、定制附加费、真实规格/库存和订单冻结快照；后台可下载授权原图，并在满足条件时手动生成高清平面 PNG 用于人工加工（不等同自动印刷履约）。

### ⚡ 全栈技术与体验亮点

- **Next.js 混合渲染**：App Router、React Server Components、Server Actions、SSR/SSG/ISR；商品与内容更新驱动缓存失效，价格、库存及账户等动态数据独立校验。
- **React 19 深度使用**：React Compiler、Activity 保留列表状态，配合拦截路由恢复原滚动位置、分页及筛选；Suspense 区域骨架屏，减少整页闪烁和重复加载。
- **智能商品搜索**：Redis Search 索引、拼音、同义词、简繁转换、前缀/模糊匹配、纠错、相关度排序；分类、标签、库存、价格/销量/评分排序和分页，MySQL 为权威数据源，故障时明确降级。
- **Liquid Glass 风格**：统一前后台设计语言、半透明导航与胶囊交互、深浅色主题、实色浮层、响应式布局、Motion 动效和可访问键盘操作；不改变真实商品/设计的媒体色彩。
- **国际化与内容**：next-intl 支持简体中文、繁体中文、英语、阿拉伯语及 RTL；React Markdown 实现多语言协议、隐私政策、帮助中心的后台编辑、预览、发布与审计。
- **认证与通信**：Auth.js、邮箱验证码及密码、账号绑定、设备会话与找回密码、GitHub/Google OAuth 第三方登录、SMTP 邮件；微信/支付宝授权依赖相应资质和配置。Socket.IO、Redis、BullMQ 处理实时刷新、状态通知、订单超时和后台任务。
- **支付与 API**：微信 Native 与支付宝网站支付适配器、金额校验、回调验签、幂等账本及整单退款；独立本地模拟模式可测试交互，不是真实扣款。标准 `/api/v1` REST 接口供移动端使用，复用商城业务规则。

## 🧱 技术栈

| 层             | 技术与用途                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------- |
| 全栈应用       | Next.js 16、React 19、TypeScript 6、React Compiler、App Router、Server Actions                    |
| UI 与交互      | Ant Design 6、Tailwind CSS 4、Liquid Glass 风格、Motion 12、Heroicons、dnd-kit、ahooks、clsx      |
| 设计编辑与图像 | SVG、Canvas、WebGL/glfx、Zustand 5、Sharp、Playwright、fflate（ZIP）、可选 Google Fonts 与 Mapbox |
| 数据与搜索     | MySQL 8.4+、Drizzle ORM、Redis 8、Redis Search、ioredis、pinyin-pro、OpenCC、Zod 4、Decimal.js    |
| 内容与国际化   | React Markdown、next-intl、RTL、Day.js、自研 SVG 统计图表                                         |
| 认证与邮件     | Auth.js 5（beta）、OAuth 2.0、bcryptjs、Nodemailer 11、SMTP                                       |
| 实时与异步任务 | Socket.IO 4、Redis Pub/Sub、BullMQ 5                                                              |
| 测试与工程化   | Node.js 24、pnpm 11、Vite+ 1（Oxc / Vitest）、Playwright、单一数据库基线                          |

深入了解：[渲染与缓存](./docs/storefront-rendering.md) · [高级搜索](./docs/storefront-product-search.md) · [定制编辑器](./docs/native-customization.md) · [移动端 API](./docs/mobile-api.md) · [日志诊断](./docs/diagnostics.md)。

## 🚀 快速开始

以下流程用于**新电脑的全新本地开发库**。无需安装另一套 POD 或 UI 项目，无需申请第三方密钥即可使用本地邮箱密码账号和后台。

### 1. 安装工具与依赖

安装 Node.js 24 和 Vite+。关于 VP 的安装方式，参见 [Vite+ 官方文档](https://viteplus.dev/guide/)。

克隆自己的仓库，进入项目根目录后：

```bash
vp install
# 或：pnpm install --frozen-lockfile
```

### 2. 启动 MySQL 和 Redis

已有本地 MySQL 8.4+ 和 Redis 8（支持 `FT.CREATE` / `FT.SEARCH`）可跳过 Docker。以下是可选的 Docker 开发环境；如端口或容器名已占用，请另选名称及端口，勿覆盖已有实例。

```bash
docker run --name mysql \
-e MYSQL_ROOT_PASSWORD=yourpassword \
-p 3306:3306 \
-e MYSQL_DATABASE=mishop \
-d mysql:8.4
docker run --name redis -p 6379:6379 -d redis:8
```

如果手动安装 MySQL，启动服务即可。首次初始化可自动创建 `DATABASE_URL` 指定的本地数据库（默认 `mishop`，连接账号须有建库权限）；也可自行提前创建空库。真实生产库应采用独立账号及最小权限。

### 3. 配置 `.env.local`

```bash
cp .env.local.example .env.local
# 生成 AUTH_SECRET，将输出填入 .env.local
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Windows PowerShell 可使用 `Copy-Item .env.local.example .env.local`。填写以下变量，其余可选项保留模板默认值。数据库密码包含特殊字符时，请在连接字符串中进行 URL 编码。

```dotenv
DATABASE_URL=mysql://root:yourpassword@localhost:3306/mishop
REDIS_URL=redis://localhost:6379
AUTH_SECRET=替换为独立随机密钥
AUTH_URL=http://localhost:3000
MISHOP_SEED_ADMIN_EMAIL=填写本地管理员邮箱
MISHOP_SEED_ADMIN_PASSWORD=填写12至20位字母数字组合的独立密码
MISHOP_SEED_DEMO_DATA=false
PAYMENT_TIMEOUT=30
```

**不要提交 `.env.local`、真实密钥、备份或上传的素材。**

### 4. 一次性初始化数据库及后台管理员

```bash
vp run db:init
# 已安装依赖时也可：pnpm run db:init
```

等待 MySQL 就绪再执行。初始化器只执行一份完整基础表结构 `migrations/000-base-schema.sql`，建立商品与 SKU、导航与内容、管理员角色、法律文档、定制设计/素材/印刷、订单、支付账本、OAuth、闪购、新品首发、评价等完整表结构。Redis 的索引、缓存和队列由正常服务按需建立，不需要复制旧机器数据或清空 Redis。

默认仅初始化基础商品、首页内容、系统配置和管理员，不创建合成订单或设计。需要下列测试记录时，在首次初始化前显式设置 `MISHOP_SEED_DEMO_DATA=true`。

| 功能                 | 可直接使用的数据                                                                                                                                               |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 购物车、收藏、结算   | 用初始化管理员登录前台，已有普通商品、收藏、虚构收货地址（请勿发货）                                                                                           |
| 我的订单、售后、评价 | 6 笔 `DEMO-` 开头历史订单，以及真实支付渠道全部关闭时额外一笔待支付示例（会按正常超时时间取消）                                                                |
| 闪购、新品首发       | `demo-flash-sale`（从初始化时起约 7 天有效）、`demo-product-launch`（约 7 天后开售），可在后台调整                                                             |
| 商品定制             | `demo-personalized-mug`，含已关联的姓名定制模板、规格、打印区域和真实本地 PNG 样机草稿；默认下架、零库存、未发布，进入后台正常配置、上架和发布后再测试买家流程 |

合成已付订单使用独立模拟标记 `SIMULATED-DEMO-`，没有真实渠道交易号、已验签到账凭据、真实通知或印刷任务；初始化本身不会发邮件、调用 OAuth、支付或外部资源下载。需要继续模拟付款/履约时仍须满足项目现有本地模拟模式和权限规则。配置真实支付前应先取消所有合成待付款订单。样例仅供开发，绝不能用作正式营业数据库。

- 成功后输出 `initialized`；再次运行输出 `already_initialized`，保留所有数据；不会刷新已经过期的闪购、重新补回用户已删的样例或改变演示开关。
- 非空、旧版、部分失败或不同版本的数据库会被拒绝；不会自动删除、覆盖或重放未知迁移。MySQL DDL 非原子操作，失败后应保留失败库用于排查，并新建空开发库。
- 初始化账号仅适用于本地开发，邮箱由操作员明确配置（不代表外部邮件服务已验证）。完成后从 `.env.local` 移除 `MISHOP_SEED_ADMIN_PASSWORD`，实际密码由自己保管。
- 旧 `/seed` GET 不再写入数据。CLI 是首选入口。若确需调用 HTTP，可以仅在开发环境设置长度至少 32 字符的随机 `MISHOP_SEED_TOKEN`，启动 Web 服务后使用 `POST /seed` 和 `Authorization: Bearer <token>`；未配置时关闭。不要将 Token 写入 URL、日志或提交 Git。

### 5. 启动服务

```bash
pnpm run dev:all
# 仅启动 Web 服务：pnpm run dev
```

| 地址                          | 用途                                     |
| ----------------------------- | ---------------------------------------- |
| `http://localhost:3000`       | 商城首页                                 |
| `http://localhost:3000/admin` | 运营管理后台，使用刚配置的邮箱与密码登录 |

`dev:all` 同时启动 Next.js、BullMQ Worker 和 Socket.IO 服务，以支持超时订单及状态通知。按 `Ctrl+C` 停止。所有服务需共享同一数据库和 Redis 配置；修改环境变量后须重启。

## 🔐 可选服务配置

完整字段及说明以 [`.env.local.example`](./.env.local.example) 为准。默认不连接真实支付或邮件，只需基础本地环境即可启动。

| 服务         | 主要配置                                                                                        | 启用条件                                                                                    |
| ------------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| SMTP         | `SMTP_HOST/PORT/SECURE/USER/PASSWORD/FROM`                                                      | 授权发信地址，465 为 TLS，587 为 STARTTLS；未配置时邮件验证码功能明确失败                   |
| GitHub OAuth | `AUTH_GITHUB_ID/SECRET`                                                                         | OAuth App 回调 `/api/auth/callback/github`                                                  |
| Google OAuth | `AUTH_GOOGLE_ID/SECRET`                                                                         | Web Client 回调 `/api/auth/callback/google`                                                 |
| 微信登录     | `AUTH_WECHAT_ID/SECRET/ORIGIN`                                                                  | 获批网站应用、HTTPS 授权域、回调 `/api/auth/callback/wechat`                                |
| 支付宝登录   | `AUTH_ALIPAY_ID/PRIVATE_KEY/PUBLIC_KEY/ORIGIN`                                                  | 获批网站授权能力、HTTPS、回调 `/api/auth/callback/alipay`                                   |
| 字体和地图   | `GOOGLE_FONTS_API_KEY`, `MAPBOX_ACCESS_TOKEN`                                                   | Google 字体服务端密钥；Mapbox 仅使用公开 `pk.` Token                                        |
| 本地模拟支付 | `MISHOP_PAYMENT_SIMULATION_ENABLED=true`                                                        | 仅本机 `next dev` / `next start`、loopback `/mishop` 数据库和同源站点；真实支付开关全部关闭 |
| 真实支付     | `MISHOP_PAYMENT_ENABLED`、`MISHOP_PAYMENT_SCHEMA_READY`、渠道开关、HTTPS 公网 Origin 及商户密钥 | 默认关闭，独立审核、真实商户资质和受控联调后才可启用                                        |

GitHub 与 Google 在本地开发通常可使用 `http://localhost:3000` 作为回调前缀；生产使用实际 HTTPS 地址。微信、支付宝网站登录与支付资质及密钥相互独立，不可混用。OAuth 不会按邮箱自动合并账号或授予管理员权限。请参考 [认证配置](./docs/email-auth.md) 和 [支付配置/回调](./docs/payments.md)。

若只想在自己的电脑测试个性化下单与模拟付款，可以同时开启 `MISHOP_NATIVE_CHECKOUT_LOCAL=1` 与 `MISHOP_PAYMENT_SIMULATION_ENABLED=true`，保持所有真实支付渠道关闭。此模式仅限回环数据库及同源本机请求（`dev` 与 `start` 都可使用），模拟账本留有独立标记，不会成为真实收款。正式使用个性化业务时改为 `MISHOP_NATIVE_CHECKOUT_ENABLED=true`，配置商城 HTTPS `AUTH_URL`；支付与人工图稿生成分别配置，详见[定制业务与图稿边界](./docs/native-production-parity.md)。

## 🛠️ 开发与验证

```bash
pnpm exec vp fmt                  # 格式化
pnpm exec vp check                # 格式、Lint 与类型检查
pnpm exec vp test --maxWorkers=1  # 回归测试
pnpm run build                    # 生产构建
pnpm run start:all                # 启动构建后的 Web、队列和 Socket.IO
```

Git 提交前由 VP 检查暂存文件，不建议跳过钩子。数据库/Redis 集成测试使用独立的一次性测试实例和 `TEST_DATABASE_URL`、`TEST_REDIS_URL`；不得复用业务数据。检查已覆盖的数据及边界参考 [架构说明](./ARCHITECTURE.md)。

## 📦 版本升级与生产边界

- **已有库不要执行初始化。** 先备份数据库与上传资源，停止 Web/Worker，对照已应用版本及实际结构，逐一审阅[历史迁移及数据库基线](./ARCHITECTURE.md#数据库基线)后运行缺失迁移。`000-base-schema.sql` 只用于新库，不是现有库的增量迁移。
- Redis Search 索引由应用按实际数据更新；旧 Redis 无 Search 模块时只提供有限的降级匹配，不能代替完整搜索。
- 邮件服务、第三方授权资格和真实商户支付需要操作者提供凭据并验收；全链路的本地模拟不是真实资金交易或生产履约。高级定制能力与上线边界见 [定制验收](./docs/native-production-parity.md)。

## 📚 开发文档

| 文档                                                                                   | 内容                              |
| -------------------------------------------------------------------------------------- | --------------------------------- |
| [架构](./ARCHITECTURE.md) / [商城路径地图](./docs/storefront-map.md)                   | 项目结构、数据与业务边界          |
| [原生定制](./docs/native-customization.md) / [RPC](./docs/native-customization-rpc.md) | POD 内置模块、内部接口            |
| [定制迁移](./docs/native-customization-migration.md)                                   | 旧设计及资产迁移                  |
| [认证](./docs/email-auth.md) / [支付](./docs/payments.md)                              | SMTP、OAuth、签名、回调及支付模拟 |
| [商品搜索](./docs/storefront-product-search.md)                                        | Redis Search、索引及性能          |

## 🖼️ 界面预览

主图为当前版本的未登录商城首页与商品购买页实拍。

<details>
<summary>历史界面参考（搜索、购物车、订单、认证和个人中心）</summary>

<img src="readme/search.png" alt="搜索页" width="190" /> <img src="readme/cart.png" alt="购物车" width="190" /> <img src="readme/orders.png" alt="订单列表" width="190" /> <img src="readme/auth.png" alt="认证页" width="190" />

<img src="readme/account.png" alt="个人中心" width="190" />

</details>

### 文档管理（用户协议、隐私政策、帮助中心）

后台「运营配置 → 文档管理」按文档类别、语言独立编辑 Markdown、预览和保存发布；保存校验版本以防覆盖他人的修改，并记录内容编辑审计。缺少文档表的旧库需先备份并审核历史迁移 `034-legal-documents.sql`（只新增文档表），之后可执行 `vpx ./scripts/seed-legal-documents.ts` 补齐 12 份默认文档；该命令仅为本地开发数据库设计，重复运行不覆盖任何已保存文档。全新初始化通过数据库基线建立默认文档。未迁移前公开页面仍显示内置默认文档，但管理页面不能保存。正式上线前须核实运营主体、产品政策及实际适用法律。

### SKU 属性与订单快照（036）

历史迁移 `036-sku-attribute-snapshots.sql` 新增 SKU/购物车的规格版本及订单明细的可空属性快照。此前已有规格本就不可更改，因此旧购物车从版本 1 开始；旧订单不推断过去的属性值，继续显示原始商品名、规格简称、图片与成交价格。下架商品可修正规格属性并保留 SKU ID；新订单记录完整属性组合。属性变化后旧购物车及结算请求须删除旧项后重新选择，不能自动改为另一种规格。实际更换物理商品应新建 SKU、单独维护库存，不能复用旧 SKU 的 ID；定制产品须复核原 SKU 的打印与设计绑定。

## 📄 许可证与声明

项目代码使用 [MIT License](./LICENSE)。本项目是个人学习与开源演示，非小米官方产品；小米及第三方品牌标识、图片、字体等素材的权利归原权利人所有，代码许可证不代表对这些素材的再分发授权。公开发布前请核实所使用素材的授权。
