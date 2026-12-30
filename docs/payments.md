# 支付与退款（默认停用）

## 适用范围

MiShop 实现微信 Native 扫码支付（`wechat_pay`）和支付宝电脑网站支付收银台（`alipay`）适配器。真实商户交易和退款联调尚未完成，渠道默认关闭；本地模拟仅验证系统流程，不能作为正式支付验收。创建订单时预留库存；只有经过身份验证的支付平台响应或验证通过的通知才能按确切金额完成支付结算，并将唯一的商户及平台交易标识记录到支付台账中。返回地址、浏览器扫码行为、客户端轮询状态和 `order_paid` Socket 事件均不能作为支付凭证。非权威付款通知不能更改订单（HTTP 410）。保留历史订单，不将其重新归类为已验证支付。

仅支持 CNY（人民币）。退款以整笔订单为单位，由拥有权限的售后人员审核，并在支付平台确认后生效。已发货退货需要确认收货；退回商品不会自动重新入库。未发货退款仅恢复一次库存。支付平台返回不确定结果时，进入待对账状态，不得宣称退款或支付成功。订单取消后收到的已验证支付仍会向订单所有者显示为待审核，不能重新打开订单。目前尚不支持部分退款、拒付、跨币种支付或定制商品生产支付。定制结算、真实支付及后续制作分别受配置和安全校验控制。

## 本地配置

普通本地开发不需要密钥。相关开关保持未配置或 `false`。切勿在 Git、测试夹具、截图、聊天或日志中使用商户真实私钥。

| 变量                             | 未来商户配置的必填值                          |
| -------------------------------- | --------------------------------------------- |
| `MISHOP_PAYMENT_ENABLED`         | 仅在验收与审核通过后设为 `true`               |
| `MISHOP_PAYMENT_SCHEMA_READY`    | 仅在确认完整支付账本结构后设为 `true`         |
| `MISHOP_PAYMENT_PUBLIC_ORIGIN`   | 规范的公开 HTTPS 源，不含路径或末尾斜杠       |
| `MISHOP_WECHAT_PAY_ENABLED`      | 设为 `true` 以使用已获批的 Native 支付产品    |
| `WECHAT_PAY_APP_ID`              | 实际关联的应用 ID                             |
| `WECHAT_PAY_MCH_ID`              | 商户号                                        |
| `WECHAT_PAY_MERCHANT_SERIAL`     | 商户签名证书序列号                            |
| `WECHAT_PAY_PRIVATE_KEY`         | 商户 API 签名 RSA PEM 私钥（支持转义换行符）  |
| `WECHAT_PAY_PLATFORM_SERIAL`     | 可信微信支付平台证书序列号或分配的平台公钥 ID |
| `WECHAT_PAY_PLATFORM_PUBLIC_KEY` | 对应的微信支付平台 RSA PEM 公钥               |
| `WECHAT_PAY_API_V3_KEY`          | 商户 32 字节 API v3 密钥                      |
| `MISHOP_ALIPAY_ENABLED`          | 设为 `true` 以使用已获批的电脑网站支付产品    |
| `ALIPAY_APP_ID`                  | 商户应用 ID                                   |
| `ALIPAY_SELLER_ID`               | 关联的商户卖家 ID（PID）                      |
| `ALIPAY_APP_PRIVATE_KEY`         | 应用 RSA2 签名 PEM 私钥                       |
| `ALIPAY_PUBLIC_KEY`              | 支付宝平台 RSA2 PEM 公钥，而非应用公钥        |

开发时使用本地已忽略的 `.env.local`，生产环境使用密钥管理服务。在 HTTPS 源下配置商户回调地址：`/api/notify/wechat`、`/api/notify/wechat/refund`、`/api/notify/alipay`。支付宝通过签名查询完成退款对账；其返回地址可用于显示订单状态，但绝不能用于支付结算。轮换微信证书或公钥时，必须在到期前同时更新可信的匹配密钥及序列号。回调必须保留未修改的原始字节。若开关或必要配置缺失，不会向支付平台发起外部请求。

## 部署与测试

新数据库已包含支付台账。对于缺少台账的旧数据库，先检查实际数据库结构、做好备份，再仅应用当前基线中已经审核且确有必要的增量台账定义。参见[数据库基线](architecture.md#数据库基线)。支付结构包括三张台账表以及售后退款枚举值；`orders.status` 采用 VARCHAR。不要为历史订单伪造或回填支付平台凭证。MySQL 原地 DDL 并非单个原子事务；迁移后必须验证全部相关表及售后枚举。停用支付时绝不能删除正在使用的商户支付尝试台账。支付平台不可用时，取消订单必须等待确认未支付关闭后，才能释放预留库存。

离线及数据库集成验证使用合成密钥、模拟传输和专用一次性数据库，不向真实渠道发起请求。验证范围包括签名及金额、并发确认、重复通知、关闭竞态和库存幂等。正式启用前仍需商户资质、真实或受控沙箱的渠道集成与退款对账、监控、密钥轮换及安全审核。不得仅凭本地模拟启用真实资金交易。

## 支付平台官方文档

- 微信支付 [Native](https://pay.wechatpay.cn/doc/v3/merchant/4012791877)、[签名验证](https://pay.wechatpay.cn/doc/v3/merchant/4012365342)、[回调](https://pay.wechatpay.cn/doc/v3/merchant/4012791882)、[关闭订单](https://pay.wechatpay.cn/doc/v3/merchant/4012791881)、[退款](https://pay.wechatpay.cn/doc/v3/merchant/4012791883)、[退款查询](https://pay.wechatpay.cn/doc/v3/merchant/4012791884)、[退款通知](https://pay.wechatpay.cn/doc/v3/merchant/4012791886)。
- 支付宝 [电脑网站支付产品](https://developer.alibaba.com/docs/doc.htm?articleId=105899&docType=1&treeId=270)、[官方 API 列表](https://developer.alibaba.com/docs/doc.htm?articleId=105900&docType=1&treeId=270)、[官方 Node SDK](https://github.com/alipay/alipay-sdk-nodejs-all)、[退款查询](https://developer.alibaba.com/docs/api.htm?apiId=1049&docType=4)。

## 本地支付模拟

模拟付款使用独立的 `simulated` 台账状态。仅限本地测试使用：在已忽略的 `.env.local` 中设置 `MISHOP_PAYMENT_SIMULATION_ENABLED=true`，同时保持所有真实支付启用开关关闭。模拟按钮要求身份验证，且仅订单所有者可用；它会锁定待支付订单，并使用已持久化的金额。按钮使用进程内临时合成密钥构造符合支付平台格式的内部签名回调：微信采用 RSA + AES-GCM，支付宝采用 RSA2。合成的 `Request` 通过与真实 HTTP 回调相同的 `PaymentAdapter.paymentNotice` 验证入口，不会发起 HTTP 或网络请求，也不会调用外部支付平台。只有通过验证后，受保护的模拟事务才可完成结算。模拟操作绝不会创建真实的已验证交易凭证，也不会触发生产履约事件；真实退款创建流程会拒绝模拟支付。所有模拟订单均标记为 `SIMULATED-...` 以供对账，且不能通过支付平台回调变成已验证支付。门禁允许本地 `next dev` 和本地 `next start` 构建模式，要求使用回环地址的 `/mishop` 数据库及严格同源的回环地址请求；如果配置的商城源不是回环地址、运行于 Vercel 或存在已启用的真实支付平台，则拒绝模拟。切勿在部署环境中将此设置开启。
