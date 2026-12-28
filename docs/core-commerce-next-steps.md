# 核心商城模块下一阶段实施交接

本轮为架构审阅和实施计划；**未修改任何生产代码、数据库、运行中的移动演示服务或 Git 历史**。保留既有 `docs/architecture-migration.md` 的模块化单体方向，不再发明另一套架构。以现有 HEAD `f074aa0` 和未提交的移动端 API 工作区为基线。

## 当前基线（已核对实物）

- 已有 `src/modules/{products,cart,orders,payments,auth,after-sales,reviews,storefront}` 及 `src/modules/admin`；`src/services` 是 Web Server Action/用例编排层，`src/services/mobile-api` 和 `src/app/api/v1` 是 HTTP 适配层。保留同一数据库、现有模块和移动 API，不引入微服务、重复仓储或全局状态容器。
- `docs/mobile-api-routes.json` 已列出 50 个资源、60 个方法；`src/modules/mobile-api/route-contract.test.ts` 校验路由覆盖。改动不能破坏已上线/演示的 Android、iOS、Web 合约。
- 逐文件比对当前工作树中 100 个存在的已改/新建 `src/` 文件，与此前通过的隔离 build 副本完全一致。对应全量测试日志：294 个测试文件通过、38 跳过，832 个测试通过、56 跳过、0 失败；Next 16.5.2 production build 编译、类型检查和 179 个静态页生成通过。另有移动 API 的 Redis/真实隔离 HTTP 测试。此次未重新运行全量，也不宣称 iOS 或实际第三方支付/OAuth 已验收。
- `tests/architecture.test.ts` 现有规则：infrastructure 不反向引用上层；modules 不引用 app/services；orders/auth 不引用 payments；生产依赖图（包括类型）无环。新增模块先满足这些规则，不降低断言。

## 优先级 1：个人中心统计（小而真实的性能收益）

证据：`src/services/users.ts::countStats` 发出 6 次 `$count`；付款、发货、收货、待评价 4 次扫描同一个 `orders`。Web `/user` 和 REST `/api/v1/me/stats` 已共用该服务。建议第一批改为独立、显式接收 DB + userId 的只读 `src/modules/account/summary.ts`：将四种订单状态统计合并为一次有条件聚合，收藏和待处理售后维持各自独立查询（总 6→3）。保持 buyerHiddenAt 排除、completed 仅未评价、packing+shipping 合并；售后 activeStates 的原口径不变，空数据返回零。不要把个人统计放进公共缓存，也不做跨用户聚合。Server Action 保留既有签名和会话检查，仅调用共享读模型。

验收：新增 summary 测试覆盖不同用户、隐藏单、已评价、空、取消/退款、四种进行中售后与终态排除，比对旧计数结果和 SQL 次数；`src/services/users.test.ts`、订单读/列表测试，Web `/user` 和已登录 `/api/v1/me/stats` 同一合成账户验收。只在新的专用 DB 或隔离 test fixture 验证，禁用真实支付及 SMTP。

## 优先级 2：SPU 商品中心（读路径、编辑边界、UI 逐步）

- **共享实时购买读路径。** `src/services/products.ts::readPublicPurchase` 被 `src/app/[locale]/products/[id]/buy/purchase-island.tsx` 使用；`src/services/mobile-api/catalog.ts::productGet` 重复了 `findProductDetails` 和 `readProductPurchaseOptions` 组合，并行查询额外 flashOffer。建议先提取 domain 共享用例或轻量组合机制，Web 和 API 复用同一个已发布 SPU + 当前 SKU/适用购买规则读取；保持移动三者并行（不要为了统一增加串行 IO）。原公开 `/api/v1/products` 搜索、slug、数值 ID、价格字符串、错误和分页不变。不要把实时库存/限购放入 ISR。
- **后台 SPU 编辑。** 后台列表 557 行、编辑器 431 行，但 `src/modules/admin/catalog.ts::readCatalog`、`src/modules/admin/editor.ts::{getEditor,saveCatalog,publicationCheck,version}` 已存在。先按领域所有权核对产品、类目/标签、规格及 SKU、图片展示、发布校验、审计的调用链，保留管理端权限边界；在确认复用点后分离仅用于渲染的行/卡片、编辑分节与数据查询，不移动授权逻辑到客户端，不机械拆文件。`product-create.ts`、`product-delete.ts`、`product-audit.ts` 独立职责保留；删除不得改为直接删除已交易商品。
- **性能先量再改。** `src/services/live-catalog-commerce.ts`/`src/modules/storefront/live-commerce-batcher.ts` 已批处理，`src/services/home-query-performance.test.ts` 既有 fixture 可验证 100 个并发重叠查询共享一次 SQL。不要重造缓存。记录搜索/详情/管理列表的 SQL 数量、p50/p95 和 payload bytes；针对真实瓶颈处理，避免预取所有 SKU/图片。

