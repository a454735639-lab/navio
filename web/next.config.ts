import type { NextConfig } from 'next';

/**
 * Navio 前端构建配置
 *
 * 与 NavDeck 的关键差异：输出为**纯静态站点**（output: 'export'）。
 *
 * 原因：Navio 的 Go 后端（Gin）本身就是一个完整的 HTTP 服务，它已经通过
 * `web_path` 目录托管前端产物，并在 `NoRoute` 里回退到 index.html 支持
 * history 路由。保持静态导出意味着：
 *   - 部署仍是「一个 Go 二进制 + 一份静态资源」，不引入 Node 运行时；
 *   - 与改造前 Vue SPA 的部署模型完全一致，NAS 上无需额外进程；
 *   - 所有数据请求直接打到 Go 的 /api/*，前端不再有自己的 API 层。
 *
 * 代价：不能用 Server Components 取数、不能用 Next 的 API Routes、
 * 不能用 middleware。取数一律走客户端 SWR，鉴权用 navio 的 token。
 */
const nextConfig: NextConfig = {
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  // 父目录 navio/ 有 pnpm-lock.yaml，不固定 root 会让 Turbopack 把
  // workspace 根推到上层，导致 node_modules 解析错位
  turbopack: { root: __dirname },
  output: 'export',
  // 静态导出：每个路由产出 xxx/index.html，配合 Go 的 NoRoute 回退可直接托管
  trailingSlash: true,
  images: {
    // 静态导出不支持 Next 的图片优化服务
    unoptimized: true,
  },
  experimental: {
    // 关闭 dev 持久化缓存，避免复用损坏的 .next/dev 产物
    turbopackFileSystemCacheForDev: false,
  },
};

export default nextConfig;
