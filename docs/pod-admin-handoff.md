# MiShop 管理员进入 POD 设计工作台（仅本地开发）

> 历史架构记录，已停止使用。MiShop 现采用单项目内置商品定制；以下跨项目配置、插件安装与演示流程不再适用。当前配置见 [内置商品定制](native-customization.md) 和根目录 `.env.local.example`。

这一阶段不复制 POD 编辑器，也不共享两个应用的会话 Cookie。MiShop 已验证的系统所有者，从已安装且启用预览的 POD 插件，使用一次性签名交换进入本机现有的 POD 设计库。设计编辑权限和数据仍由 POD 接口执行。**默认关闭；仅开发环境、明确同一 loopback 主机名、不同 origin 之间可用；不是生产 SSO。**

## 前置条件

- MiShop 已独立验收并部署插件注册表迁移 `025-plugin-registry.sql`；使用既有正式的系统所有者 Auth.js 登录。按 [POD 插件说明](pod-plugin.md) 安装并启用预览（管理预览模式不会启用定制交易）。
- 启动两个本人授权的本地开发项目。以下端口仅示例：MiShop `http://127.0.0.1:3100`、Shoppaas-POD `http://127.0.0.1:3000`。两侧需配置完全相同的可信 origin，且浏览器使用一致主机名；不要混用 `localhost`/`127.0.0.1`，不要配置域名、任意子域、路径、用户密码或中转 URL。
- 单独生成至少 32 字节强随机交换密钥，例如 `openssl rand -hex 32`，不要把现有 Auth.js secret、POD 密码或 POD Session 密钥当作交换密钥。密钥仅在两个本机服务端环境文件中配置，不提交版本库、不发送给浏览器或第三方。本次工作没有创建或读取实际联动密钥。

MiShop 服务端配置（**不要**公开为 NEXT_PUBLIC）：

```dotenv
MISHOP_POD_ENABLED=true
MISHOP_PLUGIN_REGISTRY_READY=true
MISHOP_POD_SSO_ENABLED=true
MISHOP_POD_HOST_ORIGIN=http://127.0.0.1:3100
MISHOP_POD_POD_ORIGIN=http://127.0.0.1:3000
MISHOP_POD_SSO_SECRET=<两端一致的单独随机密钥>
```

Shoppaas-POD 服务端配置：

```dotenv
POD_MISHOP_SSO_ENABLED=true
POD_MISHOP_HOST_ORIGIN=http://127.0.0.1:3100
POD_MISHOP_POD_ORIGIN=http://127.0.0.1:3000
POD_MISHOP_SSO_SECRET=<两端一致的单独随机密钥>
```

启用 POD 联动时，POD 的本机无密码自动管理员模式主动关闭，避免设计人员借由 loopback 免登录机制获得全部管理权限。独立 POD 管理员仍可使用其明确配置的正常密码登录（本次没有更改现有密码或账户）。关闭 SSO 时保留原有独立登录行为。配置失误时停用联动并重启本地开发服务即可回退；不要改变实际业务账户配置。

## 实际操作

1. 浏览器访问 MiShop 配置的本地 origin，以系统所有者身份登录并打开 `/admin/plugins`。
2. 确认插件版本兼容、已经安装并启用预览，且本机联动配置有效。点击「打开设计工作台」。MiShop 通过 POST 校验浏览器来源、已验证的 Auth.js 会话和当前数据库中仍有效的系统所有者权限。
3. MiShop 服务端从真实会话取得 actor，生成一次性签名断言，并返回自动表单 POST 到配置的 POD `/api/v1/auth/mishop/exchange`。正常情况下无需再填写 POD 密码，进入现有 `/artworks` 设计库。若断言已过期、已使用、POD 配置不一致或请求无效，重新从 MiShop 发起，不复制链接或令牌。
4. 可以编辑设计及其所需的设计资源。不能使用这个设计人员会话访问订单后台、修改商城设置、发布营销活动或管理完整 POD 商品。需要执行这些独立管理员操作时使用其正常独立管理员登录。待正式业务授权设计好后，再增加专属可委派 MiShop POD 编辑权限；本阶段只允许系统所有者发起。
5. 关闭插件或部署总开关就不再发放新断言。已发放的短期 POD 设计会话需要在 POD 退出或等待到期；本阶段没有每请求回查 MiShop 会话或跨应用即时注销。在生产使用之前须完成专属角色授权、即时撤权/会话注销、跨域 HTTPS 与密钥轮换、审计、租户边界、安全评审。

## 安全契约 v1

- HMAC-SHA256 签名载荷为 base64url JSON，固定 `v:1`、`iss`、`aud`、`sub`（来自已验证的 MiShop 会话）、`scope:"pod:design-admin"`、`iat`、`exp`、随机 `jti`、`returnTo:"/artworks"`。有效期 30 秒，POD 验证精确可信来源、目标、时效与签名，并一次性消费 `jti`。任何浏览器提交的用户编号、权限、返回 URL 都不会被信任。
- 断言只经独立 top-level form POST body 传递；不会写入地址栏、查询参数、本地存储、Auth.js cookie 或日志。MiShop 响应 `Cache-Control: no-store/private`，CSP 限制表单目标和 nonce 脚本，`Referrer-Policy: origin` 仅传递来源 origin（不含路径或断言），禁止页面嵌入帧。POD 返回短期独立 HttpOnly scoped staff Cookie，而非普通 POD 完整管理员 cookie。
- 浏览器 Origin 并非凭据；POD 必须验证断言签名及受众并拒绝重放，即使请求来自配置端口。设计人员权限由 POD 服务端接口逐项检查，不依赖是否隐藏导航菜单。
- 既有 MiShop 普通购物、订单、账号，以及关闭联动时独立 POD 的密码登录均不修改。这个入口不创建商品、支付、订单或生产任务。

## 验证

`vp test src/modules/plugins/admin-handoff.test.ts src/app/admin/plugins/pod/launch/route.test.ts`：开发配置、POST 来源、当前所有者、已启用插件、签名格式、过期时间、唯一 nonce、未暴露密钥和不可信请求字段。POD 接收端单独验证一次性消费、过期、签名与权限隔离；完整浏览器检查使用隔离项目和合成凭据，不访问业务数据库或真实用户会话。
