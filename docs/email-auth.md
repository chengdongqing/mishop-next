# 邮箱主账号和 GitHub OAuth

## 本地配置

运行迁移 `migrations/033-email-identity.sql`；已有账号 ID、角色、会话版本不变。原来的邮箱字段不被自动信任，必须重新验证。邮箱密码和邮箱验证码登录仅接受已验证邮箱。验证码登录不会自动注册。账号绑定手机号是可选项。邮箱注册及密码/验证码登录提交前需要同意用户协议和隐私政策；体验计划为独立的注册可选项，默认关闭，只有显式勾选才记录同意，可在个人中心随时关闭。手机号恢复/绑定需要单独的实际短信服务，当前未配置；不可把本地短信调试用于生产。

在项目根目录的 `.env.local` 填写：

- `SMTP_HOST`：邮件服务商的 SMTP 服务器
- `SMTP_PORT`：通常 465（直接 TLS）或 587（STARTTLS）
- `SMTP_SECURE`：465 对应 true；587 对应 false，仍强制 STARTTLS
- `SMTP_USER`、`SMTP_PASSWORD`：发信账号及其应用专用密码或 SMTP 凭据
- `SMTP_FROM`：已授权的发信邮箱，填写单一邮箱地址（如 `noreply@example.com`）或邮箱加显示名（如 `MiShop <noreply@example.com>`），不能只填显示名或多地址；默认使用服务商允许的发信账号。
- 不向日志打印邮箱验证码；只有明确打开 `AUTH_DEV_SMS_CODES=true` 才允许本地开发短信调试，不是实际短信。

GitHub：登录 GitHub → Settings → Developer settings → OAuth Apps → New OAuth App。Homepage URL 填 `http://localhost:3000`，Authorization callback URL 填 `http://localhost:3000/api/auth/callback/github`（启动端口不同则相应修改，线上使用真实 HTTPS 域名）。将 Client ID、Client Secret 填进 `AUTH_GITHUB_ID`、`AUTH_GITHUB_SECRET`，保存后重启开发服务器。未配置时 GitHub 图标不可用；OAuth 使用 state 和 PKCE，不按 GitHub 邮箱自动绑定本地账号，不授予任何管理员权限。GitHub 身份由稳定 provider account ID 识别。OAuth 请求 read:user 与 user:email 权限，读取 GitHub 官方 /user/emails 中唯一 primary=true 且 verified=true 的真实邮箱；仅当当前 GitHub 对应账号尚无邮箱且该地址未被任何其他本地账号占用时补全，不覆盖原邮箱，也不自动合并账号。原来已授权的账号可退出后重新授权；如果邮箱已占用或无法读取，登录不受影响，可在个人中心验证另一个未使用邮箱，随后通过找回密码设置密码。

Google：在 Google Cloud Console 创建 Web 应用 OAuth Client ID，将授权重定向 URI 设置为 `http://localhost:3000/api/auth/callback/google`（线上使用 HTTPS 域名）；填写 `AUTH_GOOGLE_ID` 与 `AUTH_GOOGLE_SECRET`，重启开发服务器。仅请求 openid/email/profile 认证范围。Google 身份以稳定 sub 字段识别；只在账号无邮箱且不存在邮箱冲突时补全 Google 权威已验证邮箱（Gmail / Google Workspace）；非 Google 托管邮箱仍须在个人中心通过 MiShop 邮箱验证码验证。不合并同邮箱的本地、GitHub、Google 账号，不授予管理权限。

### 微信与支付宝网站登录（生产资格待审核）

两者均要求已获对应网站登录能力的应用及正式 HTTPS 回调地址。当前未填凭据时按钮明确禁用。登录配置与微信/支付宝支付的商户密钥完全独立。

