# Navio

**Navio** 是一个自托管的家庭导航面板 —— 基于 [hslr-s/sun-panel](https://github.com/hslr-s/sun-panel)（MIT）二次开发，
在保留其核心体验的同时，补齐了图库、公开图库、备份迁移，并内置了「网络位置探针」：
无论你在家、走 Tailscale，还是在外面，卡片都会自动选择最快的内网/远程地址。

**Navio is a self-hosted home navigation panel** — a fork of [hslr-s/sun-panel](https://github.com/hslr-s/sun-panel) (MIT)
with gallery, public gallery, backup & migration built in, plus a **network location probe**
so cards automatically pick the fastest LAN / Tailscale / WAN address.

## 功能亮点 / Highlights

- 内外网自动切换：https 页面下也能判断 内网 / Tailscale / 外网
- 图库 & 公开图库（原 PRO 功能，本版内置）
- 备份与迁移（整库 zip）
- 通用文件管理（任意文件上传、外链）
- 证书：内置 ACME（DNS-01，当前支持 Cloudflare），自动续期，无需外部容器
- Docker 单镜像部署

## 截图 / Screenshots

| 登录 / Login | 首页（含网络延迟）/ Home |
|---|---|
| ![login](docs/screenshots/login.jpg) | ![home](docs/screenshots/home-latency.jpg) |

| 首页 / Home | 系统应用 / System apps |
|---|---|
| ![home2](docs/screenshots/home.jpg) | ![apps](docs/screenshots/apps.jpg) |

## 快速开始 / Quick start

```yaml
services:
  navio:
    image: ghcr.io/a454735639-lab/navio:latest
    container_name: navio
    ports:
      - "3002:3002"   # 面板
      - "8443:8443"   # 可选：网络探针（TLS）
    volumes:
      - ./conf:/app/conf
```

内网自动判定（可选）需要两条灰云 DNS 记录 + 证书，详见 [docs/NETWORK-PROBE.md](docs/NETWORK-PROBE.md)。

## 本地开发 / Local development

> 默认数据库是 SQLite（`conf/conf.ini` 中 `database_drive=sqlite`），首次启动自动建表 + 创建管理员账号。
> 默认管理员密码首启时生成 12 位强随机串，**明文写在 `service/conf/firstboot.txt`**（0600 权限），首登后请删除该文件。

### 1. 前端 dev server

```bash
pnpm install
pnpm dev   # http://localhost:1003  （默认 1002，被占用时自动切到 1003）
```

`.env` 中 `VITE_PROXY_TARGET`（默认 `http://127.0.0.1:3002/`）会被 `vite.config.ts` 用作 dev proxy 的后端目标。

### 2. 后端（Go，SQLite 驱动已换成纯 Go 的 `glebarez/sqlite`，无需 cgo/gcc）

```bash
# 进入 service 目录，构建主二进制（docker_tool.go 带 build tag，默认不参与）
cd service
go build -o ../bin/navio-service main.go

# 运行时指定资源目录 + 让 SQLite 落在 service/database/database.db
export ASSETS_DIR="$(pwd)/assets"
../bin/navio-service
# 监听 0.0.0.0:3002
```

可选环境变量：
- `NAVI_INITIAL_ADMIN_PASSWORD` — 覆盖首启生成的随机管理员密码
- `TRUSTED_PROXIES` — 可信代理白名单（逗号分隔，支持 CIDR），默认 `127.0.0.1,::1`
- `GIN_MODE` — `release` 关闭 GIN debug 日志

### 3. 验证

```bash
curl -X POST http://127.0.0.1:3002/api/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"<从 conf/firstboot.txt 取>"}'
```

成功返回 `{"code":0,"data":{...,"token":"..."}}`。前端登录页输入对应账号密码即可。

## 版权与许可 / License & attribution

- 本项目基于 [hslr-s/sun-panel](https://github.com/hslr-s/sun-panel) 二次开发，感谢原作者。
- 原项目与本仓库均采用 [MIT License](LICENSE)，版权归各自作者所有。
- "Sun-Panel" 名称与商标归原项目所有；本项目为独立分支，使用独立名称 **Navio**。
