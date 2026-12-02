# 构建阶段
FROM golang:1.25-alpine AS builder
ENV GOPROXY=https://goproxy.cn,direct
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/server ./cmd/server

# 运行阶段（纯静态 Go 二进制，无需额外系统包）
FROM alpine:3.20
WORKDIR /app
COPY --from=builder /out/server /app/server
ENV HTTP_ADDR=":8000" \
    DATA_DIR=/data \
    INFERENCE_URL=http://inference:8001 \
    INFER_TIMEOUT_MINUTES=180 \
    MAX_UPLOAD_MB=512
EXPOSE 8000
ENTRYPOINT ["/app/server"]
