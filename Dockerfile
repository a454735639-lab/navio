# build frontend（Navigation UI：Next.js 静态导出）
# 固定到 host 平台(BUILDPLATFORM)原生编译, 避免 arm64 目标下 QEMU 模拟 node/esbuild 触发
# exit 132 (SIGILL); 前端产物 JS/CSS 无架构差异, 打进 arm64 运行时无影响
#
# 使用 Node 24：Tailwind v4 依赖的 magic-string 需要支持 require(esm) 的 Node 版本；
# 同时在 web/package.json 里用 overrides 固定了 magic-string@0.30.21。
# npm run build 会把 out/ 同步到 /build/dist，下游 COPY 路径保持不变。
FROM --platform=$BUILDPLATFORM node:24-alpine AS web_image

WORKDIR /build/web

COPY ./web/package.json ./web/package-lock.json ./

# --ignore-scripts：跳过依赖的 postinstall（本项目不需要原生编译），
# 也避免构建环境缺少编译工具链时失败
RUN npm ci --ignore-scripts

COPY ./web ./

ENV NODE_OPTIONS=--max-old-space-size=2048
RUN npm run build

# build backend
# go.mod 需要 go >= 1.25.0；sqlite 已换纯 Go 驱动(glebarez)，无 cgo，
# 不再受 alpine 版本 off64_t 坑约束(go-sqlite3#1164)，直接 1.25-alpine
FROM golang:1.25-alpine as server_image

WORKDIR /build

COPY ./service .

# 中国国内源
# RUN sed -i "s@dl-cdn.alpinelinux.org@mirrors.aliyun.com@g" /etc/apk/repositories \
#     && go env -w GOPROXY=https://goproxy.cn,direct

RUN apk add --no-cache bash curl gcc git musl-dev

RUN go env -w GO111MODULE=on \
    && export PATH=$PATH:/go/bin \
    && go install -a -v github.com/go-bindata/go-bindata/...@latest \
    && go install -a -v github.com/elazarl/go-bindata-assetfs/...@latest \
    && go-bindata-assetfs -o=assets/bindata.go -pkg=assets assets/... \
    && go mod tidy \
    && go build -o sun-panel --ldflags="-X sun-panel/global.RUNCODE=release -X sun-panel/global.ISDOCKER=true" main.go



# run_image
FROM alpine

# 先装包再 COPY，避免后续 RUN 层把大文件重复打包
RUN apk add --no-cache bash ca-certificates su-exec tzdata

WORKDIR /app

COPY --from=web_image /build/dist /app/web

COPY --from=server_image /build/sun-panel /app/sun-panel

# 中国国内源
# RUN sed -i "s@dl-cdn.alpinelinux.org@mirrors.aliyun.com@g" /etc/apk/repositories

EXPOSE 3002 8443

RUN ./sun-panel -config-reset

CMD ./sun-panel
