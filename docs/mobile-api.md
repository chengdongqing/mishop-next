# MiShop 移动端 API v1

传输层适配器位于 src/services/mobile-api，安全与验证挑战的基础实现位于 src/modules/mobile-api，轻量路由导出位于 src/app/api/v1。现有交易模块与 Web 服务方法仍是业务规则的唯一权威来源。

该版本化 JSON API 支持 Android、iOS 及 Compose 移动 Web，同时沿用商城现有的交易规则。移动端构建产物不得包含 API 密钥、内部数据库凭据或支付凭据。

## 身份验证与浏览器部署

新客户端应遵循[移动端会话 v1](./mobile-session.md)，使用轮换刷新凭据及同源浏览器 Cookie。以下介绍未使用新请求头时的兼容模式。

- 原生客户端或独立部署的 Web：通过 `POST /api/v1/auth/login` 或邮箱验证码登录；访问私有资源时发送 `Authorization: Bearer <accessToken>`。加密令牌使用独立的 audience/salt，绝对有效期为 30 天，并接入现有的会话追踪机制（包括闲置过期、设备撤销、账号禁用及密码变更）。原生令牌应保存在平台保护的存储中；不得记录日志、放入 URL 或持久化至浏览器 localStorage。生产环境的所有传输必须使用 HTTPS。
- 对于**支持扫码登录**的 Compose 移动 Web，需将发布文件部署在与 Next.js 同源的 `/mobile/` 下（例如，将生成的静态发布目录复制到 `public/mobile/`，保留资源的相对路径，或配置反向代理），API 和媒体资源使用相对或同源 URL。将现有商城及 `/api/v1/*` 代理到同一 HTTPS 源，并将 `AUTH_URL` 设置为该公开源。浏览器本地测试应使用相同的主机和端口；静态发布文件可以由本地 Next 服务提供。不得向独立源设置 `Access-Control-Allow-Credentials`。使用独立开发服务器的 Web 仅通过 Bearer 验证，并明确配置 `MISHOP_MOBILE_WEB_ORIGINS`；开发环境允许回环地址的端口。
- 同源 Web 也接受现有 Auth.js Cookie，但**仅限**真正的同源请求（验证 Origin/Fetch Metadata），同时检查会话撤销状态。无效的 Bearer 不会回退至 Cookie 验证。Cookie 请求不会返回 Bearer 令牌。退出登录会撤销追踪中的会话。
- 身份验证、扫码登录及私有数据的响应均不可缓存。

### 扫码登录

1. 浏览器发送 `POST /api/v1/qr-login`，请求体为 `{"agreed":true}`。返回 `{id,expiresAt,code,qrPayload,qrImageDataUrl}`，以及独立的 HttpOnly、SameSite=Strict 浏览器密钥 Cookie。验证挑战在 120 秒后过期。
2. 展示 PNG 二维码及独立的六位验证码。手机扫描 `mishop://login?challenge=<64 hex>`，登录后携带 Bearer 调用 `GET /api/v1/qr-login/{id}`。手机仅能获取浏览器或设备信息、服务端源、有效期及状态，**不能**获取确认码或密钥。
3. 手机展示目标设备及源，明确询问用户是否发起此次登录，要求输入浏览器显示的六位确认码，再将 `{"confirmed":true,"code":"123456"}` 提交至 `POST /api/v1/qr-login/{id}/approve`。验证码错误五次后，验证挑战失效。确认被原子化处理，不能转交给其他用户。
4. 浏览器每隔约 2 秒轮询同源的 `GET /api/v1/qr-login/{id}`。状态为 `pending` 或 `approved`；验证挑战不存在或过期时返回 404。
5. 浏览器将 `{}` 提交至 `POST /api/v1/qr-login/{id}/complete`。与浏览器密钥绑定的验证挑战被原子化消费，重新验证发起手机的会话，并创建新的普通 Auth.js 追踪会话。该请求不可重放。之后，浏览器携带同源凭据调用 `GET /api/v1/me`，**不发送 Bearer**。原有 Next.js 登录页也支持此流程。

## OAuth 浏览器交接（原生端与 Web）

服务提供商的可用性通过现有 Auth.js 配置读取（`GET /api/v1/auth/providers`，仅返回布尔值）。提供商密钥和签名密钥不会离开后端。微信及支付宝的 Web 授权必须使用已获批准的 HTTPS 源和提供商凭据；如果缺失，API 返回 `provider_unavailable`，客户端应禁用对应选项。

原生客户端通过系统浏览器进行交接：

