/**
 * 把 Next.js 静态导出产物（out/）搬到 Navio Go 后端约定的 web 目录（dist/）
 *
 * 背景：Navio 的 Dockerfile 与 build.sh 都把 `dist/` 作为前端静态资源根目录，
 * Go 服务启动时通过 `bindWebRouters` 动态绑定该目录下的所有一级条目。
 * Next.js `output: 'export'` 固定输出到 `out/`，所以在构建末尾做一次搬运，
 * 就能让 Dockerfile / build.sh 的部署链路保持原样。
 *
 * 注意：先清空目标 dist，避免旧 Vue 产物（如 assets/、favicon.ico）残留。
 */
import { cp, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, 'out');
const target = resolve(here, '..', 'dist');

await rm(target, { recursive: true, force: true });
await cp(source, target, { recursive: true });
console.log(`[navio-web] 静态产物已同步：${source} -> ${target}`);
