# RenderLattice（暂定）：MiShop 设计与模型渲染引擎分离、开源和迁移规划

> 状态：规划 / 待 James 审阅。依据当前 MiShop 工作树和已有测试、实现进行静态审计，不代表本轮重新执行过所有测试。本文只规划，不移动源代码、不修改数据库、不发布仓库、不注册名称、不上传任何资产。正式开源须另行获得 James 对代码、资产、许可证和发布目标的明确批准。
>
> 工作代号 RenderLattice（渲染晶格）及候选 npm 包名 `renderlattice`，尚未确认商标、GitHub 组织/仓库名和 npm 包名/可选 scope 的可用性。初步名称搜索未发现同名编辑器库，但存在通用 RenderLattice 方法名；不能据此推断可注册、可用或无商标风险。

## 1. 结论与目标

**最有价值的开源对象不是 MiShop 定制系统，而是面向中立图层数据的 2D 场景渲染与编辑能力。** MiShop 可以作为经过真实商业场景验证的第一个私有消费者，开源引擎则不应知道任何商城、订单、SKU、数据库、鉴权或上传地址。

当前代码不需要推倒重来：

- 已有独立的 SVG 与原生 Canvas 主渲染路径、插件注册表、原生 SVG 不可用时不回退的 Canvas 场景；Canvas 高级材质和模型透视由 GPU 优先、Canvas 2D 降级。
- 已有多图层文字、曲线、段落、图片纹理、日历、霓虹、裁剪、遮罩、变换、选择交互、缓存、跨画布参考及离屏捕获的真实实现，应保留这些资产与经用户验证的行为。
- 当前的接口是「MiShop + React 适配器」级别可插拔，并非框架无关的引擎 SDK。Canvas 的输入仍包含 `IArtworkLayer` 及电商业务属性；SVG 与 Canvas 的图层入口也不是同一份可独立序列化的中立场景。
- 当前模型编辑器已具备 `NativePerspectivePainter` 的 WebGL / 2D 网格双实现；前台效果图捕获另有一套 GPU-only warp，迁移前应将不同入口的能力、输出与失败策略列明并逐步统一。**不得误宣称所有产品效果导出已经支持相同的 2D 降级。**
- 生产印刷具有单独的 SVG、字体、图片、区域及订单复现协议。它不是 Canvas 的兼容回退，不能以通用预览默认引擎或新插件替换生产协议。

**目标**：第一阶段在 MiShop 内部形成可构建的独立库边界，并用适配器继续运行两种引擎；第二阶段形成不依赖 MiShop 或特定 UI 框架的 SDK 与完全原创示例；第三阶段在审核批准后才建立干净的公开仓库，分发可安装的版本。

**非目标**：开源整站、移植完整商品定制业务、重写现有订单/印刷协议、建设通用 3D 建模工具、宣称 PDF/印刷工业级一致性、强行将所有绘制放进 Worker、制造未经验证的巨大 API。Canvas 2D / SVG 是两个独立的主渲染器；WebGL 是可选的局部特效加速后端，不等于第三套完整编辑器。首版不承诺全 SVG 标准、任意 3D mesh、绝对像素一致或全浏览器字体完全同形。

---

## 2. 现有实现审计（以仓库目录为准）

为便于查找，下文用：

- **C** = `src/customization`
- **A** = `src/customization/components/ArtworkCanvas`
- **R** = `src/customization/rendering`
- **E** = `src/customization/features/(admin)/artwork-editor`
- **M** = `src/app/admin/customization/customized-products/[id]/pod-model-editor`
- **F** = `src/customization/features/native-product-preview`
- **P** = `src/modules/customization`

### 2.1 现有主要调用链

**设计编辑器与预览**

```text
后台/前台全局配置 + EditorEngineProvider（局部切换与 GPU 对比开关）
  → contexts/artwork-engine.tsx
  → R/engines.ts → RendererRegistry / RendererPlugin
     ├─ SVG Surface → SVG layer adapter / ArtworkMockup / SVG controls
     └─ Canvas Surface → NativeCanvasSurface + NativeArtworkLayer
        → describeNativeArtworkLayer → NativeScene / SceneLayer.prepare(signal)
        → native-renderer.mountNativeCanvas
        → 2D text / image / calendar / neon / material（GPU 或 2D）
        → 合成、辅助线和交互控件、frame publish
  → Canvas Reference / SVG Reference → 商品样机、缩略预览
```

**商品模型编辑器与透视**

```text
M/mockup-canvas/index.tsx → EngineAdapters
  ├─ SVG：M/campaign-layer / SVG Reference / CSS 透视、遮罩与 React 控件
  └─ Canvas：M/model-composition-canvas.tsx
       ├─ model-artwork-sources → ArtworkMockup（异步源画面）
       ├─ 本地绘制图层 → mask → NativePerspectivePainter / GPU 或 2D mesh
       └─ model-canvas-interaction + model-control-paint
            → 同一单应矩阵的命中、反投影和控制点
前台 NativeMockup / CanvasMockup → 商品布局和相同源画面（部分透视由 CSS 包装）
前台效果图 captureEffectPreview → P/native-mockup-raster.ts（独立 GPU warp）
旧定制图片 createCampaignImage → createArtworkPaintSource + NativePerspectivePainter
```

**离屏捕获与生产**

```text
createArtworkCanvas 选择捕获 adapter
  ├─ SVG：createArtworkSvg.tsx（React mount + SVG 序列化）
  └─ Canvas：createNativeArtworkCanvas.ts（原生图层描述 + 严格资源验证）
  → createArtworkImage / createCampaignImage / NativeArtworkRasterBridge
  → 前后台设计快照、预览和效果图（业务决定用途、分辨率与权限）

独立生产链：
订单/打印任务 → PrintPlan + renderProfile → production-render/[eventId]
  → ProductionRenderer（明确使用 ArtworkMockup SVG及嵌入字体/图像）
  → SVG检查 / 真实尺寸像素输出 → 浏览器 worker / 印刷记录与权限
```

### 2.2 逐模块边界与迁移动作

