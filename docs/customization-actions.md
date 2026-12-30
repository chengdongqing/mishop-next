# 商品定制服务接口（Next.js Server Actions）

MiShop 使用具名、同源 Next.js Server Actions。定制业务操作直接接收类型化输入；各领域仍独立负责所属业务，仅公开或二进制传输需要 HTTP 接口。

设计库、分类、素材、剪贴画/资源、字体、图片效果、仅元数据的音乐、商城 SKU 投影和持久化导入任务使用 `src/customization/services/rpc-actions.ts`。服务端验证规范 DTO，编辑器渲染器的兼容逻辑属于 UI 适配器；适配器返回真实类型化成功数据，不伪造 HTTP 状态码、信息或时间戳。定制商品绑定、列表、详情、保存、发布、删除和商品图片导入使用 `src/services/customization-bindings.ts`。买家上传、预览验证、当前购买与费用报价使用现有具名 Action。后台设计预览使用临时本地图片和已授权的管理员图片效果接口，买家只使用其自身授权范围的上传接口。

## 安全与限制

每个后台 Action 独立核实 MiShop 会话和商品权限；读取需要商品读取权限，写入以及导入任务轮询/历史需要编辑权限。权限范围由服务器固定，不由调用者提供。保留 Next 的 Origin/Host 检查及跨站防护。JSON、直接类型化参数及 multipart 数据上限为 20 MiB；图片/字体上传保留 8 MiB 上限及文件签名、像素检查。Next Server Action 解码保留传输上限。公开预览严格限制在准确的发布修订版本、SKU 和 110000 字节。结构化错误保留 code、request ID 和字段问题，UI 不暴露原始服务器异常。取消本地等待不会取消已提交的服务器写入。

## 保留的 HTTP 接口

五个商品定制资源 GET 请求处理器：

- `/api/customization/media/[key]` 和 `/api/customization/google-font/[key]`：经授权的存储图片/字体字节；
- `/api/customization/public-preview/[productId]/[revision]/assets/[key]` 和 `.../mockups/[key]`：已验证发布资源版本与字节完整性；
- `/api/customization/buyer-uploads/[id]/preview`：经认证的所有者私有图片。

经授权的 `/api/admin/orders/[orderId]/buyer-uploads/[id]` 订单原始图片下载、签名生产 worker 领取/回调、支付 webhook 和认证 HTTP 协议仍使用请求处理器。二进制素材传输不经过 Server Action。设计 JSON 导出使用具名受保护 Action 和浏览器本地 Blob 下载。

## 验证

`vp test src/customization/server/api/rpc --run` 覆盖实际 UI 服务→具名 Action→授权业务合同、直接数据/大小验证、图片 FormData、跨站 Origin 和二进制路由清单。单元/组件回归覆盖定制购买交接及规范化文字回答。浏览器及数据库交互在独立环境验证，不修改真实商城数据。