1. 生成随机 RFC 7636 PKCE verifier（43 至 128 个允许的 ASCII 字符）；计算 SHA-256，并将摘要编码为不带填充的 base64url。
2. 向 `/api/v1/auth/oauth/start` 发送 POST 请求，请求体为 `{provider:"wechat"|"alipay"|"github"|"google",codeChallenge,agreed:true}`。在应用中展示返回的六位 `code`，并通过系统浏览器打开相对于服务端的 `browserPath`。验证挑战在 5 分钟后过期。
3. 浏览器使用所选的**现有** OAuth 登录操作及 Auth.js/提供商回调。界面展示已登录的账号，用户必须输入手机端独立验证码并明确确认。验证码与 PKCE verifier 均不包含在浏览器 URL 中。
4. 应用携带 JSON `{codeVerifier}` 轮询 `POST /api/v1/auth/oauth/{id}/exchange`。证明正确时，在确认之前返回 `{status:"pending"}`；确认后原子化消费验证挑战并返回 `{status:"approved",accessToken,expiresAt,user}`。证明不正确、过期或重放时返回 404。在发放新设备会话前，使用现有的用户级事务锁验证来源浏览器会话。

同源 Compose Web 也支持此流程，且可通过现有浏览器路由使用普通 Next OAuth 登录。OAuth 交接与浏览器扫码登录彼此独立；交接流程不会使用用户提供的重定向地址，也不会将 Bearer 放入链接。

## 接口约定

资源名称使用复数形式；订单或订单项的嵌套操作表示明确的命令；GET 不会改变交易状态。现有公开商品搜索保持向后兼容。登录、发送验证码和重置密码接口通过 Redis 进行总量及单个主体的请求准入控制；扫码及 OAuth 确认码最多允许错误五次，确认及交换操作同样受到限流。

创建订单时，可以携带由客户端生成的 `Idempotency-Key`（16 至 128 个 URL 安全 ASCII 字符，例如 UUID）。相同请求重试时保持原键不变；收货地址或预期订单项发生变化时，切勿复用旧键。

并发的重复请求返回 `409 request_in_progress`；匹配的已完成请求会在 24 小时内返回原订单 ID；请求体发生变化但继续使用原键时返回 `409 idempotency_conflict`。原有事务性购物车锁、预期订单项快照、库存及促销名额预留仍是权威依据。

重试记录通过 Redis 尽力持久化；若响应丢失或服务不可用，应先刷新已认证账号的订单列表进行核对，再决定是否重新提交。涉及资金的交易不得静默重试。

## 接口规范

价格及十进制金额使用字符串，ID 使用数字，时间戳使用 ISO JSON 字符串。所有错误均使用适当的 HTTP 状态码和 `{error,message?}`。

400 请求无效；401 缺少身份验证或身份验证已过期、撤销；403 来源无效或账号已禁用；404 资源不存在或不可访问；409 业务状态冲突；429 请求超限；503 服务不可用。不得将这些状态视为成功。JSON 写入请求必须发送 `Content-Type: application/json`。空 POST 操作发送 `{}`。集合分页返回 `{page,pageSize,totalPages,total,items}`，另有说明除外，默认每页 20 条。

