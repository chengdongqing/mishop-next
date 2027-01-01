<div align="center">

<img src="public/logo.png" alt="小米商城项目标识" width="72" height="72" />

# 小米商城

**融合商品交易、个性化设计与内容运营的全栈商城实践。**

Next.js 16 · React 19 · TypeScript 6 · Ant Design 6 · Vite+

[English](./README.en.md) · [快速开始](#快速开始) · [技术亮点](#技术亮点) · [界面预览](#界面预览) · [开发文档](#开发文档)

</div>

|                              商城首页 · 浅色模式                              |                                    商品购买页 · 深色模式                                     |
| :---------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------: |
| <img src="docs/screenshots/home.png" alt="商城首页 · 浅色模式" width="440" /> | <img src="docs/screenshots/product-dark-mode.png" alt="商品购买页 · 深色模式" width="440" /> |

> 本项目为个人学习与开源演示，非小米官方商城。代码采用 MIT 许可证，真实商户支付默认关闭。

## 技术亮点

| 亮点                     | 实现                                                                                                                                   |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| **事件驱动 ISR**         | Next.js App Router、RSC、Server Actions 与 SSR/SSG/ISR；商品或运营内容变更按依赖失效，价格、库存、身份实时独立校验。                   |
| **动态商品介绍**         | 共享 TSX、JSX、HTML、CSS 资源库，支持构建、预览、列表/卡片视图和自定义商品标签；Shadow DOM 隔离商城样式，后台预览独立沙箱。            |
| **React 19 交互**        | Activity 与拦截路由保留滚动、分页和筛选，ViewTransition 实现商品图共享元素转场，Suspense 骨架屏降低布局闪烁，React Compiler 优化渲染。 |
| **原生商品定制**         | SVG/Canvas 图层编辑、WebGL 样机透视、条件表单、实时预览、设计 ZIP 导入导出、SKU 印刷区域和服务端费用校验。                             |
| **Redis Search**         | 四语名称与属性检索、拼音、简繁、同义词、前缀、模糊及纠错，目录变更增量更新索引；MySQL 为库存及交易权威，故障明确降级。                 |
| **国际化与视觉**         | 简体中文、繁体中文、英语、阿拉伯语与 RTL；运营字段缺失翻译回退原文。Liquid Glass 风格、深浅主题、响应式布局、Motion 动效及键盘操作。   |
| **统一数据与一键初始化** | MySQL 单一数据库基线，开发和正式空库有明确初始化入口；本地演示数据可选。Socket.IO、Redis 和 BullMQ 支撑授权状态刷新与异步任务。        |

## 功能一览

### 消费者商城

- 商品分类与搜索、SKU 规格、库存、闪购、新品首发、收藏、购物车、结算、订单、售后退款、评价及视频浏览。
- 个性化商品设计：动态条件表单、买家上传与裁剪、样机效果、定制费用、实际规格库存及不可变订单快照。
- 邮箱密码/验证码、账号绑定、找回密码、设备管理及可选 GitHub、Google、微信、支付宝授权登录；多语言协议、隐私政策与帮助中心。

### 运营后台

- 商品、分类、标签、客户、订单、评价、首发、闪购、视频与首页内容管理；共享商品介绍可复用、编辑、构建和预览。
- 首页导航、首屏分类、快捷入口及楼层可视化配置，支持草稿保存/取消、拖拽排序、原地编辑和商品分组图片排序。
- 商品规格、单商品与 SKU 分析，访问行为、用户、订单及销售趋势；时间维度与同比分析，实时库存和订单信息独立校验。
- 定制设计与素材管理：文字、字体、剪贴画、分组、变换、裁剪、条件可见性与 WebGL 样机；ZIP 导入导出、授权私有素材、资源完整性和去重。满足条件时可授权下载原图、生成 PNG/WebP 及高清生产图稿供人工加工，不自动印刷或履约。
- 管理员、角色及独立权限、操作审计和敏感日志诊断；服务端核实会话、权限与数据归属。

### 工程与业务安全

- Auth.js 设备会话与 Redis 撤销机制、Socket.IO 授权失效推送、BullMQ 超时订单处理，标准 `/api/v1` REST 接口复用商城业务规则。
- 微信 Native、支付宝网站支付适配器及整单退款：验签、金额核对、账本幂等和库存事务。真实商户渠道需单独联调验收，本地模拟不是真实扣款。
- 多语言运营字段独立管理；动态介绍源码中的自定义文字由作者维护，不自动翻译。

## 技术栈

| 层           | 技术                                                                                                                       |
| ------------ | -------------------------------------------------------------------------------------------------------------------------- |
| 应用与 UI    | Next.js 16、React 19、TypeScript 6、React Compiler、Ant Design 6、Tailwind CSS 4、Motion、Heroicons、dnd-kit、ahooks、clsx |
| 设计与图像   | SVG、Canvas、WebGL、Zustand 5、Sharp、Playwright、fflate、可选 Google Fonts 与 Mapbox                                      |
| 数据与搜索   | MySQL 8.4+、Drizzle ORM、Redis 8、Redis Search、ioredis、pinyin-pro、OpenCC、Zod 4、Decimal.js                             |
| 国际化与内容 | next-intl、React Markdown、RTL、Day.js、自研 SVG 统计图表                                                                  |
| 认证与任务   | Auth.js 5（beta）、OAuth 2.0、bcryptjs、Nodemailer、SMTP、Socket.IO 4、BullMQ 5                                            |
| 工程工具     | Node.js 24、pnpm 11、Vite+（Oxc / Vitest）、Playwright                                                                     |

## 快速开始

以下流程用于全新本地开发库。基础配置即可使用邮箱密码账号和后台；正式部署空库初始化见第 4 步。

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

等待 MySQL 就绪再执行。初始化器只执行一份完整基础表结构 `migrations/000-base-schema.sql`，建立商品与 SKU、导航与内容、管理员角色、法律文档、定制设计/素材/印刷、订单、支付账本、OAuth、闪购、新品首发、评价等完整表结构。Redis 的索引、缓存和队列由正常服务按需建立，无需手工初始化或清空 Redis。

默认仅初始化四语基础类别和标签、站内导航、必要配置、初始管理员，以及四种语言的协议、隐私政策和帮助中心（共 12 份）。不写入示例商品、SKU 库存、广告、视频、外部链接或首页商品楼层。`MISHOP_SEED_DEMO_DATA=true` 仅在本地开发时显式启用四语演示内容，包括示例商品、库存、广告、视频、商城楼层、购物车、订单、促销和待配置定制商品。默认关闭，正式模式禁止演示数据。演示数据不得用于真实经营、支付或生产履约。

- 相同且完整的已初始化基线重复执行时返回 `already_initialized`，不覆盖数据；未完整初始化、版本不兼容、缺少必要表/索引或非空未知库拒绝执行。
- 初始化管理员邮箱、密码由操作者提供；完成后从 `.env.local` 移除 `MISHOP_SEED_ADMIN_PASSWORD`。

**正式部署首次初始化**：先明确创建空 MySQL 数据库（不会自动建库），为初始化账号授予创建基线结构所需权限，配置 `DATABASE_URL`、`MISHOP_SEED_ADMIN_EMAIL`、`MISHOP_SEED_ADMIN_PASSWORD`（12–20 位字母数字组合）与 `MISHOP_SEED_DEMO_DATA=false`。在项目根执行：

```bash
NODE_ENV=production pnpm run db:init --production
```

`--production` 和 `NODE_ENV=production` 必须同时指定；禁止向现有业务库重放基线。完成后移除初始密码环境变量，正式运行使用独立最小权限账号。初始化不启用真实支付或外部服务。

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

## 可选服务配置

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

若只想在自己的电脑测试个性化下单与模拟付款，可以同时开启 `MISHOP_NATIVE_CHECKOUT_LOCAL=1` 与 `MISHOP_PAYMENT_SIMULATION_ENABLED=true`，保持所有真实支付渠道关闭。此模式仅限回环数据库及同源本机请求（`dev` 与 `start` 都可使用），模拟账本留有独立标记，不会成为真实收款。正式使用个性化业务时改为 `MISHOP_NATIVE_CHECKOUT_ENABLED=true`，配置商城 HTTPS `AUTH_URL`；支付与人工图稿生成分别配置，详见[定制业务与图稿边界](./docs/customization.md#正式商城人工加工)。

## 开发与验证

```bash
pnpm exec vp fmt                  # 格式化
pnpm exec vp check                # 格式、Lint 与类型检查
pnpm exec vp test --maxWorkers=1  # 回归测试
pnpm run build                    # 生产构建
pnpm run start:all                # 启动构建后的 Web、队列和 Socket.IO
```

Git 提交前由 VP 检查暂存文件，不建议跳过钩子。数据库/Redis 集成测试使用独立的一次性测试实例和 `TEST_DATABASE_URL`、`TEST_REDIS_URL`；不得复用业务数据。业务边界参考 [架构说明](./docs/architecture.md)。

## 部署与安全

- 使用完整锁定依赖执行 `pnpm run build` 并保留构建产物。商品介绍的运行时构建校验与代码格式化使用 `typescript`、`tailwindcss`、`vite-plus/fmt`，部署需保留可用依赖及 `scripts/dist/dynamic-page-editor/assets.json`；仅安装生产依赖的裁剪式部署须先核实这些运行时工具是否齐全，尚不能保证适用。Web、Worker 和 Socket.IO 启动命令也依赖项目工具链。

- **已有库不要执行初始化。** 先备份数据库与上传资源，停止 Web/Worker，核对实际结构，对照[数据库基线](./docs/architecture.md#数据库基线)审核必要的定向结构变更。`000-base-schema.sql` 只用于新库，不是现有库的增量迁移。
- Redis Search 索引按目录变更更新；Search 模块不可用时只提供有限的降级匹配，不能代替完整搜索。
- 邮件服务、第三方授权资格和真实商户支付需要操作者提供凭据并验收；全链路的本地模拟不是真实资金交易或生产履约。高级定制能力与上线边界见 [定制与生产边界](./docs/customization.md#正式商城人工加工)。

## 开发文档

| 文档                                                                              | 内容                              |
| --------------------------------------------------------------------------------- | --------------------------------- |
| [架构](./docs/architecture.md) / [商城路径地图](./docs/storefront-map.md)         | 项目结构、数据与业务边界          |
| [商品定制](./docs/customization.md) / [服务接口](./docs/customization-actions.md) | 商品定制、内部接口                |
| [认证](./docs/email-auth.md) / [支付](./docs/payments.md)                         | SMTP、OAuth、签名、回调及支付模拟 |
| [商品搜索](./docs/storefront-product-search.md)                                   | Redis Search、索引与缓存          |
| [商品介绍](./docs/dynamic-product-pages.md)                                       | 共享动态页面、构建和预览          |
| [商城渲染](./docs/storefront-rendering.md) / [实时通信](./docs/realtime.md)       | ISR、SSR、状态刷新                |
| [移动 API](./docs/mobile-api.md) / [移动会话](./docs/mobile-session.md)           | 接口与鉴权合同                    |

## 界面预览

### 动态商品介绍与设计

<div align="center">

<img src="docs/screenshots/admin-product-dynamic-editor.png" alt="动态商品介绍编辑器：TSX 与 CSS 源码和实时效果预览" width="880" />

<sub>商品介绍编辑器 · 概念商品示例</sub>

</div>

|                                  买家个性化定制                                   |                                      可视化设计编辑器                                      |
| :-------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------: |
| <img src="docs/screenshots/customization.png" alt="买家个性化定制" width="440" /> | <img src="docs/screenshots/admin-artwork-editor.jpg" alt="可视化设计编辑器" width="440" /> |

<details>
<summary><strong>更多商城界面</strong></summary>

|                               商品搜索与建议                               |                              购物车                              |
| :------------------------------------------------------------------------: | :--------------------------------------------------------------: |
| <img src="docs/screenshots/search.png" alt="商品搜索与建议" width="440" /> | <img src="docs/screenshots/cart.png" alt="购物车" width="440" /> |

|                               订单管理                               |                              认证登录                              |
| :------------------------------------------------------------------: | :----------------------------------------------------------------: |
| <img src="docs/screenshots/orders.png" alt="订单管理" width="440" /> | <img src="docs/screenshots/auth.png" alt="认证登录" width="440" /> |

<div align="center">

<img src="docs/screenshots/home-gray-mode.png" alt="英语商城界面 · 灰度模式" width="880" />

<sub>英语界面 · 灰度模式</sub>

</div>

</details>

<details>
<summary><strong>更多运营管理界面</strong></summary>

|                                      订单分析与成交趋势                                       |                                       商品统计与销售趋势                                        |
| :-------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------: |
| <img src="docs/screenshots/admin-overview-orders.png" alt="订单分析与成交趋势" width="440" /> | <img src="docs/screenshots/admin-overview-products.jpg" alt="商品统计与销售趋势" width="440" /> |

|                                    商品规格与图库                                     |                                      首页分类管理                                       |
| :-----------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------: |
| <img src="docs/screenshots/admin-product-sku.png" alt="商品规格与图库" width="440" /> | <img src="docs/screenshots/admin-home-categories.jpg" alt="首页分类管理" width="440" /> |

|                                   多语言文档管理                                    |                                   共享设计库                                   |
| :---------------------------------------------------------------------------------: | :----------------------------------------------------------------------------: |
| <img src="docs/screenshots/admin-documents.jpg" alt="多语言文档管理" width="440" /> | <img src="docs/screenshots/admin-artworks.png" alt="共享设计库" width="440" /> |

<div align="center">

<img src="docs/screenshots/admin-logs.png" alt="日志诊断 · 演示数据" width="880" />

</div>

</details>

以上截图展示演示环境中的界面及示例数据，不代表真实成交或生产验收结果。

## 许可证与声明

项目代码使用 [MIT License](./LICENSE)。本项目是个人学习与开源演示，非小米官方产品；小米及第三方品牌标识、图片、字体等素材的权利归原权利人所有，代码许可证不代表对这些素材的再分发授权。公开发布前请核实所使用素材的授权。
