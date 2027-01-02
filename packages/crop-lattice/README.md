# CropLattice

[简体中文](README.zh-CN.md)

Private React 19 native Canvas crop editor used by MiShop. Run `vp install` and `vp run dev` at the workspace root for live source updates in the app; no separate build is required.

## Usage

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
  return <CropLattice src={src} label="Crop photo" aspectRatio={1} onChange={onChange} />;
}
```

`onChange` reports the source image and a rectangle in original image pixels, or `null` without a valid selection. Omit `aspectRatio` for free cropping. The host handles dialogs, encoding, and uploads. `crop-lattice/geometry` exports the selection algorithms and types without loading React.

## Verification

```sh
vp test packages/crop-lattice
vpx tests/scripts/test-canvas-crop-editor.ts
vpx tests/scripts/test-canvas-crop-crossing.ts
vpx tests/scripts/test-avatar-crop.ts
vpx tests/scripts/test-form-canvas-crop.ts
```

## Using in other projects

Copy only `packages/crop-lattice` into a pnpm workspace covering `packages/*`. Run the following in the consuming app. Compile the package from source with TSX and the automatic JSX runtime. No MiShop aliases, environment variables, or global styles are required.

```sh
pnpm add react@19 react-dom@19 "crop-lattice@workspace:*"
pnpm add -D @types/react@19 @types/react-dom@19
```

Browser requirements: Canvas 2D, Pointer Events, ResizeObserver, IntersectionObserver, and matchMedia.

The default export is the editor. Import `CanvasCropEditorProps` and `CanvasCropSelection` as types. Configure the preview mask with `shapeSrc`, size limits with `minWidth`, `minHeight`, `maxWidth`, `maxHeight`, and interaction with `disabled`.
