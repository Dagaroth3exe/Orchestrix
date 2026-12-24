import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // tabs carry no server data, so prefetched screens can be reused for a while
  experimental: { staleTimes: { static: 1800 } },
  // firebase-admin pulls in jwks-rsa -> jose, whose ESM "webapi" build breaks
  // when Next tries to bundle it for serverless output (works fine in dev,
  // which doesn't bundle the same way) — keep it as a real Node require instead.
  serverExternalPackages: ["firebase-admin", "jwks-rsa", "jose"],
  // Safari and Chrome partition storage by site, so redirect sign-in only works
  // when Firebase's auth handler is served from the app's own domain.
  async rewrites() {
    const handler = "https://orchestrix-7db8b.firebaseapp.com";
    return [
      { source: "/__/auth/:path*", destination: `${handler}/__/auth/:path*` },
      { source: "/__/firebase/:path*", destination: `${handler}/__/firebase/:path*` },
    ];
  },
};

export default nextConfig;
