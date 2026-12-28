# Socket.IO 实时失效中心

- vp run dev:all / vp run start:all 已包含 socket 子进程；也可单独运行 vp run socket。Socket 默认只监听 127.0.0.1:3101；Next 使用精确同源 /socket.io WebSocket rewrite（禁用末尾斜杠，避免 Next 重定向）。若修改 MISHOP_REALTIME_PORT，Next 与 socket 进程须使用相同环境变量。正式反向代理需转发升级头并允许 WebSocket，禁止将 socket 内部端口直接暴露公网。
- 正式环境明确配置 AUTH_URL=https://商城域名，Origin 与 Host 必须匹配；没有合法配置时不签发票据、自动轮询。默认开发环境只允许本机 loopback 域名。禁止跨域 CORS/客户端直接指定 room。
- 浏览器同源 POST /api/realtime/ticket 得到20秒单次票据，Redis 命名空间复用部署/数据库标识。匿名仅商城房间，账户与后台总览房间根据 Auth.js 的有效设备会话、启用账户及数据库权限签发。支付按已验证的 userId 隔离。Socket 每60秒重新授权；已提交的会话撤销主动断开对应用户连接并废弃旧票据。
- Redis 只发失效信号，公开客户端仅收到 storefront；后台总览仅 overview；支付仅所属账户的 payment 字符串。订单号、支付状态、金额、客户信息、后台指标不进入 socket payload。支付收到失效仍需认证查询现有 ledger，绝不以推送作为成功证明。
- 商品发布/库存、运营内容、新品和秒杀、订单、已验证付款/退款、客户及售后成功写入后发布对应失效信号。公开页面更新既有数据接口、RSC 内容，保持滚动；不刷新整页。既有秒杀/活动计时逻辑保持。客户端共享一条连接，自动恢复、重连同步、可见性合并请求，断线使用原权威查询轮询。连接状态也保留低频安全刷新，避免 Redis 丢消息导致永久陈旧；后台标签页不轮询。
- 验收：独立临时 Redis + Next dev + 实际 Socket.IO WebSocket 升级，匿名 ticket 真实 200、外源 403、一次票据重放拒绝、合成管理员/两个用户房间隔离、额外 payload 拒绝、注销失效/立即断开。认证 grant 的传输用合成身份票据验证，未对实际用户、真实付款或生产环境发请求。正式 Next 使用同一 router upgrade handler；本轮未运行完整生产 Next build/start，部署时需要用实际域名测试升级和重连。无需安装新依赖。