验收：`src/modules/products/{read,query,variants,presentation,live-maintenance}.test.ts`、`src/services/product-search.test.ts`、`src/app/api/v1/products/route.test.ts`、商品管理 editor/分类筛选、`src/modules/admin/product-create.test.ts`；隔离真实 browse 商品列表、搜索、详情不同 SKU、库存不足/下架、后台保存/并发版本变更、返回列表保留位置。秒杀与定制 POD 的现有契约/规则必须保持。

## 优先级 3：订单中心（保留交易事务，削减重复读取）

- 订单核心 `src/modules/orders/create.ts::placeOrder` 已处理 cart lock、地址归属、SKU/stock/flash snapshot、冻结定制与库存、订单项和审计在同一事务；`src/services/orders.ts::createOrder` 编排鉴权、校验、超时队列与错误映射；移动端调用同一服务。**禁止复制这套事务、将取消和支付退款并成一个未隔离状态机、拆除事务锁、改变支付安全语义。**
- `src/services/mobile-api/commerce.ts::ownOrder` 在 cancel/receive/hide 先完整调用 `readOrder`（带全部订单项、after-sale、schema readiness），原写入服务自身再次执行归属/状态锁；这是一处可测量的重复读取。可引入显式 owner-only existence query 作为 404 门槛，保留原写入事务再次鉴权与状态检查（不得用预检替代原子校验）。测授权与不存在的响应相同，不泄漏其它账户订单。Payment 状态 GET 只需有限字段和归属，可在同一批做明确投影，保持 provider 列表和原支付路径；不启动真实支付。
- `src/modules/orders/read.ts::readOrders` 已在分页后批量读取子项、批量售后状态；不能倒退 N+1。`src/services/orders.ts::{findOrder,findOrders}` 已批量附加定制预览并脱敏，移动 `orderDto` 负责显式公开字段；避免直接返回数据库行。列表仍保留 SKU 冻结快照、金额精度、隐藏单语义。可量化 `orderItems` 大 JSON 在列表与详情之间的实际 payload，证明确有冗余后才裁剪不再被客户端消费的字段（须向后兼容）。
- Web `/admin/orders/[id]` 直接读取 flash/order after-sale 数据，Web `/orders/[id]` 也直接读取 flash 订单信息；后续抽取共享 read projection，而不是连接前后台组件或隐藏权限差异。售后/支付继续独立模块。

验收：`src/modules/orders/{create,cancel,hide,read,receive,query,summary}.test.ts`、`src/services/orders-checkout-feedback.test.ts`、移动 order-idempotency/guest merge 独立 Redis、`src/modules/cart/persistence.test.ts`、admin order detail UI、buyer list UI 及 after-sales/payment 测试。隔离端到端下单→取消→库存恢复；支付状态只读，付款机构回调/退款仅使用已有模拟器或合成测试，不使用资金、真实订单及账号。

## 后续个人中心职责拆分

`src/services/users.ts` 当前 441 行，混合 getUserInfo/profile、邮箱/手机绑定与密码修改、统计、注销。已正确使用 `authMutation` 和撤销围栏，先做上面的独立只读统计，不强行迁移身份敏感写入。下一批可以把普通 profile + owner-bound avatar reference 用例下沉到 account module；认证凭据、验证码、密码、会话撤销仍归 auth。账号删除跨订单、售后等关联保护维持现有事务。地址和收藏服务已独立，暂不重写。

## 渐进实施与停止规则

一批只有一类业务/性能变化，提交前先报告改动和实际回归证据。保留所有未提交的移动端 API 变更，不切回 HEAD、stash、reset、覆盖工作区、自动提交或推送。生产配置和正在运行的独立 QA/LAN 保持不动。测试命令在新建的隔离工作区使用 `pnpm exec tsc --noEmit --incremental false`、`pnpm exec vp test [target paths]`、`pnpm exec vp test --reporter=dot`、`pnpm exec next build`，另用专用数据库/Redis/媒体目录做真实 HTTP 回归。`docs/mobile-api.md` 已有隔离启动和停机方法。只删除自己创建的临时资源；本阶段不执行用户数据迁移。每一批必须先通过架构及契约测试，再核对浏览器与移动端实际入口。若不能安全复现，保留现有行为并明确记录限制，而不是用架构名义降低校验。