| 区域与真实代码                                                                                                                                                                                                                                     | 已具备                                                                                              | 当前耦合 / 风险                                                                                                                                                                         | 拆分动作与目标归属                                                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `R/engine-contract.ts`、`engines.ts`、`svg-engine.tsx`、`canvas-engine.tsx`                                                                                                                                                                        | 强类型注册，重复/缺失后端报错，Surface、Reference、控件位置与共享帧策略                             | 合约使用 React ComponentType/ReactNode/CSSProperties；ID 来自 `src/contexts/artwork-engine.tsx`，固定商城两个引擎                                                                       | 普通 TS registry、capability 和 session lifecycle → core；React 组件合约 → react；MiShop 选择策略留应用，不对 enum 做硬绑定                                                                                                  |
| `A/native-scene.ts`、`paint.ts`、`NativeCanvasSurface.tsx`、`NativeArtworkLayer.tsx`、`native-artwork-layer.ts`                                                                                                                                    | 有序图层注册、视图更新、异步准备、可释放命令；直接模型绘制                                          | `SceneLayer.prepare` 返回 `LayerPaint.draw(CanvasRenderingContext2D)`，实际是 Canvas 命令而非引擎中立；React 场景注册、i18n、admin calculateTranslate，输入 IArtworkLayer、业务 ID/属性 | core 新建只包含视觉属性的场景协议；将现有 NativeScene 定位为 canvas backend 的内部命令模型；MiShop adapter 负责投影成中立场景，勿直接发布旧类型                                                                              |
| `A/native-renderer.ts`、`interactive-raster-viewport.ts`、`raster-cache.ts`                                                                                                                                                                        | requestAnimationFrame、异步取消、可见性、消费者唤醒、增量 prepare、静态栅格缓存、高倍缩放只绘可见区 | getComputedStyle、HTMLCanvasElement、窗口/DOM 观察器、data-* 状态、主题 token、全局像素预算                                                                                             | canvas 内部 renderer + browser platform 注入 scheduler/viewport/theme/error sink；core 不访问 window/document；实例隔离且释放生命周期                                                                                        |
| `A/frames.ts`、`ArtworkReference.tsx`、`F/native-artwork-readiness.ts`、`F/NativeArtworkRasterBridge.tsx`                                                                                                                                          | 多预览复用源帧，直接 drawImage、不重复 base64                                                       | 全局 Map + DOM id（artwork_...）/getElementById、隐藏源 DOM、React FrontContext；命名冲突、销毁、失败信号与隐私生命周期                                                                 | core FrameStore/FrameHandle 以实例 scoped ID 和 revision 引用，canvas 提供 raster、svg 提供 vector；框架适配发布/观察，不暴露用户资产 URL                                                                                    |
| `A/native-text-paint.ts`、`C/utils/artwork/{paragraph-layout,text-ink-metrics,text-resize-layout,text-sizing,wrap-measured-text,textLayerUtils}.ts`、`C/utils/text.ts`                                                                             | 原生字形、墨迹基线、换行/字号拟合/裁切、RTL、圆弧和复杂脚本的整行形变、多色、阴影、字号拖拽         | `IArtworkLayer`、个性化文字处理、日期格式/前后缀、尺寸模型、FontFace/浏览器测量；复杂双向文字多色边界仍可能不同；预览与编辑的起点/anchor 是历史语义                                     | core TextSpec、TextMeasurer、paragraph/curve 数学；canvas 负责真实测量、glyph paint；svg 复用基线；日期/业务格式化、暗含缓存字段及字号模式转换在私有 adapter。保留各语种 golden                                              |
| `A/text-texture.ts`、`native-image-paint.ts`、`C/utils/artwork/{imageLayerUtils,clipart-placement}.ts`                                                                                                                                             | 图像 alpha 裁切、字符纹理、阴影、翻转、定位、组合图层、图片标记                                     | 类型依赖 ImageLayerOption、MapOption、`ImageLayer` 常量、MapWidth、共享图层、图片资源分类/上传策略等；浏览器解码和 URL loader                                                           | 公开 `ImageSpec`、遮罩、clip、cover/contain、source/destination rect、纹理填色与 shadow 描述；共享图片和地图业务逻辑先由 adapter 展平，真实授权 URL 经 resolver 提供。原始受信 SVG 资产可作为图片输入，不是图层 SVG 位图回退 |
| `A/calendar-scene.ts`、`calendar-paint.ts`、`CalendarSceneSvg.tsx`                                                                                                                                                                                 | 共用日历命令（文字/高亮路径/图片）；Canvas/SVG 共几何                                               | 从 admin locale config 与 SupportedLocale 读取月份、星期及日期业务输入；心形 path 来源需查                                                                                              | core/calendar 用公历纯数据 grid 和调用方 locale、周起始/高亮；backend 画命令；共享日期、用户输入、预置装饰在私有 adapter；心形/装饰替换为原创或许可清晰素材                                                                  |
| `A/neon-paint.ts`、`C/layers/neon/NeonLayer.ts` 与两套 NeonLayer JSX                                                                                                                                                                               | 固定/呼吸 RGB/流光、蒙版缓存和稳定动画时钟                                                          | NeonLayer 类及 `Colors` 同时携带买家选项、默认色、RGB 缩略资源；模式编号 18/19；字体测量依赖业务 layer                                                                                  | core NeonSpec 用名称/时间线/色停；canvas 轮廓与光晕；svg 单独实现；私有 adapter 映射 18/19、颜色表和可售选项；任何模板动画都可固定时间捕获                                                                                   |
| `A/material-webgl.ts`、`C/utils/artwork/{material,shadow}.ts`、SVG `ArtworkMockup/components/MaterialPaint.tsx`                                                                                                                                    | 5 种材质、全局/局部光照、CPU/GPU同参数、失去 context 后 Canvas 2D；SVG 自有滤镜                     | WebGL 与 CPU 算法、mask 生成、光照模型在浏览器实现内；全局 GPU/缓存需可控、ICC/色域与设备差异；GPU 开关来自商城临时 Context                                                             | core 定义 `MaterialSpec`、`Lighting` 和 alpha mask 合约；canvas 含 CPU implementation；可选 webgl plugin 注入 shader/能力与资源工厂；冻结 finish/色彩约定、fixture 对照；不让 GPU 变成必装                                   |
| SVG `C/components/ArtworkMockup/components/*`、`E/artwork-canvas/layers/*`、`C/components/ArtworkMockup/ArtworkMockup.tsx`                                                                                                                         | SVG 原生层和控件、真实前后视图与生产入口                                                            | React JSX 和 `useEditor`、`useArtworkMockupContext`、买家 form/session；共享 layer 选择和 SVG DOM 特定样式；生产 builtin 特殊语义                                                       | 提取可直接接受同一 SceneDocument 的 svg backend，SVG renderer 自行生成安全 namespace DOM 或受控序列化（不需要 React）；业务层订阅保留 MiShop。生产 adapter 先留旧实现，不擅自去除其 DOM 验证                                 |
| `P/native-mockup-perspective.ts`、`native-mockup-perspective-paint.ts`、`C/utils/geometry.ts`                                                                                                                                                      | 3×3 同单应矩阵、逆矩阵，GPU 逆映射、2D 自适应网格、清理纹理；mask 后局部栅格再变换                  | geometry 混合 `ICampaignLayer` 类型、lodash；GPU 材质/透视两个资源管理器；同名/重复 CSS 和 shader 入口；交互模式无效四点会临时平面显示                                                  | core `Mat3` + 正反投影、quad 合法化、fit/clip 合约；canvas 提供 mesh fallback，webgl 提供 warp shader；调用方可对暂态/严格导出采用不同策略，退化必须明确告警                                                                 |
| `M/model-composition-canvas.tsx`、`model-canvas-interaction.tsx`、`model-control-paint.ts`、`campaign-layer/index.tsx`、`F/NativeMockup.tsx`、`F/CanvasMockup.tsx`                                                                                 | 商品底图、多图层、透明度、源 artwork、透视、遮罩、控件                                              | `ICampaignLayer`、cachedRect/Mask/Perspective、Zustand/React、路由、业态占位、previewArtwork、SKU布局；前台局部 Canvas + CSS warp 与后台单 Canvas 不完全同路                            | 提取通用 `CompositionSpec`（背景/图片/FrameRef/quad/clip）；core layout、canvas/svg 投影与交互坐标；MiShop admin/前台共享 adapter 负责 campaign→composition，不把 Next 或私有商品对象拖入库                                  |
| `A/interaction.ts`、`Controls/{RectControl,MaskControl,PerspectiveControl,hooks,types,utils}`、`Controls/layer-pointer-geometry.ts`                                                                                                                | 旋转、缩放、拖拽、掩膜/透视控制、逆映射命中、鼠标/触摸与标注                                        | CanvasInteraction 类同文件含 React hooks、DOMMatrix/MouseEvent/TouchEvent 和主题读取；SVG 控件 CSS；`useResize.ts` 存在上游来源署名（见第 7 节）                                        | headless `InteractionController`、gesture state/transaction 和数学 primitives；浏览器 pointer adapter 与 Canvas/SVG handle painting；React 适配/SVG 小控件；UI 主题值和回调注入，第三方授权不明的代码实现替换                |
| `EditorWorkspace/{EditorCanvasViewport,smart-guide-geometry,editor-grid-paint,EditorGridGuides}`、`ZoomControl/zoom-geometry.ts`、`hooks/artwork/useCanvasBoundingRect.tsx`                                                                        | 多编辑器共用网格、吸附、滚动、缩放定位                                                              | 几何与 EditorWorkspace React/AntD、业务 Context、CSS token、screen viewport 混放，依赖 DOM 大小与 overscan                                                                              | 通用 viewport / snap / hit test / zoom 变换放 core；框架 adapter 提供 scroll/size 和 screen events；网格与选择 overlay 不进入导出                                                                                            |
| `src/components/ui/canvas-crop-editor/{geometry,index.tsx}`、`C/components/ImageUpload/components/{CropModal,RepositionModal}`、`C/hooks/artwork/useReposition.ts`                                                                                 | 原始图片坐标裁剪、比例、手柄跨越、换图防陈旧选择、重新定位                                          | CropModal 调 FormContext、上传资格、效果、最大文件尺寸、翻译；处理买家文件、共享上传定位与表单状态；头像 CropPanel 同样含商城业务                                                       | geometry 和可独立复用的 CropSession/CanvasCropEditor 进入 core/react；输入 image 与输出 rect，不包含任何上传/客服/买家规则；原图授权读取、文件格式大小、保存及商用策略仍由 MiShop 管理                                       |
| `C/utils/artwork/{createArtworkCanvas,createNativeArtworkCanvas,createArtworkSvg,createArtworkImage,artwork-raster-assets,artworkRasterSize}`、`C/utils/campaign/createCampaignImage.ts`、`F/captureEffectPreview.ts`、`P/native-mockup-raster.ts` | 已区分 SVG / Canvas 独立捕获；原生画布离屏准备命令、严格资源验证；效果图尺寸和投影                  | formGroups/filterLayers、shared/map/image URL、fetch/base64、React root、私有资源验证及产品类型；`native-mockup-raster.ts` 重复 WebGL-only warp，禁用 GPU 导出会失败                    | core CaptureRequest/AssetResolver/输出格式与预算；canvas/svg 各实现，复用渲染内容而不截图；统一透视 backend 后按严格策略处理错误；MiShop 负责用途授权、资源解析/预加载、印刷区别                                             |
| `C/stores/artwork/editor-store.ts`、`contexts/artwork/*`、`contexts/campaign/*`、`stores/preview/preview-session.ts`、`utils/artwork/filterLayers.ts`                                                                                              | Zustand精准订阅，设计/模型撤销重做、表单快照与可见性                                                | 真实业务 ID、商品/价格、买家表单、条件、图层开关、持久化；历史和路由互相协作                                                                                                            | **保留私有**。只提取通用纯 history/transaction 算法（待审计），引擎接收 immutable scene diff、发出 intent，不负责业务 state；不改现有撤销语义或条件求值                                                                      |
| `src/contexts/artwork-engine.tsx`、`E/engine-control.tsx`、`src/modules/storefront/appearance.ts`、`src/app/admin/system/settings/*`、外观接口                                                                                                     | 全局配置权限、局部试验切换、Canvas 2D / WebGL 临时对比                                              | 数据库 enum、权限、商城外观与同步、i18n；GPU 对比不代表全局持久设置                                                                                                                     | **保留私有**，由 MiShop 配置注册表。引擎只以选项接收 renderer id、GPU policy；添加插件不需要在 core 修改固定 union                                                                                                           |

