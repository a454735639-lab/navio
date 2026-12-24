# Navio 前端改造说明（Vue → React / NavDeck 交互）

## 结论

Navio 前端已从 Vue 3 + naive-ui 重写为 **React 19 + Next.js 16（静态导出）+ Astryx**，
界面与交互范式对齐 [NavDeck](https://github.com/wavesbig/navdeck)：
全屏壁纸、点阵时钟、右上浮动工具栏（统一编辑模式）、右键菜单、5 秒 toast 撤销删除、
Ctrl+K 拼音搜索、Widget 栏。

**Go 后端一行未改**：网络探针、ACME 证书、图库/公开图库、文件管理、多用户、OpenAPI 全部保留。
部署模型不变：仍是一个 Go 二进制托管静态资源，不引入 Node 运行时。

## 目录结构

```
navio/
├── service/              # Go 后端（未改动）
├── dist/                 # 前端静态产物（Go 的 bindWebRouters 托管）
├── web/                  # 新增：React/Next.js 前端源码
│   ├── src/lib/navio/
│   │   ├── client.ts          # Navio API 客户端（HTTP 恒 200、token 头、业务码）
│   │   ├── types.ts           # Go 侧 json tag 的 DTO 类型
│   │   ├── endpoints.ts       # 97 个接口的类型化封装
│   │   ├── adapt.ts           # ItemIcon→Card / ItemGroup→Category 适配
│   │   └── network-probe.ts   # Navio 网络位置探针（从 Vue 版移植）
│   ├── src/lib/preferences.ts # 偏好存储（UserConfig.panel.__navdeck）
│   ├── src/services/          # 兼容 NavDeck 组件的 service 门面
│   └── copy-dist.mjs          # 静态导出 out/ → dist/
├── Dockerfile            # 已改：node:24-alpine 构建 web/
├── build.sh              # 已改：buildFrontend 指向 web/
└── .gitignore            # 已补 .next/、web/out/
```

## 关键设计决策

### 1. 为什么静态导出而不是 Next.js 服务端
Go 的 Gin 服务已通过 `bindWebRouters` 托管 `dist/` 并在 `NoRoute` 回退 `index.html`。
`output: 'export'` 让部署仍保持「单二进制 + 静态资源」，无需额外 Node 进程。
代价：不能用 Server Components / middleware，取数改客户端 SWR，鉴权改客户端 `AuthGate`。

### 2. 偏好如何做到不改后端
`models.UserConfig.panel` 本身是自由 JSON map。NavDeck 的偏好（主题、壁纸、字号、
Widget 实例、日期项、网络探针配置）统一存在 `panel.__navdeck` 命名空间，不覆盖 Vue 版旧键。
⚠️ 后端 `userConfig/set` 是**整体覆盖**语义，写入必须「读 → 合并 → 回写」；
新账号无记录时 `get` 返回 `code=1202`，按默认配置处理。

### 3. 认证
- `POST /api/login` 返回 `{ token, userInfo }`，token 存 `localStorage['navio-token']`
- 后续请求带 `token` 请求头（不是 `Authorization`）
- `client.ts` 在 `code=1000/1001` 时自动清 token 跳 `?next=` 登录页
- 所有业务响应 HTTP 恒 200，成功判据是 `code === 0`

### 4. 卡片图标
Navio 的 `icon` 是三态结构体（1 文字 / 2 图片 URL / 3 在线图标），NavDeck 只认 URL 字符串。
适配层保留结构体到 `Card.navioIcon`，由 `NavioIconImage` 渲染；`Card.icon` 仅在图片态填 URL。

### 5. 网络位置探针
从 Vue 版 `src/views/home/components/ItemCards/common/index.ts` 逐条移植到
`web/src/lib/navio/network-probe.ts`：https 探针判定 LAN/Tailscale、100.64/10 CGNAT 判定、
多候选地址按顺序探测（900ms 总预算）、混合内容短路、60s 缓存。

### 6. 与 NavDeck 的能力差异
| 能力 | 状态 |
|---|---|
| 浮动工具栏 / 统一编辑模式 / 右键菜单 / toast 撤销 | 完整保留 |
| Ctrl+K 拼音搜索 / 拼音首字母匹配 | 完整保留（客户端算，零网络往返） |
| Widget 栏（NAS 状态 / 资源水位 / 倒数日 / 正数日） | 完整保留，数据源改为 Navio 监控/Docker 接口 |
| 全屏壁纸 / 主题 / 字号 / 毛玻璃卡片 | 完整保留 |
| 网络探针 / ACME / 图库 / 文件管理 / 多用户 / 备份 | Navio 独立设置页 |
| qBittorrent / 端口助手 Widget | 移除（Navio 无对应数据源） |
| Lucky / Gately 反代同步 / SunPanel 导入 / 自定义搜索引擎 | 移除（Navio 无对应后端） |
| 内置图标库 | Navio 无随包图标库，保留 favicon 抓取 / 图片 URL / 上传 |

## 构建与验证

```bash
cd web
npm install --ignore-scripts
npm run build     # next build + copy-dist.mjs → ../dist
```

已验证：
- `tsc --noEmit`：0 错误
- `next build`：17 个静态页面全部生成，0 错误
- `vitest run`：11 文件 / 109 用例全部通过
- 浏览器实测（本地 mock API）：登录、主页、拼音搜索、编辑模式、右键菜单、
  toast 撤销、Widget、设置首页、网络探针页均正常渲染与交互

> 注意：构建需 Node 24（Tailwind v4 依赖的 `magic-string` 需 `require(esm)` 支持），
> 且 `package.json` 用 `overrides` 固定 `magic-string@0.30.21`。
> `next.config.ts` 必须固定 `turbopack.root`，否则会误把父目录 `pnpm-lock.yaml` 当 workspace 根。

## 部署到 NAS

与改造前完全一致：
```bash
docker compose up -d --build
```
或通过 `build.sh -f` 构建前端后打包 Go 二进制。原有 `conf/` 数据卷格式不变，可直接升级。
