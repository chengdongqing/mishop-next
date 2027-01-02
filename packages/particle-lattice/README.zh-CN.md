# particle-lattice

浏览器端 TypeScript 粒子加载动画，无框架和运行时依赖。[英文 API 文档](README.md) · [独立示例](examples/index.html)

将包目录作为 workspace 依赖引入，入口为 TypeScript 源码。也可在包目录用 TypeScript 6 或更新版本运行 `tsc -p tsconfig.json`，直接引用生成的 `dist/index.js`。用 HTTP 服务打开 `examples/index.html` 可测试 Canvas 和本地图片。

准备一个有尺寸、已定位的白色空容器覆盖最终内容。内容在淡出前应已绘制完成。

```ts
import { startParticles } from "particle-lattice";

const intro = startParticles(host, { onDone: () => (host.hidden = true) });
intro.ready(canvas); // 绘制完成后调用，也可以传入已解码图片
// 卸载时调用 intro.dispose()
```

等待期间粒子持续运动。首次 ready 生效后汇聚 1400 毫秒后直接交叉淡出 400 毫秒，中间不再停顿。系统开启减弱动画时仍等待内容就绪。也可提供 poll 函数，返回 undefined 表示继续等待，返回 null 表示使用环境粒子完成动画。

支持 HTML 图片、Canvas、ImageBitmap 和 OffscreenCanvas。跨域图片需允许 CORS。SVG 合成由调用方提供图片或位图。采样失败时使用环境粒子，WebGPU 不可用时切换为 Canvas 2D。dispose 取消任务并清理资源，不触发完成回调。
