# 商城页面、数据与运营入口

商城页面、数据实体、业务职责与运营入口如下。真实支付和生产履约须按各自配置与安全边界启用。

## 发现与购买

| 商城入口                                                    | 业务所有者 / 数据                                                                                       | 后台与边界                                                                     |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `/{locale}`、共享导航、广告、楼层、视频                     | `modules/storefront/content`、导航/轮播/分类/楼层/视频表，以及实时商品岛                                | 运营配置 → 首页、视频、分类与标签；站内目标须归属于真实有效商品                |
| `/{locale}/category/{id}`、`/search` / `/{locale}/search`   | `modules/products` 商品目录和 Redis Search；MySQL 权威过滤、价格、库存                                  | 商品列表、分类与标签；搜索降级不假装完整智能搜索                               |
| `/{locale}/products/{id-or-slug}`、`/specs`、自定义介绍标签 | `dynamic_product_pages` 与 `dynamic_product_page_bindings` 的可用构建产物；无模板时按现有路由回退购买页 | 运营配置 → 商品介绍；商品编辑的静态图片 / 动态页面模式、标签关联和全屏草稿预览 |
| `/{locale}/products/{id-or-slug}/buy`                       | 商品/SKU、当前价格库存、规格图及静态分组；定制绑定及活动报价实查                                        | 商品列表 → 详情，SKU 编辑、共用图库及单SKU覆盖、预览、库存与统计               |
| `/{locale}/products/{id-or-slug}/reviews`                   | 真实商品评价、公开统计与可见评价列表                                                                    | 运营配置 → 评价管理；审核后事件失效                                            |
| `/cart`、`/cart/checkout`                                   | `modules/cart`、`services/orders`，本人地址、实时 SKU、订单事务及快照                                   | 当次报价、活动、库存、归属重新校验；不能由浏览器金额决定成交                   |
| `/orders/pay`、`/orders/pay/success/{id}`                   | 既有订单及支付账本                                                                                      | 正常渠道须独立配置、核价和验签；本机模拟不是真钱                               |
| `/orders`、`/orders/{id}`、`/orders/reviews`                | 本人订单、明细、售后、事件、评价                                                                        | 订单管理/售后管理；收货、退货、取消与支付按既有事务及权限                      |

## 账户、运营与定制

- `/user`、收藏、地址、`/account/profile`、隐私与设备管理：只读取/修改本人权限范围内数据，后端会话撤回及账号变更按[认证与会话缓存](auth-session-cache.md)执行；后台客户管理另有授权、脱敏与审计。
- `/admin`：运营总览及商品、订单、用户、行为等分析。商品详情另有单商品/SKU 统计。按所选日、月、年、区间显示对应聚合；实时库存不是历史订单量。行为分析只使用同意采集的事件，浏览量不是独立购买人数。
- `/admin/products`：商品列表，支持真实创建、导入、编辑、发布/下架。导入与普通编辑由服务端验证，旧商品/规格引用、并发版本和审计在事务中保护。商品结构、价格、库存、展示许可分别校验，不能用展示代替可购买性。
- `/admin/products/dynamic-details`：共享商品介绍资源；可与多个商品关联。有效使用范围、数字 ID、发布方式和安全边界见[商品介绍](dynamic-product-pages.md)。
- `/admin/customization/artworks`、`/admin/customization/customized-products` 及资源管理：原生设计、图层、素材、商品 SKU 绑定、发布及预览。独立定制生产能力不等同普通商品介绍，见[内置定制](customization.md)。
- `/admin/categories`、`/admin/home`、`/admin/videos`、`/admin/legal`、`/admin/product-launches`、`/admin/flash-sales`：运营内容及独立业务权限；真实变更后通知公共缓存和实时区。
- `/admin/system/admins`、roles、permissions、settings、`/admin/logs`：权限与敏感运维职责，见[独立权限](admin-permissions.md)、[日志诊断](diagnostics.md)。

## 共同约束

用户操作应区分导航与写入，加载骨架、空态、错误和失去权限不能被当作成功。真实购买链路保留 SKU 修订、库存锁、账本、归属校验及幂等与审计；不为促销、定制或手机端建立重复交易状态机。公共内容为事件式 ISR，个人及交易实时权限隔离。部署和验证只使用明确授权的素材、合成测试账号及隔离数据库，见[渲染与缓存](storefront-rendering.md)及[项目架构](architecture.md)。
