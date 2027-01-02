# CropLattice

[English](README.md)

MiShop 内部 React 19 原生 Canvas 裁剪器。在工作区根目录运行 `vp install` 后使用 `vp run dev` 即可在商城中热更新源码，无需单独构建。

## 使用方式

```tsx
"use client";
import CropLattice, { type CanvasCropSelection } from "crop-lattice";

export function SquareCrop({
  src,
  onChange,
}: {
  src: string | null;
  onChange: (selection: CanvasCropSelection | null) => void;
}) {
  return <CropLattice src={src} label="裁剪图片" aspectRatio={1} onChange={onChange} />;
}
```

`onChange` 返回原图与基于原图像素坐标的选区，无有效选区时返回 `null`。省略 `aspectRatio` 可自由裁剪。弹窗、编码与上传由宿主应用负责。`crop-lattice/geometry` 直接导出选区算法和类型，无需加载 React。

## 验证

```sh
vp test packages/crop-lattice
vpx tests/scripts/test-canvas-crop-editor.ts
vpx tests/scripts/test-canvas-crop-crossing.ts
vpx tests/scripts/test-avatar-crop.ts
vpx tests/scripts/test-form-canvas-crop.ts
```

## 在其他项目中使用

只需将 `packages/crop-lattice` 复制到目标 pnpm 工作区，确保 `pnpm-workspace.yaml` 包含 `packages/*`。在应用目录执行以下命令。该包直接导出 TypeScript 源码，构建工具需支持 TSX 和自动 JSX 运行时。无需商城别名、环境变量或全局样式。

```sh
pnpm add react@19 react-dom@19 "crop-lattice@workspace:*"
pnpm add -D @types/react@19 @types/react-dom@19
```

浏览器需支持 Canvas 2D、Pointer Events、ResizeObserver、IntersectionObserver 和 matchMedia。

根入口默认导出编辑器，另导出类型 `CanvasCropEditorProps` 和 `CanvasCropSelection`。通过 `shapeSrc` 配置形状预览，通过 `minWidth`、`minHeight`、`maxWidth`、`maxHeight` 配置尺寸上下限，通过 `disabled` 控制禁用状态。
