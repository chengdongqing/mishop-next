# 定制设计渲染引擎

后台「系统设置 → 定制设计渲染引擎」需要商城外观管理权限。首次使用默认 SVG。选择 Canvas 或 SVG 并保存后，后台编辑器和前台定制预览共用这一设置。设计保存缩略图、效果预览和商品快照跟随所选引擎。独立的生产印刷服务仍按明确的 SVG 生产协议执行，不是 Canvas 的兼容回退。

## 可插拔架构

- `src/customization/rendering/engine-contract.ts` 定义 `RendererPlugin`、`RendererRegistry` 和完整的类型化功能适配器契约。`engines.ts` 注册 SVG 和 Canvas；引擎选择、画布、参考帧、交互控制能力统一通过接口获取。
- `svg-engine.tsx` 负责矢量画布，`canvas-engine.tsx` 负责原生绘制画布。设计编辑器、图层视图、商品模型、辅助线及图片输出的功能适配器各自声明契约并注册两套实现，业务状态、命中操作、历史记录、图层数据与几何不归渲染插件管理。
- Canvas 使用 `NativeScene` 和 `SceneLayer` 命令直接接收真实图层数据，`native-renderer.ts` 处理重绘、动画生命周期、缓存、参考帧与设备像素比例。Canvas 主链路不创建隐藏 SVG、不测量 SVG、不序列化 SVG 位图。不支持的资源报告加载失败；没有自动切回 SVG 的逻辑。
- 文字、曲线、段落、文字纹理、日历、图像遮罩、重新定位和霓虹都由 Canvas 自己绘制；高级材质优先 WebGL，GPU 不可用或上下文丢失时使用 Canvas 2D 的同参数材质算法。SVG 格式的用户上传图片/形状仍作为原始图像资源使用，不作为图层渲染中间格式。
- 添加新的渲染引擎时，先扩充中央引擎 ID 与注册的 `RendererPlugin`，再为每个功能契约注册实现（例如图层、样机、参考帧、离屏捕获）。无需在业务组件增加 `engine === ...` 分支；缺失或重复注册会明确报错，不静默回退。

## 升级已有数据库

新库基线已包含字段。已有环境部署前先备份数据库，并确认下列查询没有返回记录。

```sql
SHOW COLUMNS FROM storefront_appearance_settings LIKE 'artwork_engine';
```

仅在字段缺失时执行以下增量修改。执行后重新查询，确认字段默认值为 svg 且非空。不要在已有数据库上重放初始化基线。

```sql
ALTER TABLE storefront_appearance_settings
  ADD COLUMN artwork_engine ENUM('svg','canvas') NOT NULL DEFAULT 'svg',
  ALGORITHM=INSTANT;
```

## 验证

1. 打开一个设计编辑器和一个具有定制选项的商品页面。保留两个页面并在系统设置保存引擎选择。
2. 检查公开接口 `/api/storefront/appearance` 的 `artworkEngine`，并确认页面收到商城更新通知。断线时可见页面默认每 30 秒检查一次，切回页面也会重新读取。
3. 编辑文字并检查商品主图、缩略图和样机。Canvas 模式在页面内直接共享源画布。只有引擎选择会随此设置同步到其他页面。
4. 可用 `vpx tests/scripts/test-artwork-canvas.ts` 验证选中、拖动、缩放、旋转、遮罩和霓虹动画。需要 Chrome，非默认安装位置可指定 `CHROME_EXECUTABLE`。该样例记录共享预览的更新率和绘制调用耗时，不包含 GPU 最终合成时间。

原生验证还包括 `test-artwork-native-capture.ts`（保存/导出与资源检查）、`test-native-text-direct.ts`（曲线和复杂文字）、`test-native-calendar.ts`、`test-material-webgl.ts`（禁用 GPU 与上下文丢失）、`test-model-editor-canvas.ts`、`test-artwork-canvas-cache.ts` 和 `test-artwork-canvas-neon.ts`。通过 `vpx tests/scripts/<脚本>` 运行。
