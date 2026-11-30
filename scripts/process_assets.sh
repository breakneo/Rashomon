#!/usr/bin/env bash
# 将素材压缩为前端使用的 public/art/*.jpg（按用途限制最长边）
# 优先使用 art/raw2（Google 图像模型重绘版 JPG），没有时回退 art/raw（Qwen-Image 首版 PNG）
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p public/art
maxfor() {
  case "$1" in
    npc_*) echo 640 ;;
    cover_*|open_*) echo 1600 ;;
    end_*) echo 1400 ;;
    slot_*) echo 640 ;;
    ev_*) echo 420 ;;
    *) echo 1200 ;;
  esac
}
shopt -s nullglob
for f in art/raw2/*.jpg art/raw/*.png; do
  name=$(basename "${f%.*}")
  if [[ "$f" == art/raw/* && -f "art/raw2/${name}.jpg" ]]; then continue; fi
  out="public/art/${name}.jpg"
  if [ ! -f "$out" ] || [ "$f" -nt "$out" ]; then
    sips -s format jpeg -s formatOptions 80 -Z "$(maxfor "$name")" "$f" --out "$out" >/dev/null
    echo "processed $name <- $f"
  fi
done
du -sh public/art
