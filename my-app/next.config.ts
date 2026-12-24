import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // firebase-admin pulls in jwks-rsa -> jose, whose ESM "webapi" build breaks
  // when Next tries to bundle it for serverless output (works fine in dev,
  // which doesn't bundle the same way) — keep it as a real Node require instead.
  serverExternalPackages: ["firebase-admin", "jwks-rsa", "jose"],
};

export default nextConfig;
