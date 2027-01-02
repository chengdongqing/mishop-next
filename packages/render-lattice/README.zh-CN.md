# RenderLattice 内置渲染核心

[English](README.md)

这是 MiShop 项目内置的私有渲染核心，用于设计编辑器、模型编辑器、商品预览与图稿导出。源码最初来自独立 RenderLattice 0.1.0 项目的框架无关源码，现于 MiShop 内独立维护，包含场景模型、Canvas、SVG、WebGPU、浏览器字体处理和编辑控件几何，不含应用业务逻辑、独立演示界面、素材、依赖目录或预编译产物。

## 使用方式

根目录通过 pnpm workspace 管理该包，应用使用 workspace:* 依赖，直接引用当前仓库内的 TypeScript 源码，不依赖同级独立项目或 npm 发布包。

| 导入路径                              | 作用                                         |
| ------------------------------------- | -------------------------------------------- |
| render-lattice 或 render-lattice/core | 场景数据、几何、资源接口、编辑操作和公共工具 |
| render-lattice/canvas                 | 原生 Canvas 2D 渲染、图层绘制与合成          |
| render-lattice/svg                    | 原生 SVG 渲染、滤镜和矢量合成                |
| render-lattice/webgpu                 | GPU 材质及透视等加速能力                     |
| render-lattice/editor                 | 通用控制点、选择、缩放、拖拽、旋转与交互几何 |

正常安装 MiShop 依赖后，直接使用项目既有的 开发、构建和测试命令即可。Next.js 开发服务自动编译源码；修改该目录的核心源码后，开发环境会重新编译，不需要单独打包、重新安装库或手工维护 dist。

包内 Turbopack 编译适配器只处理核心源码中 NodeNext ESM 的相对模块路径，使 Next.js 能找到原始 TypeScript 文件。它不修改源文件、不引入渲染运行时依赖，也不影响 Vite+ 测试。

独立检查渲染核心的严格 TypeScript 类型：

    pnpm --filter render-lattice check

## GPU 加速

Canvas 渲染器在绘制前自动准备 WebGPU 材质和透视管线。直接使用同步的 MaterialRenderer、PerspectivePainter 或 CompositePainter 时，可以在首次绘制前等待 `prepareGPU()`。设备不支持 WebGPU、设备丢失或超过资源限制时，回退原生 Canvas 2D；不经过其他图形 API。绘制器持有自己的 GPU 表面，使用完毕调用 dispose() 释放资源。

## 维护与同步

独立 RenderLattice 项目仍然保留，但不是运行 MiShop 的前置条件。未来如需同步其新版本，应先审查源码变更及兼容性，再有意识地更新本包的 src/，保留 MiShop 内置包的导出配置和应用集成。不要隐式覆盖本地已作的核心改动，也不要复制演示资源、node_modules 或编译生成目录。

MiShop 专属的设计数据转换、用户界面、业务规则、资源权限与存储等仍由应用管理，例如 src/customization/rendering/mishop-adapter/。核心包不得反向依赖商城模块。

同步后运行核心类型检查、MiShop 渲染相关单元测试以及真实浏览器的设计、模型、预览和导出回归，确认 SVG 与 Canvas 各路径正常。