### 2.3 关键设计风险与待清理债务

1. **接口名称与能力不一致**：当前 `SceneLayer` 注释写 engine-neutral，实际上返回 Canvas 画笔命令。不能简单复制成公开接口。公开的是 neutral descriptors 及能力契约，不是 prepare 闭包、DOM 元素或 React 组件。
2. **坐标一致性**：原点/文字 anchor、旋转中心、crop 宽高、缓存变换、设备像素比、模型四点投影、编辑态临时数据、图层排序不同。迁移前记录并锁定，不将 UI 概念泄漏进 scene；用显式转换与双向用例避免 drift。
3. **效果/预览导出路径重复**：模型编辑器 WebGL/mesh 与前台效果图捕获的单独 warp，存在校验与质量差异；合并应另作 PR，必须证明角点、局部 mask、透明度、资源、精度一致，GPU 不可用时不假装输出了正确结果。严格导出允许显式失败而不返回残缺图片。
4. **资源与生命周期**：当前 frame id 全局、文字 warp/neon/texture/GPU/global image 等独立缓存。独立库应有每实例/每资源 revision/跨实例预算、取消和释放机制；防止切换/Unmount 后异步资源污染其他实例。
5. **真实 SVG 资产与 SVG 后端区分**：允许通过 resolver 读取经授权的 SVG 图片并按图像资产绘制；不可将 Canvas 图层或文字临时转成 SVG、XMLBlob 或隐藏 DOM。SVG 后端本身允许安全 DOM 与序列化，生产 SVG 也不违规。
6. **强依赖浏览器不等于伪 headless**：字形、FontFace、Path2D、Canvas/OffscreenCanvas、WebGL、DOMMatrix 需要平台能力。core 纯算法和协议可在 Node 测试；web paint 在 browser/可用的 Offscreen 环境运行。首版不宣称 Node 无字体引擎也能生成相同图片，不自动启用未经验证的 Offscreen Worker。
7. **双向脚本与跨字体差异**：曲线复杂文字采用完整 shaping run 的原生形变；混合 bidi 多色区间和浏览器系统 fallback 字体可能与 SVG 有差异。不能许诺每个 glyph 逐像素相同；明确字体、方向、基线、多色和容许误差测试。

---

## 3. 目标架构：独立 TypeScript headless 引擎 + 插件

### 3.1 实际落地形态

先在 MiShop 私有工作树中建本地 packages（pnpm workspace），通过 workspace 依赖验证真实应用；边界稳定后才将**明确允许公开的文件清单**复制到新的、全新 Git 历史的独立仓库。不要 fork/push 现有 MiShop 整库。工作区目前已有 pnpm catalog/overrides 和 Vite Plus；新增 package globs 需保留现有配置、锁文件和 Next 编译设置，迁移以小提交为单位。独立库不绑定较新的 TypeScript 7 或 Next 转译器：发布 ESM、声明文件与公开 exports；声明与示例用所支持的 TS 稳定版本另行跑 CI。

**推荐首版只公开一个 npm 包 `renderlattice`（候选名），通过子路径 exports 按需使用 core、canvas、svg、webgl、react。** 代码维护上仍按内部 workspace 模块拆分，由一个分发包汇聚，不把模块做成多个公开产品。只有确有独立消费者、不同版本/发布节奏或依赖需求时，才重新评估是否对外拆包：

```text
renderlattice/                 # 仅在开源批准后由白名单创建
  packages/
    core/                      # 内部 workspace 模块，导出 renderlattice/core
      scene/ geometry/ text/ composition/ interaction/ viewport/
      registry/ assets/ frame/ capture/ history/
    canvas/                    # 内部 workspace 模块，导出 renderlattice/canvas
      browser/ renderer/ cache/ layers/ projection/ material/
      webgl/                   # 可选加速模块，导出 renderlattice/webgl
    svg/                       # 内部 workspace 模块，导出 renderlattice/svg
      renderer/ layers/ projection/ serialization/
    react/                     # 内部 workspace 模块，导出 renderlattice/react
      surface/ reference/ crop/ interaction-hooks/
    renderlattice/             # 唯一 public 分发包（package.json exports）
  examples/
    vanilla/                   # 无 React，仅 core + 后端，浏览器 ESM
    react/                     # 可编辑图层、控制点和双引擎切换
    fixtures/                  # 全新原创插画/纹理/文案和授权清晰字体
  docs/                        # API、交互契约、扩展插件、能力矩阵、教程
  tests/                       # 独立单元、browser/golden/perf
  LICENSE
  THIRD_PARTY_NOTICES.md
  ASSET_LICENSES.md
  SECURITY.md
  CONTRIBUTING.md
```

私有 MiShop 内另建 `src/customization/rendering/mishop-adapter/`（名称可协商），包含 SceneDocument 双向映射、状态/选择桥接、AssetResolver、预览、保存、商品模型、全局配置各入口。它不进入公开仓库，也不是公共包的依赖。