| 方法         | /api/v1 下的路径                         | 请求 / 返回结果                                                                                                                                             |
| ------------ | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET          | /products                                | `q,categoryId,onlyAvailable=0/1,orderBy,page`；公开商品摘要分页及 searchDegraded                                                                            |
| GET          | /products/{id}                           | `{product,launch,nativeRequired,nativeAvailable,flashOffers}`；product 包含实时 SKU、库存及 attributeRevision                                               |
| GET          | /products/hot                            | `{items:string[]}`                                                                                                                                          |
| GET          | /flash-sale                              | 可选 skuId；`{items:FlashOffer[]}`                                                                                                                          |
| GET          | /flash-sale/{id}                         | `{offer:FlashOffer}`                                                                                                                                        |
| GET          | /product-launches                        | `{items:LaunchCard[]}`                                                                                                                                      |
| GET          | /legal/{kind}                            | locale=zh-CN/zh-TW/en/ar；`{document}`                                                                                                                      |
| GET          | /categories                              | 可选 parentId=0；`{items:[{id,name}]}`                                                                                                                      |
| GET          | /home                                    | locale?；banners, promotions, subBanners, quickLinks, bricks, categories, recommendations, flashOffers, productLaunches                                     |
| GET          | /products/recommendations                | limit 1..20，productIds（最多 8 个，以逗号分隔），excludeProductIds（最多 100 个），categoryId?，cartStyle=0/1；`{items}`；可选身份验证以获取实时购物车限额 |
| GET          | /regions                                 | 可选 path=110000,120100；复用现有地区树 `{items:[{name,code,hasChildren}]}`                                                                                 |
| GET          | /products/{id}/reviews                   | page/rating/onlyWithPhotos=0/1；公开评价分页及汇总                                                                                                          |
| POST         | /auth/login                              | `identifier,password,agreed:true,timezone?`（identifier 为邮箱）；`{accessToken,expiresAt,user}`                                                            |
| POST         | /auth/email-code/send                    | email,purpose=login/signup/reset,locale?                                                                                                                    |
| POST         | /auth/email-code/login                   | email,verificationCode,agreed:true,timezone?；返回结果与登录相同                                                                                            |
| POST         | /auth/signup                             | email,password,confirmPassword,verificationCode,agreed:true,analyticsOptIn?                                                                                 |
| POST         | /auth/reset-password                     | identifier（邮箱）,password,confirmPassword,verificationCode                                                                                                |
| POST         | /auth/refresh                            | 仅用于[轮换会话](./mobile-session.md)。原生端发送 refreshToken，Web 发送空 JSON                                                                             |
| POST         | /auth/logout                             | 兼容模式 Bearer 或 Auth.js 发送空 JSON。轮换会话客户端采用刷新请求格式                                                                                      |
| GET/PATCH    | /me                                      | `{user}`；更新 name,gender?,avatarUrl?                                                                                                                      |
| POST         | /me/avatar                               | multipart file（PNG/JPEG/WebP，5 MiB）；`{avatarUrl}`                                                                                                       |
| GET          | /me/stats                                | `{stats}`：pendingPaymentCount, pendingShipmentCount, pendingDeliveryCount, pendingReviewCount, afterSaleCount, favoriteCount                               |
| GET/POST     | /cart                                    | `{items}`；通过 skuId/attributeRevision?/quantity/checked?/flashItemId?/flashUnitPrice? 添加 SKU                                                            |
| POST         | /cart/merge                              | 必须发送 `Idempotency-Key`；`{items:[{clientId,skuId,quantity,attributeRevision?,flashItemId?,flashUnitPrice?}]}`；返回每项处理结果                         |
| PATCH/DELETE | /cart/{id}                               | 更新 quantity 和/或 checked；删除                                                                                                                           |
| PATCH/DELETE | /cart/selection                          | checked 布尔值；删除已选项                                                                                                                                  |
| POST         | /cart/{id}/price                         | previousItemId,previousPrice,nextItemId（可为 null）,nextPrice                                                                                              |
| GET          | /checkout                                | `{ok:true,data:{products,summary}}` 或 `{ok:false,issues}`                                                                                                  |
| GET/POST     | /orders                                  | q/status/page；创建 `{addressId,expected:[{id,skuId,quantity,price,attributeRevision?,lineKey?,flashItemId?}]}`，返回 `{id}`                                |
| GET          | /orders/{id}                             | `{order}`                                                                                                                                                   |
| POST         | /orders/{id}/cancel, /receive, /hide     | 空 JSON；复用原有状态及归属校验                                                                                                                             |
| GET          | /orders/{id}/payment                     | 只读 `{providers,payment:{status,paymentTime,paymentMethod},webPath}`                                                                                       |
| GET/POST     | /addresses                               | items；提交 recipientName,recipientPhone,city:[{name,code}],address,label?                                                                                  |
| PATCH/DELETE | /addresses/{id}                          | 同样的地址字段；删除                                                                                                                                        |
| GET/POST     | /favorites                               | items；添加 skuId                                                                                                                                           |
| DELETE       | /favorites/{productId}                   | 移除收藏的商品                                                                                                                                              |
| GET/POST     | /orders/{id}/after-sales                 | items；reason,expectedKind=refund/return_refund                                                                                                             |
| PATCH        | /after-sales/{id}                        | action=withdraw；或 action=ship-return/company/tracking                                                                                                     |
| GET          | /orders/reviews                          | `{items}`，待评价订单                                                                                                                                       |
| GET/POST     | /orders/{id}/review                      | orderReview/items；packagingRating/speedRating/serviceRating/content?/isAnonymous                                                                           |
| POST         | /orders/{id}/review/products/{productId} | rating/content?/isAnonymous；或 multipart payload JSON 加多个 photo                                                                                         |

API 复用服务端负责的购物车与结算规则、当前 SKU/库存/促销/版本校验、订单归属及事务、售后状态流转、评价及地址规则。

