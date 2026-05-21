/** @type {import("next").NextConfig} */
const nextConfig = {
  transpilePackages: ["@guji/core", "@guji/skills", "@guji/render-html", "@guji/agents"],
  experimental: { typedRoutes: false },
};
export default nextConfig;