依赖方向：

```text
        MiShop 私有 adapter（业务、React、Next、权限、存储）
                 ↓                 ↓
    renderlattice/react        renderlattice/core
          ↓ 选择插件             ↑     ↑
    renderlattice/canvas     ────┘     └──── renderlattice/svg
         ↑ 可选 backend
    renderlattice/webgl
```

- core 不依赖 React/Next/Zustand/AntD/商城、不得 import 浏览器 DOM 运行时或读取 URL；类型可声明描述能力，实际 platform 在后端注入。目的是框架无关，而不是不合理地模拟浏览器字体。
- canvas/svg 都依赖 core；canvas 不依赖 svg；svg 不依赖 canvas。允许两者复用由 core 输出的中立排版几何、Path 数据/字体 metrics；不会为了兼容创建另一个后端。
- react 只依赖 core（peerDependency React、ReactDOM 以及可选注入后端）；示例通过 composition root 注册后端，不默认打包全部后端。
- webgl 是 Canvas 的可选加速插件；不主动申请全局 WebGL 设备，2D 默认可运行；主引擎 WebGL 失效可继续使用同参数 2D，而不切换到 SVG。以显式子路径 `renderlattice/webgl` 注入可选实现，首版不拆成第二个 npm 包。
- 几何、裁剪、hit testing、viewport 和文字参数等优先放 core 子模块导出，而不增加大量很薄的 npm 包。controls DOM/绘制、observer、浏览器事件绑定放后端 adapter，通用 React wrapper 放 react。
- 单包使用 package.json exports 为各子路径提供 ESM/类型；标明准确的 sideEffects、可选 React peerDependencies，import core 不加载 React/DOM 或 GPU 模块。单次 npm pack 必须包含所有声明的子路径实现及依赖而不留内部 workspace/private alias，独立消费项目逐入口检查 tree-shaking 和实际产物；内部包设 private，只发布汇聚分发包。
- 禁止新增 public→private import（包括 type-only），也禁止 public 通过传递依赖访问 `@pod/*`、`@/app/*`、Next server-only。用依赖图/AST 校验、独立 tarball 消费测试证明隔离。

### 3.2 统一公共场景协议（示意 API，实施阶段再冻结）

```ts
// core: JSON-friendly, immutable, revisioned, no IArtworkLayer / React / DOM
type LayerId = string;
type AssetId = string;
interface SceneDocumentV1 {
  version: 1;
  width: number;
  height: number;
  lighting?: LightingSpec;
  layers: readonly SceneNode[];
}
type SceneNode =
  | ColorNode
  | ImageNode
  | TextNode
  | ParagraphNode
  | CalendarNode
  | NeonNode
  | GroupNode;
interface BaseNode {
  id: LayerId;
  transform: Transform2D; // explicit origin, translation, rotation, scale, skew
  opacity: number;
  visible: boolean;
  clip?: ClipSpec; // geometry/path/alpha asset
}
interface AssetRef {
  id: AssetId;
  type: "image" | "font";
}
interface CompositionSpec {
  width: number;
  height: number;
  layers: readonly CompositionLayer[]; // image / FrameRef, quad, clip, transform
}
// 承载资源、结果与诊断的实现由宿主注入
interface AssetResolver {
  resolve(ref: AssetRef, signal: AbortSignal): Promise<ResolvedAsset>;
}
interface RenderClock {
  now(): number;
}
interface RendererCapabilities {
  vector: boolean;
  raster: boolean;
  effects: { material: readonly BackendMode[]; projection: readonly BackendMode[] };
  maxRasterSide: number;
  maxRasterPixels: number;
}
type BackendMode = "auto" | "2d" | "gpu";
interface RendererPlugin {
  readonly id: string;
  capabilities(): RendererCapabilities;
  createSession(host: RendererHost, services: RenderServices): RenderSession;
}
interface RenderSession {
  setScene(scene: SceneDocumentV1, revision: number): void;
  setViewport(viewport: Viewport): void;
  renderAt(timeMs: number): Promise<Frame>;
  capture(request: CaptureRequest): Promise<CaptureResult>;
  subscribeFrames(listener: FrameListener): () => void;
  dispose(): void;
}
```

上述为接口草图，不复制 `R/engine-contract.ts` 当前字段。关键决策：

- ID 不依赖 DB 行号；实例/文档 ID namespace。FrameStore 持有 scoped handles；订阅返回取消函数；同一页两个编辑器能引用同名图层、互不干扰。禁止全局 DOM id 查找作为公共协议。
- scene 顺序即绘制顺序；所有几何为 surface 逻辑像素、显式锚点/角点/原点。DPR 不改变文档；viewport 是 camera/scroll 显示变换。不要在几何里存放缩放后屏幕坐标或 DOM rect。
- 文字协议区分文本内容、font id/字体族、字号限制和实际 fitted size、方向、换行/手动换行、字距、对齐、stroke/paint、曲线参数和纹理。兼容 MiShop 原始圆弧参数的公式由 adapter 转换到冻结后的 curve spec。智能吸附和范围提示只属于 overlay。
- 日历协议输入年/月/locale/week-start/高亮日/可选图标 asset；稳定测试禁用 `Date.now()` 隐式输入。NeonSpec 输入 mode/fill/outline/glow stops/duration/pulse；MaterialSpec 和 LightingSpec 使用归一化范围及世界光方向，强光、极端角度与透明度有确定边界。
- 图层引用只含可解析的资产 ID，不接受随意 URL/HTML/SVG 脚本/业务对象。resolver 返回受信字节、Blob 或安全已解码资源和 revision；需要区分已准备、不可用、取消、污染画布与未知类型。服务方可以自己处理跨域/CORS/私有访问，不把任意 fetch/鉴权混进 core。
- capture 明确 `{timeMs, width, height, format, quality, strictAssets, includeOverlays:false}`，无选择框、无遮挡 viewport 截断。vector capture 要明确是否保留可编辑 SVG，raster capture 用逻辑尺寸单独创建输出；未知资源在 strict 下失败并返回结构化错误，交互允许提示部分层未加载；不能静默切换另一主引擎。
- capabilities 区分 engine vs local effect backend；GPU unavailable/lost 可按 policy 降到 2D，`force2d` 不得创建 GPU 借口；GPU-only 专门对比模式则返回 unsupported。任何阶段不丢已保存文档数据。
- `InteractionController` 接收标准 pointer/camera 输入，输出 `begin/preview/commit/cancel`、selection、snap、cursor、quad/rect patch；宿主决定权限、保存和撤销。引擎不拥有商家业务状态，不强制状态库。先保留两个站内 history 实例，通用 snapshot history 经审计后可公开选用，但不默认写盘。
- 对外只暴露稳定 public exports；底层 shader、scratch mask、具体 Canvas context command、React adapter 内部等保留 internal。TS 声明和 JSON Schema（可选独立 validator）作为版本合同，必须检测未知 version/layer kind、非有限数字、退化矩形和递归循环。

### 3.3 最小使用示例（目标）

```ts
import { RendererRegistry } from "renderlattice/core";
import { canvasPlugin } from "renderlattice/canvas";
import { svgPlugin } from "renderlattice/svg";

const registry = new RendererRegistry();
registry.register(canvasPlugin({ effects: "auto" }));
registry.register(svgPlugin());

const session = registry.resolve("canvas").createSession(host, {
  assets: localAssetResolver,
  clock: fixedOrRealtimeClock,
  onDiagnostic,
});
session.setScene(doc, 1);
session.setViewport(viewport);
await session.renderAt(0);
const snapshot = await session.capture({
  timeMs: 1800,
  width: 1000,
  height: 1000,
  format: "image/webp",
  strictAssets: true,
  includeOverlays: false,
});
session.dispose();
```

