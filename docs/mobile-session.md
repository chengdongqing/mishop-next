# 移动端会话 v1

基础路径为 `/api/v1`。使用 HTTPS。通过 **X-MiShop-Session: native** 或 **X-MiShop-Session: web** 请求头显式启用。发送 JSON 时使用 Content-Type application/json。未携带该请求头的现有客户端继续沿用原有 API 和 Auth.js 流程。

## 登录

调用 POST `/auth/login`、`/auth/email-code/login` 和 `/auth/oauth/{id}/exchange` 时携带该请求头。现有请求体及 OAuth 待授权响应保持不变。OAuth 授权通过后增加 `"status":"approved"`。同源 Web 客户端也可以在手机端正常确认后，携带 web 模式请求头向 POST `/qr-login/{id}/complete` 发送 `{}`。二维码登录成功时增加 `"ok":true"`。原有商城仍使用不带该请求头的普通浏览器流程。

- Native 模式登录成功返回 `{user,accessToken,expiresAt,refreshToken,refreshExpiresAt}`。访问令牌仅保存在内存中。不透明刷新令牌持久化至 iOS Keychain 或 Android Keystore 支持的加密存储。私有请求使用 Authorization: Bearer，后接访问令牌。不使用 Cookie。
- 同源 Web 模式登录成功返回 `{user,expiresAt,refreshExpiresAt}`。**每次私有 API 请求均发送 X-MiShop-Session: web**，使用同源凭据，不发送 Authorization。两个令牌均为 HttpOnly Secure SameSite=Strict、仅限当前主机的 Cookie。JS、localStorage 或 sessionStorage 不保存令牌。使用相对 URL。Web 模式绝不回退至原商城的 Auth.js 身份。浏览器 POST 请求要求 Origin 匹配。HTTP 仅允许显式启用的本地开发场景，条件为 NODE_ENV=development、AUTH_URL 使用回环地址且 MISHOP_MOBILE_DEV_HTTP=1。

## 刷新与退出登录

调用 POST `/auth/refresh`，携带模式请求头，**不发送 Authorization**。Native 模式请求体为 `{"refreshToken":"..."}`，Web 模式为 `{}`。成功响应包含与登录相同的令牌及到期字段，但不包含 user。所有到期字段均为 UTC ISO 8601 字符串。访问令牌有效期最长 15 分钟。每次刷新成功均轮换刷新令牌，并受原始受跟踪会话的有效期约束（绝对期限 30 天、闲置期限 7 天）。冷启动时先刷新，再调用 GET `/me`。退出登录前应始终使用同一账号和设备。

每个会话同时只允许一个刷新请求处于进行中，包括跨 Web 标签页的情形（使用 Web Locks，仅广播到期时间）。获取锁后重新核对当前代次。在释放等待方之前，原子替换 Native 刷新令牌。退出登录或切换账号后丢弃迟到的响应。只有收到认证相关的 401 且刷新成功后，才将原始请求重试一次，并保留相同的订单幂等键。网络传输故障导致刷新结果不明确时，不得盲目重试刷新。重复使用已消费的令牌会撤销整个设备会话，包括并发刷新中获胜的那个会话。轮换结果不明确时应重新认证。

调用 POST `/auth/logout`，使用与刷新相同的模式、请求头和请求体，不发送 Authorization，即使访问令牌已过期也如此。成功响应为 `{"ok":true}`。现有 Bearer 退出登录流程使用 `{}` 时仍然有效。退出登录时清除本地状态。Web 退出登录会清除两个 Cookie。设备撤销、密码或会话版本变更、禁用、删除及到期都会使刷新失效。不得记录凭据，也不得将其放入 URL。

错误响应格式为 `{error}`。401 `invalid_refresh` 需要重新登录；私有资源返回 401 `authentication_required` 时允许刷新一次。400 `invalid_input` 表示输入格式错误或混用凭据，403 `origin_not_allowed` 表示不允许的 Web 上下文，429 `rate_limited` 表示触发限流，503 `service_unavailable` 表示基础设施不可用。不得循环重试。429 或 503 并不能证明会话已被撤销。

## 部署与验证

新数据库使用的唯一基线 `migrations/000-base-schema.sql` 已包含 `mobile_refresh_tokens`。初始化程序不会升级现有安装。如果旧数据库仅缺少此表，应在备份并获得批准后，只从基线复制该表的 CREATE TABLE 定义（要求已有父表 auth_sessions）。不得运行整个基线或修改现有会话。所有副本使用相同的部署命名空间、数据库、Redis 和 AUTH_SECRET。将 AUTH_URL 设置为规范的公开 HTTPS 源站地址。由受信任的代理终止 TLS，该代理须覆盖转发协议和主机请求头、拒绝异常主机，并且不得暴露内部 HTTP 监听端口。在链路追踪中脱敏 Cookie、Set-Cookie、Authorization 以及请求和响应体。Web 模式不启用允许凭据的 CORS。Native 模式要求请求不携带 Origin 或 Sec-Fetch-Site。不得将模式请求头视为身份凭证。

生产环境 Cookie 为 `__Host-mishop-access` 和 `__Host-mishop-refresh`，均使用 Path=/ 且不设置 Domain。请求同源私有媒体时也需要 web 模式请求头。OAuth 授权应保留在正常的 Auth.js 浏览器会话中，并在交换令牌时发送会话模式请求头。浏览器不携带该请求头、使用原有 Auth.js 二维码登录完成流程时仍继续使用 Auth.js。退出一个受跟踪的会话不会使另一台设备或独立的商城会话退出。跨标签页串行执行登录、轮换和退出登录。切换账号前结束旧会话。恢复请求前清除账号范围内的缓存数据。

单台设备每 300 秒允许轮换 12 次。请求还会按所提供的凭据以及全局维度进行限流。退出登录使用独立限流规则。轮换后的响应丢失可能导致客户端仍持有已消费的令牌。不得通过重放该令牌恢复会话。如果本地安全存储失败，应使用新返回的刷新令牌撤销会话，并要求重新登录。访问令牌过期时通过明确的刷新令牌退出流程退出登录。不携带模式请求头的旧版 Bearer 退出登录仍要求空 JSON 对象。Web 刷新令牌无效或缺失时返回 401，并使两个移动端 Cookie 过期。使用格式正确但未知的刷新凭据退出登录具有幂等性。传输配置无效时返回 503 `secure_origin_required`。

每个设备会话维护一条由 32 个随机字节生成的 SHA-256 摘要链，并按部署及客户端模式隔离。已消费令牌的摘要保留到受跟踪会话被删除为止。现有设备会话清理机制和外键级联删除负责移除这些摘要。重复使用令牌仅撤销相应设备。轮换不会延长原始绝对到期时间。访问令牌在到期或设备／账号被撤销前仍可使用。此设计遵循 [RFC 9700 §4.14 中关于刷新令牌轮换及重放的指导](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14) 和[浏览器 Cookie 前缀约束](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie#cookie_prefixes)。

如需进行可选集成测试，将 TEST_MOBILE_SESSION_DATABASE_URL 指向一个名为 `mishop_session_test` 的**新建空白**回环地址 MySQL 数据库，并将 TEST_REDIS_URL 指向可丢弃的回环地址 Redis 实例。两者都须使用专用的非默认端口。运行 `vp test src/modules/mobile-api/refresh.integration.test.ts`。测试会创建真实并发事务所需的表，并将这些表保留在可丢弃的测试数据库中。
