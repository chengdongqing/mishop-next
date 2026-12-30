# 商品定制订单事件与生产回调（默认停用）

MiShop 负责管理自身商品、SKU 价格和库存、已确认订单以及结算；POD 负责其原生买家定制记录、渲染任务和实际输出文件。两个服务均不得查询或写入对方的业务数据库。商城宿主仅发送不可变且不透明的定制引用、设计修订版本及摘要，同时提供订单、订单项、SKU 标识和数量。不发送收件人身份、地址、原始定制填写内容、支付详情、价格或文件地址。

## 安全门禁

**默认停用。** 集成所需数据表已纳入当前唯一的数据库基线。此协议为独立的可选订单事件接口，不属于常规人工印制流程。如需在某个部署环境中启用，必须先备份数据库并暂停写入，检查实际缺失的数据库结构，仅在隔离环境中验证确有必要的增量结构，之后显式配置双方。这些路由不会自动执行迁移、付款、客户下单、印制供应商操作、发货或库存变更。

[支付台账](payments.md) 处理经过验证的支付宝和微信支付通知，其结算流程不会将 POD 事件加入队列。`confirmPaidTransaction` 是仅用于测试的合成状态转换，不能供生产回调使用。本版本的实际订单暂存仅限于 `confirmIsolatedPodPayment`，并要求显式设置 `NODE_ENV=test`、`MISHOP_POD_EVENT_DB_TEST=1`，以及使用可丢弃的本地 `mishop_test` 测试数据库；没有 HTTP 路由调用该方法。它会验证订单已确认支付且日志存在，使用可信的已存储不可变定制快照，并在同一事务中提交状态与事件。遇到旧版、简单版或缺失的原生定制引用时，一律拒绝处理。已接受的买家预览凭证不等同于印制凭证，也不能据此启用结算；即使预览集成已停用，也禁止原生绑定 SKU 通过普通购买或旧版模式购买。

未来接入 POD 订单暂存时，必须使用已验证的台账结算事务，并在发出事件前检查生产就绪状态。不会通过轮询将现有未支付订单加入队列，也不会自动回填历史已支付订单。

## 签名拉取订阅

仅限本地开发使用（主机名及协议必须完全相同且为回环地址，使用不同的显式端口）：

```dotenv
MISHOP_POD_ORDER_EVENTS_ENABLED=true
MISHOP_POD_ORDER_EVENTS_SCHEMA_READY=true
MISHOP_POD_EVENT_HOST_ORIGIN=http://127.0.0.1:3100
MISHOP_POD_EVENT_POD_ORIGIN=http://127.0.0.1:3000
MISHOP_POD_EVENT_SECRET=<separate random 32-byte base64url secret>
```

获得批准前，不得在现有正在使用的开发配置中设置以上变量。POD 的工作进程作为调用方，向 `/api/plugins/pod/order-events/claim` 发送带签名的 JSON POST 请求，以请求领取一个待处理事件，请求体为 `{"v":1}`。这避免了宿主主动发起未经请求的外部调用、共享队列及直接跨库访问。每次领取事件的租期为 60 秒。POD 工作进程崩溃后，可在租期到期时重新领取同一事件；最多尝试八次。POD 必须使用唯一的事件 ID 对任务接收和文件创建去重；宿主具备唯一的订单项与事件类型标识。成功接受的回调会将投递标记为已确认。尝试耗尽的事件需要经过显式授权的运营重试或审核，不允许静默无限投递。

请求和成功响应均对原始 UTF-8 JSON 签名。请求头为 `x-pod-event-timestamp`（Unix 秒时间戳）、`x-pod-event-nonce`（32–64 位小写十六进制字符）及 `x-pod-event-signature`（HMAC-SHA256 小写十六进制字符串）。签名字符串以换行符分隔：

```
mishop-pod-event-v1
pod->mishop
<issuer exact origin>
<audience exact origin>
POST
<exact API path>
<timestamp>
<nonce>
<sha256(raw body) lower hex>
```

响应方向为 `mishop->pod`，签发方与接收方互换。必须对确切的响应体签名，而非重新序列化后的对象。接收方验证严格配置的源、请求方法与路径、JSON 大小、60 秒以内的时间偏差、常量时间签名比较，以及持久且原子的一次性随机数消费；重试必须使用**新的 nonce**。不接受浏览器 Cookie、查询参数密钥或任意 URL。应使用独立生成的密钥（不能复用 SSO/Auth 密钥）。这套本地握手机制不是公开生产 API 策略。

领取响应 `{v:1,event:null|OrderPaidEvent}` 包含 `src/modules/pod/order-events/protocol.ts` 中定义的字段。POD 必须查询自身存储的不可变 `customizationId`，比对活动、商品、SKU、修订版本、选择项及快照摘要，并验证订单事件标识，不得根据浏览器输入重新构建。延迟重试或重复事件绝不会创建另一笔订单或更改其数量。

## 生产状态回调

POD 向 `/api/plugins/pod/order-events/callback` 发送签名的 `ProductionCallback`。该回调必须绑定完全一致的事件、定制、修订版本、选择项及快照摘要。有效进度依次为 queued → accepted（序号 1）→ rendering（2）→ outputs_reported（3）；从 accepted 或 rendering 进入失败状态后即为终态。序号每次严格增加一。对此前已接受的同一序号，若规范化内容完全一致，且使用新的 nonce 重新签名，会返回 `{v:1,accepted:true,duplicate:true}`；内容冲突的重复回调、错误标识、过期或重放的 nonce、跳跃或回退的状态转换均会被拒绝。回调及其单调递增状态更新在同一事务中提交。

输出仅包含受限的 POD 所有的不透明 48 位十六进制文件 ID、SHA-256、MIME（PNG）、字节数、栅格尺寸、DPI，以及图稿、模板和印制区域标识。**已报告输出**（outputs_reported）是通过身份验证的远程报告，并不是所有必要区域均符合生产要求的独立证明；MiShop 不会在回调中请求任意 URL 或接收原始字节，也不会自动支付、将订单标记为已履约或触发发货。未来获取文件时，应使用独立的、通过身份验证且具有版本管理的 POD 文件 API，按订单授权访问，并在履约前将实际字节与已报告摘要进行验证。

测试：`vp test src/modules/pod/order-events` 运行纯协议测试及模拟 HTTP 测试；专用真实 MySQL 测试仅可使用全新本地空数据库，并设置显式门禁：`MISHOP_POD_EVENT_DB_TEST=1 EMPTY_CHECKOUT_DATABASE_URL=mysql://...@127.0.0.1:<isolated-port>/mishop_test vp test src/modules/pod/order-events/outbox-db.test.ts`。不得指向任何已配置的开发或业务数据库。