Vanilla JS 直接使用上述合同即可做预览/编辑；React 仅封装 mount、selection subscription 与 cleanup。React 示例可以由 `onChange` 保存新 doc，不要求用户安装 Next 或 Zustand。所有示例仅本地操作，不上传素材或包含业务 API。

---

## 4. 开源与私有边界

### 4.1 公开白名单（拟定，审计通过才进入仓库）

| 类别              | 可公开能力与内容                                                                                                                                |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 通用协议与数学    | scene、geometry/matrix、文本布局参数、crop/mask/quad、frame/shadow/light、viewport/grid/snap、hit-testing、编辑事务、capabilities、错误与序列化 |
| SVG / Canvas 后端 | 中立数据渲染、图层合成、原生文字和日历绘制、位图纹理、霓虹、CPU材质、局部 GPU shader/mesh、2D fallback、独立捕获、缓存与生命周期                |
| 框架适配          | 对外通用 React Surface、Reference、可选控制与 crop hooks/components、主题 token 接口、无业务 UI 的示例                                          |
| 工程与文档        | LICENSE/第三方 notices、独立 tests/fixtures、可重新生成的原创示例、typed API 文档、兼容性矩阵、安全报告方法、package build 与发布流程           |

### 4.2 必须留在 MiShop 或待单独审批的内容

- 商城 DB schema/migrations/seed、业务 API、Next App Router、商品/SKU/定制 form/价格/库存/费用/订单/配送/营销、订单印刷任务和生产 render worker/token/header；任何表字段、内部服务地址或客户适配策略不带入 SDK。
- 现有 `IArtwork` / `IArtworkLayer` / `ICampaignLayer`、`IFormGroup`、`PreviewSession`、`editor-store` 的完整业务模型、conditional logic、服务端 media 授权、买家上传、订单附件、模板导入鉴权、Google font 获取服务、资源库 ID/remap 逻辑；保留私有 adapter 映射为 neutral data。
- 用户或客户提供的照片、钱包图片与材质纹理、肖像、商品商标、已有商用设计、数据库内容、订单、字体文件、外部/导入供应商素材、截图和日志；**版权不明即不公开**。当前 `src/customization/builtin-templates/{wallet-craft,photo-memory,type-calendar,neon-sign}.zip`、`public/pod-templates`、`public/pod-assets`、`public/pod-shapes`、`public/pod-demo`、`public/pod-upload`、`public/uploads` 不作为整体拷贝源。现有使用权限不等于重分发许可；钱包图和照片无论设计是否好看均不能自动进入开源样例。霓虹原创方案可考虑按新中立 JSON + 重新生成纹理重做 demo，勿直接发布 MiShop archive/媒体 URL。
- MiShop UI/品牌、i18n 文案、样例商户、私有 feature flags、密钥、访问 token、账号信息、日志、.env、隐含配置、Git 历史、部署图、生产域名、内部截图、source map 中私有源文件等。测试与构建工件同样进入检查范围。

**安全机制**：公开仓库从空白新建，直接从已审查允许清单复制必要代码。禁止 `git push --mirror`、同步私有历史、把整棵 repo 加入打包、提供任意 URL 的向后兼容 API。公开包 `files` 与 `exports` 明确白名单，检查 `npm pack --dry-run` 和实际 tarball。生成的 demo 静态站不带商城 API、账号、数据或真实用户资产，不收集用户输入和 telemetry。发布前进行凭证扫描（含 Git 历史、构建输出）、闭源依赖扫描、第三方许可检查、人工审查 asset manifest。若不确定文件来源，先删除或原创重写，不由引擎默认下载。

---

## 5. MiShop 渐进迁移与回滚（不改变原有设计存档）

原则：先建 adapter、后迁实现；先比较、后切入口；保存文档一直使用当前格式，后端切换不触发数据重写，不要求用户把所有设计升级。每阶段单独 PR、独立可撤回，旧 implementation 暂留可切换但不得破坏 Canvas 不回退 SVG 的约束。

建议私有 adapter 四个出口：

- `toScene({artwork, layers, resolvedFormGroups, light, editorDraft?}) → SceneDocumentV1`：展开共享图、可见性、日期/文本业务格式、限定区域、光照。保持原图层 ID→Scene ID 映射，独立编辑/预览坐标和打印参数。
- `fromEditIntent(intent, documentRevision) → legacy action`：把坐标/字号/变换/选择 patch 映回现有 `editor-store` 或 model history，保留临时 vs commit、undo/redo、组操作；遇到 stale revision 取消/重算，不误覆盖用户编辑。
- `toComposition(campaign, editorDraft?, frames) → CompositionSpec`：处理商品图、遮罩、四角、opacity、源 artwork 引用，业务区域/SKU 不进入公开组件。
- `createMishopAssetResolver({mode, authorizedContext})`：将 opaque asset ref 映成应用已授权资产，允许指定 preview/strict capture 配置。禁止 SDK 获得真实 token、Cookie、未审核 URL；资产错误转成现有业务提示。

### 5.1 可执行阶段、验收和回滚点

| 阶段 / 建议 PR                          | 任务（完成后再进入下一步）                                                                                                                                                                                                                                                               | 验收证据                                                                                                                                                                                                  | 回滚方式                                                                                                           |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| P0 冻结基线（2–3 人日）                 | 审查当前未提交改动，与 James 确定原生引擎稳定点；只读记录主要文件、API、旧数据字段、截图 fixture、现有性能/像素限额、许可证问题清单。跑第 6 节回归。建立独立 synthetic scene fixture                                                                                                     | 所有需要保留的能力和差异可查；输出基线报告、测试结果/Chromium版本/DPR/设备、未通过事项及 owner；未改设计 DB                                                                                               | 无产品改动                                                                                                         |
| P1 合同与纯数学（3–5 人日）             | 在私有 workspace 建 core package；拆纯 geometry、rect/quad/viewport/snap/crop、TextSpec 和 registry。定义 JSON schema/version、asset/frame/capture/clock/diagnostic 接口。写 MiShop adapter 转换与单测。禁公开依赖 private                                                               | Node 无 DOM/React 可执行 core tests；零 `@pod`/`@/` private 依赖；legacy → neutral goldens 把不同 anchor、skew、定位/size、图层顺序对齐；真实应用行为不变                                                 | 删除新 workspace package/adapter；运行仍使用旧路径                                                                 |
| P2 原生 Canvas 内核（5–8 人日）         | 模块化 `LayerPaint`、原生 renderer、cache、model independent descriptor。拆 text/paragraph/curve、复杂脚本、texture、calendar、neon、image/mask/clip/reposition、material2d；把现有 UI 测量/共享字段转换到私有 adapter。注入 platform/资源/时钟。旧与新 Canvas 可在测试 fixture 并排渲染 | Canvas 不创建任何 SVG 节点、XML 序列化或 SVG blob（不阻止明确的受信 SVG 源图）；字形和像素/遮罩/曲线/动画测试通过；同一次修改只使相关图层失效；异常资源报错、取消/销毁正确；原生主链可单独运行            | 测试开关切回旧 **Canvas** 实现，不切 SVG。旧、新华文档由同一 adapter 读取，不变存储                                |
| P3 SVG 对等与 React adapter（4–7 人日） | 从 SVG JSX 中拆纯 Scene renderer；共享布局描述；构建 browser SVG DOM/安全 serializer。React 包只做 lifecycle/handle/theme；使用 MiShop 现有 Surface/Reference/CanvasContext 注册桥，先设计预览，再设计编辑器；保留旧生产组件                                                             | 新 SVG 模式可在无 React 的 Vanilla 页渲染同一 doc；SVG/Canvas 能热切换且选择、历史、普通拖拽/缩放/旋转、文字尺寸/多色、纹理保持；后台/预览局部状态不丢；生产仍走原 PrintPlan                              | 在私有关联入口关闭新 Surface，旧 SVG/Canvas 按当前配置工作；无需数据回滚                                           |
| P4 模型和透视 + capture（5–8 人日）     | neutral CompositionSpec、共享 frame store；提取两种 model renderer、四点命中/编辑、clip/mask、projective painter。统一 material/warp GPU 管理、2D mesh、资源预算。用等价测试把效果图 capture 的重复 WebGL-only warp 换到共用后端，保留严格校验                                           | 2D / GPU / context lost / force2D 都正确；四点逆投影控制、覆盖 alpha、角点、mask、比例、DPR 一致；前台实时样机与严格捕获允许精度误差但结构一致；高倍大图窗口化，释放 GPU 与帧引用；SVG 序列化仅该后端允许 | 按入口关闭新的 model/capture adapter；旧生产和商品存档不动。保留旧 GPU-only 导出明确失败状态，不把错误效果写入订单 |
| P5 MiShop 私有接入收尾（4–6 人日）      | 切换真实设计/模型编辑器、前台预览、缩略图和普通离屏快照各入口；保留全局设置和局部 GPU 对比策略、授权资源、错误/i18n。将 crop/viewport/controls 接通；业务测原路径。锁定 package 版本                                                                                                     | 独立 package 单测+MiShop 完整定制相关回归；两引擎切换无丢控件/选区/历史；引用与 capture 行为一致；用户认可四类样例真实编辑手感；无 production/browser worker 回归。真实设备观察一段时间                   | 独立 feature flag 与版本锁可逐入口切回兼容实现；禁止一键改变已有设计格式、订单生产协议或全局设置                   |
| P6 开源候选（3–5 人日）                 | 新 clean repo 草稿（先私有），白名单、原创 fixtures、Vanilla 与 React 示例、API/docs、license/notice/依赖 SBOM、包构建、tarball 逐文件清单和 CI。离开 MiShop 环境安装和运行                                                                                                              | 离线/独立 clone 能构建、启动 demo、切换 SVG/Canvas/2D/GPU、操作模型并导出。全量 source/assets/generated/历史检查通过；James 评审包/API/许可/名称后方可申请发布                                            | 草稿保持私有，锁定现有 MiShop workspace 版本；不创建任何公开资源                                                   |
| P7 正式发布（需另行明确授权）           | 核实名称/商标/包 scope、release artifact、许可证和贡献政策；准备单包 beta/stable changelog、安全流程和 docs                                                                                                                                                                              | James 批准准确仓库/清单/许可证/最终版本及发布操作；CI+人工审查全绿，验证 tarball 消费者体验                                                                                                               | 公告/回滚仅按实际平台支持执行；跟进修正版本，不依赖删除已分发代码或追回他人取得的 MIT 副本                         |

