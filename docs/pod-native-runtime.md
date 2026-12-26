# POD 原生运行时预览桥接 v1

> 历史架构记录，已停止使用。MiShop 现采用单项目内置商品定制；以下跨项目配置、插件安装与演示流程不再适用。当前配置见 [内置商品定制](native-customization.md) 和根目录 `.env.local.example`。

[商城本地简化投影](pod-file-bridge.md) 支持安全的文字/颜色/单选交易数据模型。复杂多模板设计不要扁平化进这个模型：使用本文件的 **POD 原生预览运行时**。

此方案导出已发布的原始 V1 CampaignDetail 选定商品快照、设计结构和授权资源，使用已有 Shoppaas-POD 买家表单、条件引擎、SVG 和实际效果栅格化。MiShop 验证发布状态、商品/规格绑定与 SHA-256 版本后只生成显式可信运行时链接；不是复制另一个编辑器，不进行跨站会话交换，不创建商城绑定、购物车或订单。使用单独的正常链接打开预览，不收集买家跨站身份，不把预览结果充当印刷凭证。

## 1. 在 POD 项目生成合成预览包

在 `shoppaas-pod` 项目内运行：

```sh
ROOT=$(mktemp -d /tmp/pod-runtime-example-XXXXXX)
mkdir -p "$ROOT/artifacts" "$ROOT/data"

node --experimental-strip-types scripts/seed-portable-runtime-fixture.mjs \
  --apply --out-dir "$ROOT/artifacts"
```

这只生成合成的两模板、单选动物、分组剪贴画及条件文字设计，图像为本地新生成的简单形状；不接触用户真实活动。将命令打印的 `revision` 值保存。合成活动 ID 为 910001，POD 商品 ID 为 910002，未包含交易价格/库存承诺。

独立启动 POD 开发服务（不要使用真实数据库）：

```sh
POD_DATA_DIR="$ROOT/data" \
POD_RUNTIME_ARTIFACT_DIR="$ROOT/artifacts" \
DATABASE_URL='' POD_ADMIN_PASSWORD='' POD_GOOGLE_FONTS_API_KEY='' \
npm run dev -- --hostname 127.0.0.1 --port 3101
```

如果使用实际环境运维部署，应通过正常权限和安全配置进行，不要照搬测试数据库环境变量。

## 2. 导出实际有权访问的已发布设计

用现有 POD 发布接口获取选定已发布活动的 DTO（下面是本机示例，不能导出草稿或未经授权的资源）：

```sh
curl --fail --silent --show-error \
 'http://127.0.0.1:3101/api/v1/storefront/campaigns/123' \
 --output /tmp/published-campaign.json
```

准备有权使用的本地静态 PNG/JPEG/WebP 图片和 WOFF/WOFF2/TTF/OTF 字体。每个原始本地引用（包括必要样机、剪贴图、字体）必须明确对应指定资源根目录中的相对文件，例如：

```json
{
  "/api/media/approved-local-image-id": "product.png",
  "/api/media/approved-local-font-id": "font.woff2"
}
```

不支持从第三方网站自动下载、写入原始 URL、SVG 脚本、动画图片或 data URL。一旦授权清单缺失、来源不匹配、文件超限，预检失败。先预检，然后明确应用：

```sh
node --experimental-strip-types scripts/export-pod-runtime.ts \
 --campaign-file /tmp/published-campaign.json --pod-product-id 456 \
 --asset-manifest /tmp/authorized-runtime-assets.json \
 --asset-root /绝对路径/已授权资源

node --experimental-strip-types scripts/export-pod-runtime.ts \
 --campaign-file /tmp/published-campaign.json --pod-product-id 456 \
 --asset-manifest /tmp/authorized-runtime-assets.json \
 --asset-root /绝对路径/已授权资源 \
 --apply --out-dir /绝对路径/新的或已存在运行时包目录
```

运行时包由 `<designRevision>.json` 与 `assets/<sha256>.<ext>` 构成。同一内容产生同一设计版本；重新应用只复用同字节文件，不覆盖不同内容。可将整个包由操作者复制到明确配置的 POD 运行时目录，**不是商城公开目录**。预览端只读取该目录中精确摘要地址的文件，资源按内容哈希验证后提供。

## 3. 在 MiShop 验证并打开原生预览

在 `mishop-next` 目录，运行只读链接生成器（请替换 ARTIFACT 与 REVISION）：

```sh
pnpm exec vpx scripts/inspect-pod-runtime.ts \
 --artifact /绝对路径/ARTIFACT.json \
 --runtime-origin http://127.0.0.1:3101 \
 --campaign-id 910001 --pod-product-id 910002 \
 --revision REVISION
```

实际有规格的 POD 商品需要明确指定 `--pod-sku-id`，必须为该发布快照中的有效规格。运行时 origin 只接受操作者指定的 HTTPS 或本机 HTTP origin，不接受任意用户 URL、认证信息、路径、查询参数或 iframe 注入。命令输出可信预览 URL，打开即可使用原生 POD 运行时。该命令不会安装或启用插件。商城若在页面中展示此链接，必须经过现有店主插件生命周期/预览启用检查；不将它注册为可购 SKU。当前实现没有自动 iframe、跨站用户会话、签名下单握手或订单接入。

