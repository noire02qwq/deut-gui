# 构建阶段：alpine + nodejs（绕开 node 官方镜像的拉取问题）
FROM alpine:3.20 AS builder
RUN sed -i 's/dl-cdn.alpinelinux.org/mirrors.tuna.tsinghua.edu.cn/g' /etc/apk/repositories && \
    apk add --no-cache nodejs npm
WORKDIR /src
COPY package.json .npmrc ./
# 不带 package-lock：个别依赖版本被 registry 撤下时仍可重新解析
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build

# 运行阶段：nginx 托管静态资源 + /api 反代后端
FROM alpine:3.20
RUN sed -i 's/dl-cdn.alpinelinux.org/mirrors.tuna.tsinghua.edu.cn/g' /etc/apk/repositories && \
    apk add --no-cache nginx && \
    mkdir -p /run/nginx
COPY nginx.conf /etc/nginx/http.d/default.conf
COPY --from=builder /src/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
