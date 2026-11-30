FROM node:22-slim AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --registry=https://registry.npmmirror.com --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=7860
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl libgomp1 && rm -rf /var/lib/apt/lists/*
COPY --from=builder /app/package*.json ./
RUN npm ci --omit=dev --registry=https://registry.npmmirror.com --no-audit --no-fund
# 从魔搭社区拉取 31MB AISHELL-3 中文多说话人轻量 ONNX 语音模型（零外链 API 依赖）
RUN mkdir -p /app/models/tts-aishell3 && \
  for f in model.onnx lexicon.txt tokens.txt speakers.txt date.fst new_heteronym.fst number.fst phone.fst; do \
    curl -fsSL "https://www.modelscope.cn/models/jianbing181/tts-vits-icefall-zh-aishell3/resolve/master/${f}" -o "/app/models/tts-aishell3/${f}"; \
  done
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server ./server
EXPOSE 7860
CMD ["node", "server/index.mjs"]
