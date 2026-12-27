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
    "/*": ["./public/pod-{demo,assets,shapes,fonts,upload}/**/*"],
  },
};

const withNextIntl = createNextIntlPlugin();

export default withNextIntl(nextConfig);
