
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas"],
  outputFileTracingIncludes: {
    "/api/ai/timetable": ["./node_modules/pdfjs-dist/**/*"],
  },
  allowedDevOrigins: ["192.168.0.101","10.124.10.3"],
  async rewrites() {
    return [
      {
        source: "/api/backend/:path*",
        destination: `${process.env.FASTAPI_URL || "http://127.0.0.1:8000"}/:path*`,
      },
    ];
  },
};

export default nextConfig;