- 微信：[微信开放平台](https://open.weixin.qq.com/) 网站应用扫码登录，需网站应用 AppID、AppSecret 与通过审核的授权域。在 `.env.local` 填 `AUTH_WECHAT_ID`、`AUTH_WECHAT_SECRET`、`AUTH_WECHAT_ORIGIN=https://shop.example.com`；授权回调 `https://shop.example.com/api/auth/callback/wechat`。仅授权 `snsapi_login`，服务端换取 AppID 对应 openid，不使用 unionid 自动合并其他账号。腾讯官方客服说明（[个人主体申请限制](https://kf.qq.com/faq/170824QzAb2m170824e6Bfm2.html)）：2026-09-14 起个人主体不再支持创建新应用，网站应用还需对应主体及审核；现阶段不能承诺个人开通。
- 支付宝：[支付宝开放平台](https://open.alipay.com/) 创建应用并审核网站登录/用户信息授权能力，配置 `AUTH_ALIPAY_ID`、RSA2 应用私钥 `AUTH_ALIPAY_PRIVATE_KEY` 与支付宝平台公钥 `AUTH_ALIPAY_PUBLIC_KEY`（PEM 格式或单行转义的 \n），`AUTH_ALIPAY_ORIGIN=https://shop.example.com`；授权回调 `https://shop.example.com/api/auth/callback/alipay`。只申请网站授权 `auth_user`；官方网关 `alipay.system.oauth.token` 按 RSA2 签名请求并按原始响应字节验证签名，再采用 AppID + open_id（没有时 user_id）识别独立账号。[官方授权协议](https://developer.alibaba.com/docs/doc.htm?articleId=105656&docType=1&treeId=346)。个人可以注册部分支付宝开放平台应用，不等于网站登录这一具体能力肯定可获批，请以当前产品的实际申请页和审核结果为准。
- 两个授权域均只接受明确 HTTPS 根域名，需与 `AUTH_URL=https://shop.example.com` 完全一致，确保安全会话 cookie；不能使用 localhost 作为正式回调。状态由 Auth.js 原生加密 cookie 生成，短随机 nonce 通过 Redis 绑定该 cookie 与指定回调，仅一次有效（15分钟）；验证后恢复框架 state 并交由 Auth.js 原生校验后交换授权码。没有账号密码、手机号、邮箱或管理员权限自动绑定。实际资格、授权和生产凭据只能由用户自行申请和验证。

真实 SMTP 交付以及 GitHub / Google / 微信 / 支付宝授权交换需配置用户自己的服务凭据；隔离测试不产生外部邮件或真实 GitHub 账号。密钥不提交 Git。四种语言和深浅色主题使用现有全局设置。

## 回归

`bash scripts/test-auth-migration-fixture.sh` 启动仅供测试的随机端口 MySQL/Redis，验证原字段不变、邮箱验证码、手机号登录拒绝、会话撤销、OAuth 唯一关系及本地 SMTP，并自动清理。

## 个人中心第三方账号管理

个人中心可主动绑定/解绑 GitHub、Google、微信和支付宝，绑定必须完成对应平台授权，解绑直接由当前已认证的商城账号确认，不跳转第三方平台。绑定意图由 Redis 限时保存并与发起账号、会话版本、平台、Auth.js state 及 Cookie 绑定；真实回调仍校验原 Auth.js state、PKCE、OIDC nonce（Google）；微信及支付宝先经已有短 state 桥接规范化，再检查绑定意图与发起会话，使用原平台协议认证身份。授权完成后意图只能消费一次，失败/重复请求不得变为普通账号登录。已有归属的第三方身份不会转移或合并，邮箱不会被改写。只有仍具有另一可用登录方式（已验证邮箱及密码/SMTP，或另一已配置的第三方身份）才能解绑，成功后撤销所有旧会话，仅通过可信服务端续签保留当前会话；续签失败时要求重新登录。

## 登录设备管理

新库按 `vp run db:init` 自动执行 035；已有数据库须先备份并按增量迁移流程应用 `migrations/035-login-device-sessions.sql`。每次新的凭据或 OAuth 登录才生成独立随机会话 ID；不会按浏览器指纹推定设备。迁移前遗留的不含 ID 的 JWT 按原会话版本规则继续有效，在个人中心显示未登记提示，下次重新登录后才可列入管理。缺少表时新登录不得签发未登记 JWT；已登记 JWT 找不到有效服务端记录也必须拒绝。

在 **个人中心 → 登录与安全 → 登录设备管理** 可查看当前账号的已登记会话，包括粗粒度操作系统/浏览器、登录方式、登录/最近活跃/有效期，不额外保存原始 IP 或请求头。最近活动最多每五分钟刷新一次，仅用于会话安全，不记录页面内容。设备会话最长 30 天，退出设备后服务端立即移除该会话，令对应 JWT 失效。Worker 每日清理已过期记录；过期已登记会话即使尚未清理也无法认证。全局会话版本在密码变更、管理员禁用/强退或账号绑定状态变化的受保护操作中继续生效；第三方解绑只在可信服务器上下文中对当前设备进行安全续签，其他旧设备失效。
