import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Explicit legacy behaviour (silences the build warning); the app uses no <Link> prefetching.
  partialPrefetching: false,
};

export default nextConfig;
