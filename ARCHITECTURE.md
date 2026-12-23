# 商城架构

Next.js 提供页面和 API，BullMQ Worker 与 Socket.IO 由独立进程运行。Web 和 Worker 使用同一个 MySQL 数据库，部署时保持 DATABASE_URL、REDIS_URL 和 PAYMENT_TIMEOUT 一致。

## 运行环境与连接

- infrastructure/config.ts 负责连接地址和支付时限校验。DATABASE_URL 使用 mysql 协议并指定库名，REDIS_URL 支持 redis 和 rediss。PAYMENT_TIMEOUT 单位为分钟，默认 30。
- Web 首次使用服务时才读取对应配置。每个进程复用一个 MySQL 连接池（最多 10 个连接）、一个普通 Redis 客户端和一个 BullMQ 生产队列。构建不依赖在线数据库。
- 后台进程按系统环境、.env.local、.env 的顺序取值。Worker 需要 MySQL 和 Redis，Socket 仅需 Redis，使用独立订阅连接。修改配置后重启相关进程。SIGTERM 和 SIGINT 会触发关闭流程。
- 设置 TEST_REDIS_URL 可运行消息发布订阅与延迟入队测试。请使用独立 Redis 测试实例，CI 会自动创建该实例。

## 当前边界

- app 组织路由和页面。services 保留现有 Server Actions 与查询入口，逐个用例迁移。
- modules/orders/summary.ts 提供购物车和结算共用的纯计算。金额字符串沿用 Decimal 的输出格式。
- modules/orders/cancel.ts 接受数据库连接和取消来源。Worker 显式传入超时来源，用户入口从会话取得用户 ID。
- modules/orders/payment.ts 供支付通知路由调用。只有待支付订单能进入待配货，状态与支付时间在同一事务写入。提交后通过 Redis 通知页面。
- lib/schema.ts 定义共享表结构。新业务模块按需创建，先分离规则，再迁移数据库访问。

## 购物车与结算

- modules/cart/rules.ts 统一检查正整数数量、限购和库存。登录同步沿用本地数量覆盖同一 SKU 的规则，商品归属由数据库确定。同步失败整批回滚，保留本地缓存。
- modules/cart/write.ts 先锁用户行，再处理购物车行。首次加购、数量修改和下单使用同一用户锁，避免并发加购丢失数量。勾选全部和删除直接使用数据库条件更新。
- modules/orders/create.ts 在同一事务内校验地址归属、锁定已选行和 SKU、核对结算快照、按数据库价格生成订单、扣减库存、记录事件并删除已结算行。下单入口需要地址 ID 和页面展示的行 ID、SKU、数量、价格。旧页面需刷新后再下单。
- 快照不匹配时拒绝下单。重复提交已消费的购物车会失败，不会返回原订单号。购物车不预占库存。

## 订单规则与限制

用户可取消本人待支付、待配货、待出库、待收货的订单。超时取消只处理待支付订单。取消状态、事件时间和全部库存归还一起提交，重复取消不重复加库存。已付款取消尚未接入退款，发货后取消也没有物流拦截。支付通知仍为演示接口，缺少支付平台验签和金额核对，不能直接用于真实交易。

订单提交后尝试创建延迟任务。Worker 启动后及每轮结束一分钟后按创建时间补查最多 100 条过期待支付订单。默认超时 30 分钟。补查依赖 Worker 正常运行，持续失败的订单需要排查日志。Redis 支付通知尚无持久化重试。

## 验证与后续迁移

`vp test` 默认运行纯计算测试。设置 TEST_DATABASE_URL 指向独立 MySQL 测试库后，事务测试使用单连接临时表，需要 CREATE TEMPORARY TABLES 权限。CI 使用一次性 MySQL 服务。

并发测试另需 EMPTY_CHECKOUT_DATABASE_URL 指向一次性空库 mishop_test。测试会创建跨连接共享的简化表，覆盖并发加购、重复下单、库存竞争及支付与超时取消竞争。表随 CI 实例销毁，不能复用业务库。简化表不验证全部生产约束。

每次迁移保留原路由和调用契约，验证后再删除旧入口。真实支付上线前需明确退款、物流和迟到支付的处理规则。

## 用户认证

- auth.ts 注册 password 和 sms 两种 Credentials Provider。表单与标准认证路由共用 modules/auth/authenticate.ts。授权回调只接受凭据，用户 ID 和会话版本从数据库取得。短信验证成功后可自动创建账号。
- JWT 使用 sub 和 sessionVersion。读取会话时核对用户是否存在和版本是否一致。修改密码需要当前密码，修改与重置密码会同时递增版本。注册和登录前需先完成 README 中的数据库配置。
- proxy.ts 仅匹配需登录的页面。服务端使用 modules/auth/session.ts 中的 currentUserId 或 requireUserId，并在具体查询中限制数据归属。会话读取会访问 MySQL，React cache 仅用于同一次渲染内的复用。
- 验证码按登录、注册、重置和换绑分隔，换绑另绑定当前用户。每个接收地址每 60 秒可发送一次，有效期 5 分钟，错误 5 次失效。Redis 脚本将校验和消费合为一次操作。只有开发环境支持终端模拟发送。

### 认证集成测试

同时提供 TEST_DATABASE_URL 和 TEST_REDIS_URL 时，`vp test` 会通过 Auth.js 标准路由验证邮箱和手机号密码登录、短信自动注册、会话版本变更及用户删除。测试使用独立 MySQL 连接和临时 users 表，通过 Redis 写入测试验证码，不向手机或邮箱发送消息。会话版本变更和删除由测试直接写入临时表，不覆盖账户管理页面。

运行完整套件还要配置 EMPTY_CHECKOUT_DATABASE_URL。只使用一次性测试库和独立 Redis 库，BullMQ 测试移除任务后仍会保留队列元数据。CI 的数据库与 Redis 服务会随任务结束销毁。

## 页面架构与设计系统

- 商城布局在服务端并行启动导航、热门搜索和当前用户查询，向客户端传入已脱敏的用户信息。页面只提供内容，商城布局负责唯一的 main、跳转链接、页头与页脚。购物车、结算、支付沿用精简页头。
- 首页首屏、横幅、商品区与视频区分别加载。商品购买页由同一份规格选择结果驱动图片、价格及购买操作。图库在规格切换时重置，避免展示上一规格的图片。
- styles/tokens.css 管理品牌色、语义色、网格间距、阴影和动效时长。各组件保留原有圆角。商城用局部浅色中文布局，账号页面继续读取用户的主题与语言偏好。不要在页面挂载时重写偏好。
- 商城内容固定为 1226px，统一使用 w-primary 居中。所有页面继承根布局的固定视口，窄屏沿用桌面导航和列数。
- components/layout 提供 SectionHeader 和 PageState。路由加载、失败重试、内容不存在分别由 loading.tsx、error.tsx、not-found.tsx 处理。使用原生按钮、可见焦点及有明确名称的输入框。控件不可只依赖鼠标悬停。
- 验收时核对首页分类、搜索筛选、商品规格与登录表单。缩窄浏览器时保持内容宽度和桌面布局不变。
