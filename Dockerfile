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
# 从魔搭社区拉取 24kHz Kokoro v1.1 int8 中文多男声神经语音核心文件（sherpa-onnx v2 无需 espeak-ng-data）
RUN mkdir -p /app/models/tts-kokoro/dict/pos_dict && \
  BASE="https://www.modelscope.cn/models/liaowenbin/kokoro-int8-multi-lang-v1_1/resolve/master" && \
  for f in \
    model.int8.onnx voices.bin tokens.txt lexicon-zh.txt lexicon-us-en.txt \
    phone-zh.fst date-zh.fst number-zh.fst \
    dict/hmm_model.utf8 dict/idf.utf8 dict/jieba.dict.utf8 dict/stop_words.utf8 dict/user.dict.utf8 \
    dict/pos_dict/char_state_tab.utf8 dict/pos_dict/prob_emit.utf8 dict/pos_dict/prob_start.utf8 dict/pos_dict/prob_trans.utf8; do \
    curl -fsSL --retry 5 --retry-delay 2 "${BASE}/${f}" -o "/app/models/tts-kokoro/${f}"; \
  done
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server ./server
EXPOSE 7860
CMD ["node", "server/index.mjs"]
