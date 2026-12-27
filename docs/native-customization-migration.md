# 独立 POD 设计库 → MiShop 原生定制迁移

该脚本是**可审核、默认只读的设计资源导入**，不是数据库合并工具。原 POD SQLite 文件保持不变，商城现有商品、用户、购物车、营销活动和订单表不参与导入。

## 1. 预检（无 MySQL 连接、无源库写入）

在 MiShop 目录，使用已备份或经授权的旧 POD SQLite 文件的绝对路径：

```sh
pnpm exec vpx scripts/import-legacy-pod.ts \
  --source /绝对路径/旧POD备份/pod.sqlite
```

脚本只接受旧 `pod_meta/pod_records/pod_media` 三表格式，使用只读一致性事务（不初始化旧库）。输出版本、可核对 SHA-256 计划摘要、每类数量、排除数量、设计转草稿数量、URL 改写数量、资源数量/字节总计和阻塞问题。报告不输出设计文本、私密资源 URL、二进制、密钥或连接字符串。没有任何默认 MySQL 连接，也不会自动执行迁移 027。

**范围：**

- 设计、素材类别和关系记录（不再导入旧设计类目）、字体、设计图片库及其实际引用的本地素材。保留原生记录/模板/图层/素材 ID、尺寸、条件、文件字节和资源标识；ID 分配器至少保留原来的 next_id。
- 旧发布状态统一转为未发布草稿，不自动绑定商城商品、发布、启动打印或结账。
- `/api/media/`、`/api/google-font/` 及等价旧 V1 文件地址改写为 `/api/customization/media/` / `/api/customization/google-font/`，设计导出路径同步。已复制的内置 `/pod-*` 静态资源引用保留。
- 仅复制上述设计/资源实际引用的 blob 和相应 media 元数据；不会扫描未引用买家照片、订单附件或其他历史上传字节。内容哈希键按字节核验；Google 字体路径哈希键保留，另算实际字节 SHA-256。
- 旧 `product`、`custom_activity`、`cart`、`orders`、历史导入任务及其商业数据不导入；附加商品选项/旧商品 ID 引用必须由操作者明确映射到 MiShop 商品，否则阻塞，绝不碰巧匹配相同数字 ID。
- 缺失/损坏/超限素材、未知远程资产地址、非本地资源、缺失资源类目等阻塞项需先在备份上审核与修复。不会从第三方网页补抓资源。报告最多列出 200 个问题标识，另显示完整阻塞计数。

## 已有 MiShop 数据库中的旧设计类别

新写入和新安装不再使用设计类别。它原本是 `customization_records` 中的 `custom_category` 集合及 `custom_template` 顶层 JSON 的 `category_id` / `categoryId`，不是独立 SQL 表或列。素材类别不受影响，旧设计包中的类别字段也会被忽略。已有设计更新或复制时会去除旧字段。

现有数据库如需一次性物理清理，先备份该库并停止应用与工作进程，确认目标库无误。以下事务只覆盖废弃类别集合和设计记录顶层两个字段，不修改设计 ID、模板、资源关系、订单或商品绑定；先检查影响、审核后再决定 `COMMIT`，否则 `ROLLBACK`。

```sql
START TRANSACTION;
SELECT next_id FROM customization_meta WHERE id = 1 FOR UPDATE;
SELECT COUNT(*) AS obsolete_categories FROM customization_records WHERE collection = 'custom_category';
SELECT COUNT(*) AS designs_with_obsolete_fields FROM customization_records
WHERE collection = 'custom_template'
  AND JSON_CONTAINS_PATH(payload, 'one', '$.category_id', '$.categoryId');
UPDATE customization_records
SET payload = JSON_REMOVE(payload, '$.category_id', '$.categoryId')
WHERE collection = 'custom_template'
  AND JSON_CONTAINS_PATH(payload, 'one', '$.category_id', '$.categoryId');
DELETE FROM customization_records WHERE collection = 'custom_category';
-- 检查影响行数和设计、资源、关联记录；确认后 COMMIT，否则 ROLLBACK。
ROLLBACK;
```

## 2. 审核后明确应用（不是自动执行）

实际导入前须备份目标 MySQL，确认插件仍未发布/未结账，已独立应用并核实 `027-customization-store.sql`。若目标原生 `customization_records` 已有任何记录，脚本拒绝导入；当前不支持合并非空定制库。不得为了通过检查而删除现有用户设计。

使用经过授权的目标环境变量 `DATABASE_URL`（不把它或密码放进报告、命令历史或仓库），明确目标数据库名和本次预检摘要：

