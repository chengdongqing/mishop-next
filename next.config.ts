import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Mapbox requires a browser-readable public token; never inline a secret token.
const mapboxPublicToken = process.env.MAPBOX_ACCESS_TOKEN?.trim() ?? "";
if (mapboxPublicToken && !mapboxPublicToken.startsWith("pk.")) {
  throw new Error("MAPBOX_ACCESS_TOKEN 必须使用 Mapbox 公开 Token（pk. 开头）");
}

const nextConfig: NextConfig = {
  env: { MAPBOX_ACCESS_TOKEN: mapboxPublicToken },
  reactCompiler: true,
  transpilePackages: [
    "chart-lattice",
    "code-lattice",
    "crop-lattice",
    "particle-lattice",
    "material-lattice",
    "render-lattice",
    "return-kit",
    "sku-lattice",
  ],
  turbopack: {
    rules: {
      "./packages/material-lattice/src/**/*.{ts,tsx}": {
        loaders: ["./packages/render-lattice/turbopack-esm-ts.cjs"],
      },
      "./packages/render-lattice/src/**/*.{ts,tsx}": {
        loaders: ["./packages/render-lattice/turbopack-esm-ts.cjs"],
      },
    },
  },
  serverExternalPackages: ["vite-plus", "oxfmt"],
  async rewrites() {
    const port = Number(process.env.MISHOP_REALTIME_PORT ?? 3101);
    if (!Number.isSafeInteger(port) || port < 1024 || port > 65535)
      throw Error("Invalid realtime port");
    return [{ source: "/socket.io", destination: `http://127.0.0.1:${port}/socket.io` }];
  },
  experimental: {
    globalNotFound: true,
    authInterrupts: true,
    serverActions: { bodySizeLimit: "22mb" },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*",
      },
    ],
  },
  outputFileTracingIncludes: {
    "/api/admin/customization/design-archive": ["./src/customization/builtin-templates/*.zip"],
    "/*": [
      "./public/pod-{demo,assets,shapes,fonts,upload}/**/*",
      "./scripts/dist/dynamic-page-editor/assets.json",
    ],
  },
};

const withNextIntl = createNextIntlPlugin();

export default withNextIntl(nextConfig);
