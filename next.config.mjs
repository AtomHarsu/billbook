import withSerwistInit from "@serwist/next";
import { randomUUID } from "node:crypto";

// Installable app (PWA): the service worker lives in sw/index.ts and is built to public/sw.js.
const withSerwist = withSerwistInit({
  swSrc: "sw/index.ts",
  swDest: "public/sw.js",
  additionalPrecacheEntries: [{ url: "/offline", revision: randomUUID() }],
  disable: process.env.NODE_ENV === "development",
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  webpack(config, { isServer }) {
    // The bill reader (PaddleOCR + ONNX Runtime) only ever runs in the browser,
    // inside a click handler. Keep it out of the server build, where its Node
    // flavour cannot be bundled.
    if (isServer) {
      const keep = ["onnxruntime-web", "onnxruntime-node", "ppu-paddle-ocr", "ppu-ocv"];
      const prev = config.externals ?? [];
      config.externals = [
        ...(Array.isArray(prev) ? prev : [prev]),
        ({ request }, callback) =>
          request && keep.some((k) => request === k || request.startsWith(`${k}/`))
            ? callback(null, `commonjs ${request}`)
            : callback(),
      ];
    }
    // ONNX Runtime refers to its own file with `new URL(..., import.meta.url)`.
    // Webpack would emit that as a separate asset and then fail to minify it.
    config.module.rules.push({
      test: /node_modules[\\/]onnxruntime-web[\\/]dist[\\/].*\.mjs$/,
      parser: { url: false },
    });
    return config;
  },
};
export default withSerwist(nextConfig);