```sh
pnpm exec vpx scripts/import-legacy-pod.ts \
  --source /绝对路径/旧POD备份/pod.sqlite \
  --apply \
  --target-db 已确认数据库名 \
  --expect-digest 预检报告64位SHA256
```

脚本重新预检源快照并比较摘要，检测目标表和空记录命名空间、事务锁定原生 ID 分配器，仅以 INSERT 新增；已存在的相同 media key 只有在 MIME、字节长度及 SHA-256 三者完全一致时可复用。任何碰撞、阻塞、摘要不匹配或读回不一致均回滚。程序不降级到其他数据库、不会创建/迁移表、不会覆盖旧记录。源库始终只读。目标写入事务完成后仅输出新增数量与 allocator 结果。

导入后的商品定制绑定必须通过 MiShop 自己的商品/SKU 管理与审核发布流程建立。用户/订单/库存仍为 MiShop 所有，不导入旧 POD 记录。

## 3. 后续 Teeinblue URL 导入

MiShop 里的原生 URL 导入器使用同一设计/资源模型及官方 Google Fonts 缓存。只创建原生未发布设计和授权资源，不创建旧 POD 商品或营销活动；不下载无关商品样机资产。服务端以已完成原始导入任务的来源标识和配置摘要做幂等，原始设计 ID 保留；明确补全只对原未发布草稿及缺失素材生效。结果的旧兼容字段 `campaignId:0, productIds:[]` 表示没有旧商业对象，界面不应显示旧活动或商品链接。管理员随后可在 MiShop 正常商品上关联审核过的设计。

## 测试范围

`src/customization/server/imports/legacy-pod-migration.test.ts` 使用独立合成 SQLite 和事务连接替身，验证读只模式、来源摘要、准确资源字节、无未引用媒体/商业记录、原生 ID 和草稿状态、目标冲突拒绝。无真实数据库导入。

`src/customization/server/imports/teeinblue-jobs.test.ts` 使用合成源配置及内存存储替身，运行实际任务协调、原生设计映射、重复导入和补全，验证不创建旧商品/活动/订单，并且不下载无关商品资源。

## 原生商品定制预览（同一商城）

商城产品关联设计并由有权限的管理员明确发布后，原生富预览快照冻结所选设计文档、实际关联资源类别和选项、模板及资源内容摘要。顾客在同域商品定制页面使用原生 POD 表单与 SVG 渲染逻辑；不再启动第二个应用、iframe、跨应用登录或旧商品记录。当前为平面设计预览，**不是商品样机或正式印刷结果**。

- 公开浏览器只收到渲染所需文档以及各自产品、发布版本专属的公开素材 URL；不直接取得私有资源路径、缓存选择或内部配置。
- 公开素材接口仅在该商品启用、已发布配置及源设计仍当前、快照验证/授权资源清单匹配时提供已获批准的本地媒体；每次响应校验 MIME、大小和实际字节摘要，未知/失效素材一律拒绝。禁止任意 URL、第三方素材获取和 DB 上传 SVG；已随应用发布的可信静态 SVG 可以保留矢量渲染。
- 使用相同原生条件和剪贴画验证引擎校验选中的 SKU、设计版本、模板及当前可见/必填字段。当前验证不生成订单、打印文件、价格、生产凭证或付款权限。
- 普通图片、文字/段落、图层、颜色、多个模板、条件和普通/分组剪贴画支持原生实时预览。上传照片、地图、音乐、外部服务及带费率规则的设计在此阶段不开放发布；日期或自选文字字体/颜色的实时效果可以显示，但尚未接入可信选择提交，界面明确提示并不提供验证按钮。当前所有复杂定制均不可结账。

`src/modules/customization/native-preview-rich.test.ts` 对合成多模板/条件/剪贴画进行快照结构、公开 URL 重写、精确资源集合、篡改/缺失/外部引用拒绝及实际原生条件验证测试。`scripts/test-native-rich-fixture.ts` 和 `scripts/test-native-rich-preview-browser.ts` 仅在受保护的独立合成 MySQL/浏览器环境验证真实同域商品页面，不操作用户数据库。

## 已执行的本地开发迁移（2026-12-25）

先在隔离 MySQL 中按已确认源摘要完成真实迁移与回读验证，再针对已确认的本机开发库在私有备份后执行 027/028；保留原 42 张表 1252 行，导入 7 个原设计、1,385 条设计资源记录、794 个校验媒体（二进制合计 18,703,785 字节），不导入旧活动/商品/订单。实际 MiShop 已认证页面读回所有 7 个原 ID；旧源目录保留。单一宿主的复杂条件预览、原生编辑器、模拟加购/真实隔离订单事务/300 DPI PNG 证明已分别经过实际 Chromium + 隔离 MySQL 回归；真实交易仍禁止。