估算是工程工作量而非已安排工期，受复杂字体、SVG parity、第三方版权审查和真实设备回归影响。P1/P2/P3/P4 可并行做独立纯模块；入口切换与合同冻结需统一负责人 review，避免不同分支改动同一 registry/renderer。建议先完成 P0–P2 证明边界并通过回归，再决定开源时间点；不要为了发布日期减少测试或公开未经审查素材。

### 5.2 迁移期间的关键约束

- 独立库的内部模块与唯一分发包在私有 workspace 中开发，MiShop 按 `workspace:*`（开发）/锁定版本（发布前后）消费。建议 CI 增加纯 Node core test、browser backend test、React adapter test、MiShop integration test 四层，避免整个业务 app 成为公共包测试依赖。
- 对现有 DB `artwork_engine` 选项不扩展/迁移；global setting 语义保持 svg/canvas，局部 2D/GPU 对比不进入持久化。新后端在技术试验入口配置，确认后才考虑新增租户字段。
- 未达到严格 capture parity 之前，不动 `ProductionRenderer.tsx`、`PrintPlan`、`native-print-jobs.ts`、`server/production/browser-renderer.ts`、`app/production-render/[eventId]/page.tsx` 及订单下载。现有生产输出留旧版本可复现。未来若引擎公开 SVG 支持打印输出，可私有新增版本化 renderProfile，双生成对照并由专人确认，绝不把过往订单无意迁到新算法。
- 严格导出资产、像素额度、授权验证仍由私有服务持有；不能因抽离把既有图片/字体安全检查删掉。公开示例只在浏览器本地输出。

---

## 6. 测试、性能预算与质量验收

### 6.1 现有基线与测试入口

以下文件已存在，作为后续 P0 的回归入口；本规划未重跑这些测试，不把文件存在视为本次通过。执行环境以项目当前命令与 Chrome 位置为准（可用 `CHROME_EXECUTABLE` 指定其他路径）：

- 通用项目基线：`vp check`；`vp test src/customization src/modules/customization`，补充 `src/components/layout/artwork-engine.test.tsx`、`src/app/admin/system/settings/engine.test.ts`、`src/components/ui/canvas-crop-editor/geometry.test.ts`。
- 文字：`vpx tests/scripts/test-native-text-direct.ts`、`test-native-text-layout.ts`、`test-paragraph-production-layout.ts`、`test-text-resize-canvas-metrics.ts`、`test-native-text-resize-browser.ts`。用户确认过的 598×225 段落 fixture 继续以真实字形基线、上下边距与零越界作关键检查。
- 图片/裁剪：`test-native-image-paint.ts`、`test-canvas-crop-editor.ts`、`test-canvas-crop-crossing.ts`、`test-form-canvas-crop.ts`、`test-avatar-crop.ts`、RepositionModal 及 mask geometry 单测。
- 日历、霓虹、材质：`test-native-calendar.ts`、`test-native-neon-paint.ts`、`test-artwork-canvas-neon.ts`、`test-material-webgl.ts`、`test-material-gpu-control.ts`、`test-svg-material-parity.ts`。钱包真实素材对照测试 `test-wallet-material-parity.ts` 仅留私有，不公开其图像。
- 模型与投影：`test-model-editor-canvas.ts`（互动/遮罩/透视）、`test-campaign-native-perspective.ts`、`test-native-perspective-browser.ts`、`test-native-mockup-browser.ts`、`test-hidden-artwork-source.ts`（源引用）；以及 `P/native-mockup-perspective.test.ts`。
- 主画布与导出：`test-artwork-canvas.ts`、`test-artwork-canvas-cache.ts`、`test-artwork-native-capture.ts`、`test-artwork-export.ts`。真实场景和 UI 用例的业务 API/fixture 只留私有；公开包建立独立 synthetic fixture。
- 业务隔离/生产：设计归档、模板导入（`test-builtin-template-import.ts`）、已有订单与 `test-native-static-print-browser.ts` 等按原测试环境验证，不能在真实数据库执行试验导入/修改。

### 6.2 当前实现的额度（不是新承诺）

| 项目                 | 当前代码约束                                                                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 画布帧节奏           | `native-renderer.ts` 原生动画按 24 FPS 时间间隔调度，非活动 viewport 消费者释放，当前共享源宽上限 1440；交互 invalidation 不应等待动画间隔                       |
| 交互 backing store   | `interactive-raster-viewport.ts`：每边 4096 设备像素且总面积 12M px 上限，超过则可见区窗口化、64px overscan；整个逻辑画板/DPR/命中语义不缩小                     |
| 静态栅格             | `raster-cache.ts`：跨实例 16M px，每 surface 8M、每层命令 4M；像素额度而非图层数                                                                                 |
| 霓虹蒙版             | `neon-paint.ts`：全局 16M px，单层 3M px，mask 缓存固定色、RGB 流动不重做静态轮廓                                                                                |
| 文字纹理 / 曲线 warp | `text-texture.ts` / `native-text-paint.ts` 各 LRU 8M px、最多 32 个缓存项；具体命令 dispose 可释放                                                               |
| 原生图片             | `native-image-paint.ts`：解码 LRU 24M px 与 96 项约束；不能跨不同授权上下文不加区分复用                                                                          |
| 投影                 | `native-mockup-perspective-paint.ts` 默认 4M px/4096边界，允许调用方受控配置；CPU 自适应网格每轴 8–24 divisions                                                  |
| 普通 artwork 捕获    | `artworkRasterSize.ts` 当前普通输出尺寸最长边 2000；不同捕获 profile 不统一改成这个数                                                                            |
| 前台效果图           | `captureEffectPreview.ts` 当前最长边 1024；`native-mockup-raster.ts` 单 buffer 40M px、累计 80M px，最长边 12000，旧 GPU-only 路径限制；这些不能当编辑器默认预算 |
| 生产                 | 印刷任务使用其自身物理尺寸与独立验证；没有通用库的 2000px 限制承诺                                                                                               |

