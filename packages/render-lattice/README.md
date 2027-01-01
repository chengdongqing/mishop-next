# Embedded RenderLattice

[简体中文](README.zh-CN.md)

Private framework-neutral renderer used by MiShop's design and model editors,
preview and artwork export. This package is a source-only copy of the independent
RenderLattice 0.1.0 project's src/ at the time of integration, including core,
Canvas, SVG, WebGL, browser font handling and editor geometry. It does not contain
the standalone Next Story Lab, React/Ant Design UI, story assets, installed
dependencies, generated dist, or application business logic.

## Usage

The root pnpm-workspace.yaml includes packages/_. The root application depends
on render-lattice: workspace:_; the package subpaths render-lattice/core,
render-lattice/canvas, render-lattice/svg, render-lattice/webgl and
render-lattice/editor point directly to this package's TypeScript sources.
After ordinary installation, normal Next development and build and Vite+ tests
consume the same in-tree sources. There is no manual package installation or
library build before development. Next's scoped Turbopack loader adapts relative
NodeNext .js source specifiers without mutating the package. Vite+ resolves the
same imports natively.

Type-check the engine independently with:

    pnpm --filter render-lattice check

## Sync and maintenance

The standalone project remains independent. No sibling directory is required
for installing or running MiShop. If intentionally importing a later engine
revision, review upstream changes and compatibility before copying its src/
into this package. Copy only the framework-neutral engine, retain the in-repo
package.json exports, and run engine and MiShop integration tests. Do not copy demo
configuration, assets, node_modules or compiled output. Do not overwrite local
engine changes implicitly. App-specific mappings belong in
src/customization/rendering/mishop-adapter/; keep them separate from this core.