MiShop 内的 [交叉测试合成 artifact](examples/pod-runtime-rich-fixture.json) 是实际 POD 导出器生成的 JSON，可验证哈希协议；它没有随仓库铺放真实资源，需用第 1 步在 POD 配置运行时包。

## 支持/停止矩阵

| 功能                                                              | 原生运行时桥接 v1                                            |
| ----------------------------------------------------------------- | ------------------------------------------------------------ |
| 已发布活动指定商品、指定 POD SKU、精确设计版本                    | 支持；强制匹配、草稿拒绝                                     |
| 原有多模板、文字、条件、普通/分组剪贴画、共享图片、颜色、样机位置 | 使用 POD 自身运行时，保留源设计结构及本地资源 ID             |
| 已明确授权的本地位图/字体、实际效果预览                           | 支持本地内容哈希资产与原生 SVG/Canvas 预览；不是正式打印证明 |
| 原生条件答案校验                                                  | POD 纯校验复用既有条件与选项解析；当前只返回预览可见性       |
| 上传客户照片、地图、音乐/外部服务、额外商品/收费、未授权资源      | 初始桥接拒绝或未开放；不静默删除问题图层                     |
| 店主插件安装/启用、商城普通购物车/订单                            | 各自仍归商城现有模块                                         |
| 复杂设计的正式打印文件、商城交易、付款、履约与跨站认证            | 未开放；预览仅供验证，不能作为下单凭证                       |

此前导入的真实 TeeInblue 人物/宠物活动含部分上传、复杂模板或其他未支持功能时，应保留原活动并明确预检失败，不删除源图层或改成残缺打印订单。

## 4. 可选原生定制选择交接（仍不可交易）

默认预览不导出买家数据。操作者可以显式设置 POD 服务环境变量 `POD_RUNTIME_SELECTION_EXPORT=true`，再从原生表单的「导出定制选择（待验证）」按钮下载 `pod-selection.json`。这个文件只包含活动、商品、规格、设计版本、模板、图层 ID 和允许的买家选择文字/选项 ID/颜色；不是订单，也不包含客户端价格、资源 URL、打印几何或渲染结果。

在可信 POD 服务侧，使用**专用于此交接的 Ed25519 密钥**（不是管理员 SSO 密钥），验证精确已发布 artifact、本地资源字节及原生条件和必填规则。只在受控目录处理买家文件，不把私钥上传、提交到代码仓库或发给浏览器。以下是离线合成测试流程，真实部署应由运维管理密钥并限制访问：

```sh
umask 077
node -e 'const {generateKeyPairSync}=require("node:crypto"),{writeFileSync}=require("node:fs"); const {privateKey,publicKey}=generateKeyPairSync("ed25519");writeFileSync(process.argv[1],privateKey.export({type:"pkcs8",format:"pem"}),{flag:"wx",mode:0o600});writeFileSync(process.argv[2],publicKey.export({type:"spki",format:"pem"}),{flag:"wx",mode:0o600})' \
 /受控目录/pod-handoff-private.pem /受控目录/pod-handoff-public.pem

# 从 shoppaas-pod
node --experimental-strip-types scripts/sign-pod-runtime-selection.ts \
 --root /授权运行时包目录 --selection /受控目录/pod-selection.json \
 --key-file /受控目录/pod-handoff-private.pem --issuer pod-demo --audience mishop-demo \
 > /受控目录/pod-handoff.json
```

10 分钟内，在 MiShop 可信服务侧，用操作者事先批准的 artifact、精确宿主及 POD SKU 绑定、可信公钥验证签名。以下仅输出预览 lineKey/版本，不输出买家文本、不写数据库：

```sh
pnpm exec vpx scripts/verify-pod-selection.ts \
 --artifact /授权运行时包目录/REVISION.json \
 --handoff /受控目录/pod-handoff.json \
 --public-key /受控目录/pod-handoff-public.pem \
 --issuer pod-demo --audience mishop-demo --revision REVISION \
 --campaign-id 910001 --pod-product-id 910002 \
 --host-product-id 100 --host-sku-id 101
```

存在规格时必须明确提供 `--pod-sku-id`。真实宿主绑定来自已批准且启用的插件配置，不得使用买家自填绑定。该文件模式由人工/服务操作方交接，**没有跨站自动回传、会话绑定或防重放交易授权**。签名仅证明原生服务验证过选择，且收件人/版本匹配；绝不证明付款授权或正式打印结果。依赖条件、多模板、普通/分组剪贴画、文字和简单颜色受原生条件验证；自选字体、文本颜色、日期，以及任何尚无可靠生产资源解析的个性化字段暂拒绝交接。