现有预算多个模块独立累加，不能把 16M px 等当作整引擎内存上限。每像素 RGBA 大致 4 字节、GPU texture/临时 mask 可能额外占用；公开 runtime 应统一 ResourceBudget 或可观测账本。首次提取保留现有各类最大约束并记录峰值，不能直接叠加成无限内存。

### 6.3 目标验收（规划值，P0 测量后冻结）

测试设备记录 OS、CPU/GPU、内存、浏览器版本、DPR 1/2/3、文档逻辑尺寸、固定时钟和字体确切文件/hash。基线和新库同机同浏览器同资源比对，不把软件 GPU 的 FPS 宣称给所有设备。

| 验收项       | 建议目标                                                                                                                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 依赖/隔离    | core Node 无 browser global import 即可加载；Vue/vanilla 不依赖 React；canvas 不依赖 svg；变更不产生 SVG DOM/serialize/blob（原始静态输入例外）；公共 npm tarball 无 private alias/SDK、账号、业务数据或来源不明材料                                         |
| 正确性       | 统一坐标/四角投影与反投影数值误差 ≤0.01 逻辑 px（稳定合法几何）；控制点与模型边界误差 ≤1 CSS px，交互拖动/旋转/换模式无错位；文字无越界预期、换行/字体/选框/遮罩一致；层可编辑和保存/撤销不丢参数                                                            |
| 视觉         | 固定字体/时间、100% 与高倍 DPR 各 golden；文字边距/边界误差按现有实际 fixture（例如顶对齐约 0px、居中上下 13/14 px）；mask 边/渐变/alpha/投影角点显示语义正确；不同抗锯齿/复杂脚本允许预先批准的容差。P0 定 baseline，避免靠放宽全画面平均误差掩盖小图层 bug |
| 交互         | 在参考桌面 1000×1000、20 图层+一动画的典型场景，p95 pointer→可见帧目标 ≤50 ms，轻量热帧 p95 主线程绘制开销 ≤16 ms；重材质/大图 p95 不退化基线 >10%，避免卡顿长任务（>50 ms 记录）。不同设备采用档位与明确警告，不以单机结果承诺 60 FPS                       |
| 动画/静态    | 设计动画目标沿用 24 FPS（稳态参考设备可先设 ≥22 FPS）；固定层在无变更不重画、霓虹不重复生成字形/blur、缓存静态遮罩；后台不可见且无消费者停止绘制；共享源 1、6、12 个预览测试，不重复准备图层，不因引用数增加 GPU context                                     |
| GPU/CPU      | 逐帧诊断证明 auto 在支持设备调用 GPU；force2d 不创建 GPU；禁用 WebGL / context loss / restore 后保持可交互输出或严格异常；网格投影无额外可见 seam、alpha 不被重复应用；旧 CPU/GPU 材质以当前 golden 容差和各 finish 能力测试                                 |
| 资源生命周期 | 新旧 scene revision/abort/unmount、切引擎、高 zoom、重复 mount 50 次、同名多个编辑器；释放 frame subscriber、observer、事件、texture/GL、位图缓存和资源，稳定态不出现持续增长；统一预算可配置、全局占用能查询，冒险资源早拒绝                                |
| 输出         | 拒绝未知或损坏资源、tainted Canvas、尺寸为负/NaN/无界；strict capture 不静默产出缺图；动画固定时间捕获可复现，UI overlay 不进入输出；测试实际 PNG/WebP/SVG 字节、尺寸、透明度与图层遮罩边界                                                                  |
| 兼容性       | Chromium/Chrome、Safari/WebKit、Firefox 各至少一个稳定版；桌面 mouse/keyboard/touch 与移动触摸。WebGL 支持、字体加载、OffscreenCanvas 等能力探测和失败路径需测试，不以浏览器名称硬编码决定后端                                                               |

新增的公共测试需要用真正的浏览器 canvas/SVG GPU 与 software fallback、自动化像素/操作断言、保存可读的 synthetic golden 和视觉审阅。性能脚本分别记录 CPU 回调/绘制耗时、可见帧间隔、长任务、显存或 backing pixel、GPU 最终合成（可测时）；不可把 JS 回调计数当整个系统 FPS。高倍缩放测试要同时检查窗口外逻辑 coordinates 与 snap 不丢精度。CI 防止将私有审批素材当 fixture。

---

## 7. 开源许可证、素材和第三方审计

工作树根 `LICENSE` 目前为 MIT（Copyright 2025 James Lu）；`package.json` 的 private=false 只是包配置，不等于这次新范围已获批准。拟继续 MIT（与根许可证一致、对商城 SDK 消费较方便），最终由 James 确认发布范围与权利、公司/合作项目贡献授权、署名与 notices。MIT 不能自动覆盖外部字体、SVG path、导入资产和他人代码，已公开获得的代码副本也通常不能靠删除仓库撤回许可。

### 7.1 需要列入问题清单的实证

- `C/components/Controls/hooks/useResize.ts` 文件头含 `Copyright https://github.com/DanteCoder/react-resizableBox`。这是明确来源提示，不是已确认可重新分发的许可证。发布前核对确切 upstream commit、LICENSE、原版权和改动；如果没有可验证授权，保留旧实现私有并用独立原创几何算法替代公共包（全过程不移除原有署名）。
- `A/calendar-scene.ts` 心形路径、`Controls/RectControl/rotation.svg` 及 `interaction.ts` 内复用的 rotationIcon path、NeonLayer RGB 预览图、`public/pod-shapes`、字体图标/图片/从旧服务导入的素材都需确认来源/允许再分发。找不到记录即不用，替换为基于基础几何的原创示例。
- 不能从系统安装字体、任意用户上传字体或 Google Fonts API 实际获取到字体就推断可打包。公开示例可使用平台 sans-serif（不分发字体文件）或单独核实了 specific font version 与许可证/预留名称条款的可重分发字体，并附许可。必须保持字体来源可追溯；生产用户字体仍私有 resolver。
- 通过当前 `node_modules/*/package.json` 可见 **包自报元数据**：lodash 4.18.1、dayjs 1.11.23、React/ReactDOM 19.3.1、Zustand 5.1.1、ahooks 3.11.0、AntD 6.7.5、clsx 2.1.1、Next 16.5.3、Next-intl 4.17.5、fflate 0.8.4、zod 4.6.7、@dnd-kit/core 6.3.1、vite-plus 1.12.0 自报 MIT；sharp 0.35.6、playwright-core 1.66.1、TypeScript 7.1.2 自报 Apache-2.0。此处不是完整第三方授权结论、不是新版本推荐，不能替代实际 LICENSE/NOTICE、传递依赖、native binaries、压缩后的分发内容和第三方代码检查。多数应用依赖应留私有；公开 geometry 尽量去 lodash、日历 adapter 不携带 dayjs 商业格式化；React 为 peer，AntD/Next/Zustand/ahooks/dnd-kit 不强制公共包依赖，sharp/Playwright 等只作为开发测试工具按实际需要引入。
- 当前 builtin template 生成器确有原创程序性纹理/可编辑排版（如 `scripts/pod-templates/neon-sign-*`），但 ZIP 中还带 MiShop 媒体 ref/默认 RGB 图等，不适合直接当公开 fixture。公开版本由 neutral JSON 和原创生成器全新打包，按资产清单审核。钱包图片/客户照片明确排除，不能通过 run 截图或缩印方式绕开。