FlashOffer 字段：id/sessionId/title/skuId/productId/name/skuName/description/pictureUrl/price/ordinaryPrice/remaining/perUserLimit/attributeRevision/startsAt/endsAt/serverNow。时间为 Unix 时间戳（毫秒）；不可将客户端本地时钟作为库存或价格依据。未开始、已结束或已售罄的活动不可购买。向购物车传入 flashItemId+flashUnitPrice 及 attributeRevision；服务端会在现有事务中重新校验实时闪购价格和限额。

头像上传接受一个 `file` 字段（5 MiB），返回与账号归属绑定的 `avatarUrl`，随后需使用 `PATCH /me` 提交 `name` 和 `avatarUrl`。修改个人资料时重新验证归属。商品评价提交支持原有 JSON 格式，或 multipart 格式中的 `payload`（相同 JSON 的字符串形式）和多个 `photo` 字段（最多 10 张，每张不超过 8 MiB，总量不超过 18 MiB）。商品评价图片沿用现有归属及审核访问规则：共享的 `/api/reviews/photos/{id}` 同样接受经过验证的移动端 Bearer，不改变浏览器 Cookie 的行为。上传仅接受 PNG/JPEG/WebP；现有服务负责解码图片、移除元数据、调整尺寸、验证归属，并存储生成的媒体引用。

定制设计图片上传及支付页面目前由现有商城处理。移动端支付 URL 指向已有的、需要订单归属验证的支付页面；买家必须使用同一账号在该页面登录。URL 中不会附带 Bearer 令牌或登录密钥。本 API **不会**发起真实支付、使用支付服务提供商凭据或模拟金融交易结果。

## 接口验证与发布边界

集成验证使用独立 MySQL、Redis 和媒体存储；不得对真实业务数据执行测试写入。测试邮箱验证码使用合成账号和隔离验证码，不需要真实邮件、OAuth 或支付凭据。扫码登录依赖商城认证协议，实际外部 OAuth 必须具备经过审核的回调配置与应用授权。应用同源 Web 接口采用 Cookie 模式，原生端采用独立设备会话，部署必须符合 HTTPS 和身份边界要求。支付状态可在不发起交易的条件下查询，真实支付由独立的支付配置及核验流程控制。详见 [移动会话](./mobile-session.md) 与 [支付合同](./payments.md)。

### 移动端访客购物车合并

将访客购物车保存在本地，为每个合并意图分配稳定的随机 `clientId`。每批包含 1 至 50 个不同的 SKU 和 client ID，数量范围为 1 至 999，不允许任意提供价格、定制数据、账号 ID 或结算状态。仅在成功登录后开始合并。实际的服务端加购、原生定制校验、SKU 属性修订号、可售状态、库存、闪购价格及限额均沿用原购物车服务；已有账号购物车数量累加而非覆盖，并保留现有选中状态。`flashUnitPrice` 仅表示由服务端根据当前报价验证的购买意图。

发送稳定的随机 UUID 作为 `Idempotency-Key`（16 至 128 个 URL 安全字符），并保留精确的请求快照，直至收到确认。响应 `items` 为每个意图返回 `{clientId,skuId,status,error?}`：`merged` 表示已提交，`rejected` 表示已知的业务拒绝，`unknown` 表示需要核对。

仅从本地购物车移除明确收到 `merged` 确认的订单项，不删除之后的新修改。保留被拒绝的项供用户明确更正；在明确被拒绝后，重新确认的、发生变化的意图可以使用新的随机 client ID。结果未知时，获取账号购物车，与买家核对，不要自动重新添加。同一用户的批次键和订单项 client ID 在 Redis 中原子化占用，与请求体指纹绑定，并保留处理回执 30 天。相同键重放返回原结果；变更请求体返回 409 `idempotency_conflict`；进行中的批次返回 409 `request_in_progress`。

生产环境中的 Redis 必须持久保留记录且不得驱逐；保留期满或缓存丢失后没有记录，不代表 SQL 写入失败。不得重新提交结果仍不明确的旧意图。合并操作不会发起生产环境中的交易；价格、库存及支付仍由原结算流程负责。

`/home` 精确展示商城已启用的横幅、布局、推荐及活动数据源，不包含演示占位内容。`recommendations` 使用现有推荐引擎和实时库存、可售状态（同源 Cookie 或 Bearer 可选择性识别购物车访问者；Bearer 无效时返回 401，不会回退）。首页推荐仍为公开、非个性化内容。
