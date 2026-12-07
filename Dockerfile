# build frontend
FROM node AS web_image

# 华为源
# RUN npm config set registry https://repo.huaweicloud.com/repository/npm/

RUN npm install pnpm@9 -g

WORKDIR /build

COPY ./package.json /build

COPY ./pnpm-lock.yaml /build

RUN pnpm install

COPY . /build

ENV NODE_OPTIONS=--max-old-space-size=2048
RUN pnpm run build

# build backend
# go.mod 需要 go >= 1.25.0；alpine 必须 pin 3.18：3.19+ 的 musl 头文件没有 off64_t，
# mattn/go-sqlite3(cgo，base.go/backup.go 仍用它) 编不过(历史坑 go-sqlite3#1164)
FROM golang:1.25-alpine3.18 as server_image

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