### 7.2 发布前审计工单

1. 制作文件级 inventory：文件、来源（原创/贡献者/复制或改编/第三方）、commit 或证据、适用许可证、需要保留的 notice、是否含商业资产、审核人、放行/替换/留私有。仅记录必要的 git provenance，不复制私有 Git 历史。
2. 对公开单包及全部子路径的真实依赖树与锁文件输出 SBOM/许可证清单（例如用安装的 pnpm license 工具与 SPDX/CycloneDX 生成器），逐项核对 upstream license/text/NOTICE 与 transitive、打包实际 content。列出版本/来源与审批结果；不明、限制性或双许可待澄清的阻断发布，涉及权利归属请权利人或法律专业人员确认。
3. `ASSET_LICENSES.md` 为每一张示例图片/纹理/SVG path/字体/音频（若未来加入）记录作者、生成方式、许可、文件 hash、是否允许再分发及必要引用。不开源业务样机素材、用户文件、品牌和商标。示例作者无权授权的内容删除/重画。
4. 清除实际机密、媒体 token、API credentials、个人识别信息和敏感业务数据，扫描 Git tracked / artifacts / source maps / npm tarball / zip / 文档图片及 demo data。发现凭证泄漏应停止发布，告知 James 并按授权处理撤换，不将秘密写入审计文档。
5. 预先决定项目名称、包 scope、Logo 及 README 的商标声明。检查 npm 单包名及可选 scope、GitHub、域名和适用商标登记（不同司法辖区）；RenderLattice 只是建议代号，不抢注、不认领。
6. 评审清单：James（范围和最终批准）、工程负责人（API/迁移/测试）、具有权限的资产/许可审阅人（来源）、安全审阅人（暴露面/凭证）、release owner（artifact 内容、版本、registry 与仓库）。这些角色可以由同一个人兼任，但权限仍须明确。
7. 没有审核结果不公开。发布执行需确认「哪些文件、哪个版本、哪个仓库/npm 包名、用什么许可证、公开何种资产、谁有发布权限」。本规划不视为此类许可，发布操作单独征求明确确认。

---

## 8. 原创独立示例与文档

示例重点是展示引擎价值，不复刻 MiShop UI，更不提供真实商品下单功能。建议最少三套全新原创、可编辑、可保存 neutral JSON 的场景：

1. **霓虹字牌**（正方或横向）——全新文案和程序绘制 matte 背景，两组霓虹及固定/呼吸 RGB/流光切换，弧线多色文字、光照与金属材质。仅由合成纹理、原生图层、单独素材构成，而非一张扁平图；复用公开的生成代码，不包含既有归档和照片。
2. **几何纪念卡 / 多语言日历**（竖版）——英文/中文/日文或阿拉伯语文字、段落、字号/字距、移位/旋转/网格/吸附、日历高亮、可更换头像图像用原创抽象头像或纯色几何，不用真实人物照片。展示 photo mask、色块、纹理字、RTL 与中立 scene 序列化。
3. **原创纸盒/抽象包装样机**（横版）——程序绘制矩形包装、两图像层、透明裁剪、quad 四角透视拖动、参考帧、一源多视图、CPU mesh/GPU 对照、高质量截图。所有贴图为原创新几何 Pattern，不使用钱包照片、现实品牌、用户商品图或外来样机。

示例运行能力：Vanilla 与 React 两种接入，SVG/Canvas 主后端切换，Canvas 内 auto/2D GPU 对比，编辑和预览同屏、截图体验、状态持久化只存 local doc（不远程上传）。每个例子含 source、scene JSON、生成脚本、preview、asset license 与可复现测试。字体不下载外部资源即可运行，明确在不同平台的 fallback。

文档顺序：Quick Start（五分钟）→ Scene Schema/API → Canvas 和 SVG 差异/能力矩阵 → 资产 resolver 与安全边界 → text/paragraph/curve、日历、图片/效果教程 → 模型/projection/clip 编辑器 → 自定义 plugin/backend → 操作/导出/性能预算与错误 → Vue/Vanilla/React 接入说明 → 迁移指南及版本兼容政策。私有 MiShop 数据映射和部署说明只在 MiShop 仓库，不进入公开 docs。README 中不夸大 WebGL 成为独立全功能引擎，明确示例不是生产印刷软件。

---

## 9. 构建、版本与最终发布策略

- 独立仓库候选方案只有一个对外 npm 包：`renderlattice`，通过 `renderlattice/core`、`renderlattice/canvas`、`renderlattice/svg`、`renderlattice/webgl`、`renderlattice/react` 的子路径 exports 按需导入。WebGL 与 React 均可选。内部 workspace 拆分不等于多个公共包；只有确有独立版本/依赖需求再评估拆包。候选名、import path 仍为规划，不在此阶段注册或发布。
- package build 发布 tree-shakable ESM + typings，`exports` 只含公开入口；pre-release 可提供 CJS 但需实测有需要，不为兼容无证声明。核心及浏览器 package 不在 import 时调用 window/document、SSR 可安全加载声明/模块；mount 时检查所需平台能力。
- 独立 CI 固定锁文件：格式/类型/lint、纯 TS tests、Canvas/SVG/React browser tests、截图/性能、dependency boundary、license + secret + output 检查、pack 后在全新临时工程（无 MiShop alias、环境变量或 DB）安装并运行示例。验收 docs API 示例也需要编译/运行。公开 CI 不引用私有 URL、Secrets、商户账号或截图。
- 版本先私有 `0.1.0-alpha`，经过独立消费者与 MiShop 迁移评审后才考虑 `0.1.0-beta` 对外测试。正式 SemVer：公共 API/场景 schema 版本化，破坏变更提供 migration helper/release notes，实验 backend 用独立 experimental export 明示。一个公开版本同时包含 core/后端/React 子路径；内部合同统一校验，禁止后端 silently mismatch core schema。
- Release checklist：API 冻结、fixtures/所有预览核对、性能报告、production 未受影响、资产审核、LICENSE/NOTICE/SBOM、漏洞检查、tarball 内容及 sourcemaps、Git clean history、npm/GitHub 目标确认、可维护文档、James 对权限/范围/版本的最终审批。正式发布应有 protected release 与审批、最小权限发布 token、版本签名/可信构建；不要在代码仓库保存 token 的明文。
- 先完成 P0–P6 本地/私有候选工作；如 James 未确认开源，则保留库在私有 workspace 与独立 demo，所有商业功能可以照常获得分离后的性能和可维护性，无需公开换来架构收益。

---

## 10. 首批工作清单与决策

James 审阅时建议先确定：

- [ ] 同意「MiShop 私有内部提取 → 独立、全新历史的公开仓库候选」而不是整个站点开源。
- [ ] 同意单一公共 npm 包起步、内部 core / canvas / svg / webgl / react 模块和对应子路径，以及真实 production profile 永远与普通捕获分开管理。
- [ ] 确认名称与期限仅为候选，不注册；审核通过再决定正式 npm/GitHub 名称。
- [ ] 批准以 MIT 为候选许可证（待权属和 third-party/material/font/license inventory 核对），不发布商业、用户、钱包照片、未知外来资源。
- [ ] 指定何时冻结稳定基线；先独立测现有工作树与导出重复投影路径，不侵入用户当前设计。
- [ ] 同意用全新原创三套 demo（霓虹、多语言日历纪念卡、抽象包装透视），不用真实客户数据和已有商业样机。

确认后首个实施 PR（P0/P1）只包含 **基线证据、数据协议的初版、核心几何与注册表边界、私有映射和测试**。不同时改画布表现或生产引擎。等第一步通过再按第 5 节切分。任何正式开源、上传、注册、发布 npm 包或转移仓库行为另行请求批准；不要把本文的规划内容当发布授权。
