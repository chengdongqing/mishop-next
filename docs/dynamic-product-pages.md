# 动态商品介绍

## 编辑与保存

- 运营配置 → 商品介绍（`/admin/products/dynamic-details`）为全局共享资源库。独立新增、编辑采用正常后台路由；商品详情的每个动态标签可在不离开商品草稿的全屏弹窗中新增/编辑资源，保存回填当前标签。各商品以有序标签选择可用页面；同一资源允许多个商品引用。删除商品标签只解除关联，不删除资源；被引用资源不允许直接删除。
- 编辑器支持导入单个 TSX、JSX 或 HTML 与可选独立 CSS 文件，也可直接编辑；Tailwind 与普通 CSS 共用构建链路。代码编辑、格式化、查找替换、撤销重做、自动构建与本机账号级编辑偏好均为后台操作，不会自行保存或改商品。源代码、CSS 和构建产物 `{js,css,html}` 存入 MySQL。
- 资源保存需要商品读取、编辑和发布权限；服务器重新验证构建产物、输入限制与修订号，在事务内将通过验证的内容存为可用快照。无需额外发布按钮。失败不替换已有可用内容。已有商品引用该资源时，保存成功触发公共商品路由按事件失效；新关联直至商品保存才生效。
- 商品详情全屏预览读取未保存静态分组、图片顺序和动态标签名称/顺序，使用所选资源已保存产物；不修改商品、库存、订单或交易。未绑定标签与不可用资源明确提示。静态/动态商品及 SKU 预览是不同展示区域。

## 渲染与安全边界

- 编辑器与商品详情动态预览均复用双层 opaque sandbox iframe，内层以 Shadow DOM 隔离样式。CSP 限制可用媒体和拒绝任意网络脚本、连接及表单；图片可使用任意域名的 HTTPS 地址或内嵌图片，视频仍限指定目录。允许的媒体来源由 `src/modules/admin/dynamic-page/media-policy.ts` 管理。后台预览不让上传的代码访问管理页面。
- 前台已发布页面不使用 iframe：通过服务端严格校验后的 HTML 快照及 open Shadow DOM 渲染，浏览器加载同源已验证的 React 产物（`/api/public/dynamic-story/{id}/{sha256}`）；只有公开商品关联的可用资源才允许访问对应模块。源代码与用户构建产物不在 Node 执行。Shadow DOM 只隔离 CSS，不提供 JavaScript 安全沙箱；动态代码仅限可信管理者维护，不能开放给不可信用户。
- 商品介绍根页、参数及普通自定义标签均按相关变更事件失效，无定时重建；实时价格、库存及交易查询不依赖静态结果。
- MySQL `dynamic_product_pages` 内部保存源稿和可用快照，`dynamic_product_page_bindings` 管理商品与标签关联；修订号用于乐观并发，而非版本历史。仅在明确检测到缺少结构且为开发环境时，允许当前浏览器会话的本地草稿 fallback；数据库故障或权限不足不降级到会话草稿。

## 构建与部署

`pnpm run build` 生成并保留 `scripts/dist/dynamic-page-editor/assets.json`，供受保护预览及服务器构建校验读取。运行时校验还直接调用 `typescript-compiler-api`（TypeScript 6 的 JavaScript 编译器 API）与 `tailwindcss`，代码格式化调用 `vite-plus/fmt`。这些工具当前由项目工具链依赖提供；部署应确保其可用，不应假设仅安装生产依赖即可使用编辑器或通过产物校验。裁剪部署需单独核验，不以构建成功替代运行时验证。

## 数据库结构

全新空库只通过 `db:init` 使用 `migrations/000-base-schema.sql`，其中包含动态模板、整数自增页 ID 与多标签关联结构。已有业务库不得重放基线；备份后审核需要的定向兼容改动。

对于关联数据缺失、且结构兼容的数据库，先核查商品与资源关系。以下为将已发布资源补入缺失 `overview` 标签的定向修复参考，须备份并审核后执行；不是初始化步骤。

```sql
INSERT INTO dynamic_product_page_bindings(product_id,slot,label,sort_no,page_id,updated_by)
SELECT p.id,'overview','概述',0,d.id,COALESCE(d.published_by,d.updated_by)
FROM products p JOIN dynamic_product_pages d ON p.detail_template=CONCAT('dynamic:',d.id)
WHERE d.published_data IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM dynamic_product_page_bindings b
    WHERE b.product_id=p.id AND b.slot='overview'
  );
```

原 UUID→整数 ID 的有状态数据迁移仍由 `scripts/migrate-dynamic-page-ids.ts` 负责，保留备份、预览和显式确认；不要用全新基线替代数据迁移。

## 验证

- `MISHOP_DYNAMIC_EDITOR_TEST=1 bash tests/scripts/test-dynamic-page-editor-fixture.sh`：临时克隆、合成商品和权限数据、真实 Next dev 浏览器入口，无业务数据。
- `MISHOP_DYNAMIC_PAGE_DB_TEST=1 bash tests/scripts/test-dynamic-page-persistence-fixture.sh`：新建临时 MySQL 容器与随机端口，仅隔离数据，验证模型、权限、构建校验、并发和产物存储，结束清理。

## 资源分页与使用

资源库支持列表/卡片视图，并在浏览器记忆选择；两者共用搜索、服务端分页、编辑和引用保护。资源库默认每页 12 条，可切换 24、36、48；商品页选择器每次最多读取 10 条，按模板名远程搜索，并支持单独读取当前选中数据。标签资源使用正整数页面 ID，展示标题与访问路径独立；翻译仅作用于标签标题，不改变路径或资源标识。

动态介绍源代码内的自定义文字不是数据库运营翻译字段，不会自动翻译。若需要页面内容本身的四语展示，必须在模板中明确维护内容及相应逻辑。
