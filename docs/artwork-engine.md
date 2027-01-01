# 定制设计渲染引擎

后台设计编辑器、商品模型编辑器和前台定制预览统一默认使用 Canvas，GPU 可用时自动启用 WebGL 加速，失效时回退 Canvas 2D。设计和模型编辑器默认将画面与控件绘制在两个独立 Canvas 上，不再提供 GPU 或控件层菜单。编辑器顶部仍可临时切换 SVG 与 Canvas，仅影响当前编辑和预览；退出再打开恢复 Canvas，不保存到系统配置、不跨页面同步。独立生产 SVG 导出及明确请求的 SVG 捕获仍然保留。

## 可插拔架构

- `src/customization/rendering/engine-contract.ts` 定义 `RendererPlugin`、`RendererRegistry` 和完整的类型化功能适配器契约。`engines.ts` 注册 SVG 和 Canvas；引擎选择、画布、参考帧、交互控制能力统一通过接口获取。
- `svg-engine.tsx` 负责矢量画布，`canvas-engine.tsx` 负责原生绘制画布。设计编辑器、图层视图、商品模型、辅助线及图片输出的功能适配器各自声明契约并注册两套实现，业务状态、命中操作、历史记录、图层数据与几何不归渲染插件管理。
- Canvas 使用 `NativeScene` 和 `SceneLayer` 命令直接接收真实图层数据，`native-renderer.ts` 处理重绘、动画生命周期、缓存、参考帧与设备像素比例。Canvas 主链路不创建隐藏 SVG、不测量 SVG、不序列化 SVG 位图。不支持的资源报告加载失败；没有自动切回 SVG 的逻辑。
- 文字、曲线、段落、文字纹理、日历、图像遮罩、重新定位和霓虹都由 Canvas 自己绘制；高级材质优先 WebGL，GPU 不可用或上下文丢失时使用 Canvas 2D 的同参数材质算法。SVG 格式的用户上传图片/形状仍作为原始图像资源使用，不作为图层渲染中间格式。
- 添加新的渲染引擎时，先扩充中央引擎 ID 与注册的 `RendererPlugin`，再为每个功能契约注册实现（例如图层、样机、参考帧、离屏捕获）。无需在业务组件增加 `engine === ...` 分支；缺失或重复注册会明确报错，不静默回退。

## 升级已有数据库

新库基线已移除历史引擎配置列，既有库只需删除该列（不要重放初始化基线）。
本地开发库可使用项目根目录的一次性迁移脚本，默认仅检查，不修改数据库：

    vpx scripts/remove-artwork-engine-setting.ts

确认后，将旧字段备份到项目外的全新私有文件并删除该列：

    vpx scripts/remove-artwork-engine-setting.ts --apply --backup /absolute/private/engine-backup.json

脚本严格限制为本机 loopback MySQL，校验旧字段定义，备份该字段的值和行 ID 后才执行。生产环境由操作者独立备份并审核，只移除历史引擎字段，保留商城外观、SEO 和其他业务数据；勿在现有库重放基线。

## 验证

1. 新开设计编辑器、模型编辑器及有定制选项的商城页面，默认应为 Canvas。
2. 点击编辑器 SVG，确认仅当前窗口切换；新开窗口恢复 Canvas。系统设置没有引擎项。
3. 公开外观接口仍提供灰度模式及服务器时间，不返回引擎配置。SVG 生产文件导出格式保持。
4. 可用 vpx tests/scripts/test-artwork-canvas.ts 验证选中、拖动、缩放、旋转、遮罩和霓虹动画。需要 Chrome，非默认安装位置可指定 CHROME_EXECUTABLE。

原生验证还包括 `test-artwork-native-capture.ts`（保存/导出与资源检查）、`test-native-text-direct.ts`（曲线和复杂文字）、`test-native-calendar.ts`、`test-material-webgl.ts`（禁用 GPU 与上下文丢失）、`test-model-editor-canvas.ts`、`test-artwork-canvas-cache.ts` 和 `test-artwork-canvas-neon.ts`。通过 `vpx tests/scripts/<脚本>` 运行。
