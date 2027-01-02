# MaterialLattice

A renderer-independent material toolbox for interactive 2D artwork and future 3D modeling applications.

[简体中文](./README.zh-CN.md)

## Architecture

- `material-lattice`: portable material parameters, validation/normalization, presets, GGX/Schlick direct-light functions, texture-atlas decoding/sampling, and equivalent WGSL.
- `material-lattice/react`: a controlled editor with basic fields, expandable advanced fields and texture slots. UI widget render props and the file-upload callback belong to the consumer.
- RenderLattice consumes the material data and performs native WebGPU/Canvas 2D mask rendering. SVG approximates the same material with gradients, patterns and filters. A future 3D renderer supplies actual mesh normals, view directions, lights and environment radiance.

No product, database, project or authentication concepts enter the package.
Texture references are opaque strings resolved by the host. React is a peer dependency only for the optional editor; the core can be used without React.

## Basic use

```ts
import { defaultMaterial, materialPresets, shadePbr } from "material-lattice";

const material = defaultMaterial();
material.color = "#9eaaba";
material.metallic = 90;
material.roughness = 28;
const stone = materialPresets.find((p) => p.key === "stone")!.parameters;
const rgb = shadePbr(
  [0.6, 0.6, 0.6],
  [0, 0, 1],
  [0, 0, 1],
  [0, 0, 1],
  stone.metallic / 100,
  stone.roughness / 100,
  stone.surface,
  1,
);
```

```tsx
import { MaterialEditor } from "material-lattice/react";
<MaterialEditor
  value={value}
  onChange={setValue}
  upload={async (_slot, file) => storeAuthorizedImage(file)}
/>;
```

## Surface controls

Base colour, metallic, roughness, signed relief, opacity; specular reflection, IOR/Fresnel, transmission, AO, emission, clearcoat, anisotropy, approximate subsurface, iridescence, UV scale/rotation. Eight texture slots: base colour, normal, height, roughness, metallic, AO, emission and opacity. Procedural stone, wood, paper, leather and fabric patterns are generated without external texture assets.

Material presets are editable data, not hard-coded shader modes. MiShop retains its original eight legacy finishes and allows explicit conversion into the custom PBR workflow.

**Limits:** this is a direct-light PBR foundation, not a 3D scene renderer. 2D transmission is opacity/Fresnel appearance, not real scene refraction. SVG is a native vector/filter approximation and does not reproduce all per-pixel WebGPU calculations exactly. True environment reflections, volumetric subsurface scattering and geometric displacement require a future 3D scene renderer.

Currently a private TypeScript workspace package. Run `pnpm --filter material-lattice check` to check its public implementation.