MiShop `verifyNativeHandoff()` 返回服务端重建的不可变预览 snapshot 和 lineKey，并固定 `checkoutAllowed:false`。归档实际发布 artifact 及资源字节（以其 SHA-256 版本定位）是以后生产证明的必要条件；目前未接入订单。后续正式生产须实现受控服务渲染，使用同一原生模板/条件、授权字体及静态资源，在实际印刷尺寸和 DPI 下生成**各打印区域独立 PNG**，归档打印文件 byte digest、renderer revision、selection digest 和 asset digest，验证面积/尺寸/DPI/绑定/文件完整性及签名；经批准的本地资源、价格/库存、插件生命周期、用户会话一次性授权、真实订单幂等性也必须一并检查。接口 `NativePrintProofV1` 仅定义待实现证据结构，当前不接受任何“已验证”打印凭证，不存在生产或付款入口。

## 5. 自动买家定制交接（可选；默认禁用）

不需要手工下载文件。此模式仍然只是**定制验证与引用**，不是正式打印/付款。MiShop 从自己的明确配置读取 host 商品、SKU 与已批准 POD artifact 的绑定，校验店主插件生命周期和有效宿主商品。使用短期 Ed25519 单次挑战进入独立 POD 原生 iframe；POD 使用真实原生条件/选项/必填规则，验证本地资产哈希，保存自己的不可变定制快照。POD 返回签名的随机 customizationId、版本和快照/选择摘要。商城仅保存引用和签名收据，不保存买家原始答案、打印配置或 POD DB 数据。Host 校验签名、浏览器 HttpOnly 挑战 Cookie、精确 origin/source 及 SKU/revision，拒绝重放。两侧共享的是协议，不是库表。

操作者准备两个独立、真实路径（macOS 使用 `realpath`）、权限 0700 的**非 web 公开目录**，各自保存自己的记录。使用两套专用 Ed25519 密钥，与管理端 SSO 和离线交接签名密钥区分。生产部署使用真实独立 HTTPS origins（不允许任意站点 URL），并在反向代理配置精确 Host/HTTPS、流量限制、日志不记录挑战及输入、目录备份/访问权限及过期挑战清理；下面仅是测试配置。私钥不应存在浏览器、URL 或代码库。提交时只使用各自同源 API。保持交易入口禁用。

POD 服务环境变量：

- `POD_BUYER_HANDOFF_ENABLED=true`
- `POD_BUYER_HOST_ORIGIN=http://127.0.0.1:3100`
- `POD_BUYER_RUNTIME_ORIGIN=http://127.0.0.1:3101`
- `POD_BUYER_HOST_PUBLIC_KEY_FILE=/受控绝对路径/host-public.pem`
- `POD_BUYER_PRIVATE_KEY_FILE=/受控绝对路径/pod-private.pem`
- `POD_BUYER_STORAGE_DIR=/POD独立真实路径/records`
- `POD_RUNTIME_ARTIFACT_DIR=/POD授权运行时包目录`

MiShop 服务环境变量：

- `MISHOP_POD_BUYER_HANDOFF_ENABLED=true`
- `MISHOP_POD_BUYER_HOST_ORIGIN=http://127.0.0.1:3100`
- `MISHOP_POD_BUYER_RUNTIME_ORIGIN=http://127.0.0.1:3101`
- `MISHOP_POD_BUYER_PRIVATE_KEY_FILE=/受控绝对路径/host-private.pem`
- `MISHOP_POD_BUYER_RUNTIME_PUBLIC_KEY_FILE=/受控绝对路径/pod-public.pem`
- `MISHOP_POD_BUYER_STORAGE_DIR=/MiShop独立真实路径/records`
- `MISHOP_POD_BUYER_BINDINGS_FILE=/受控绝对路径/approved-bindings.json`

配置文件是已批准宿主商品与发布 artifact 的明确绑定数组，例如：

```json
[
  {
    "hostProductId": 154,
    "hostSkuId": 103,
    "campaignId": 910001,
    "podProductId": 910002,
    "designRevision": "替换为真实的64位artifact摘要",
    "artifactFile": "/MiShop本地批准的artifact副本/REVISION.json"
  }
]
```

POD 有有效规格时必须包含 `podSkuId`。绑定文件的每条记录都是明确的 **native-only SKU**：普通加购/交易被禁止，即使运行时或插件暂时关闭也不会降级成普通购买；未绑定 SKU 不受影响。启用交接但绑定文件缺失、配置损坏时拒绝交易，修复配置后再开放。MiShop 不需要 POD 媒体文件或 POD DB，只持有经过审批的 artifact JSON 版本用于校验。通过店主插件启用预览，打开 `/products/154/buy?sku=103（旧独立页面已移除，历史跨项目交接说明不适用于当前实现）`（实际使用真实绑定）。点击打开原生定制，填写后点「确认定制并返回商城」。成功后商城展示独立 customizationId；没有加购、下单、支付或印刷证明。挑战 10 分钟有效且仅可消费一次；失效或提交失败须重新打开，不能重用旧凭据。未经验证的 iframe 消息、非匹配源窗口、不匹配商品/版本、修改答案/价格、未授权资源都不能产生可信交接。
