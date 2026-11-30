#!/usr/bin/env bash
# 将 art/raw/*.png 压缩为前端使用的 public/art/*.jpg（按用途限制最长边）
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p public/art
for f in art/raw/*.png; do
  name=$(basename "$f" .png)
  case "$name" in
    npc_*) max=640 ;;
    cover_*|open_*) max=1600 ;;
    end_*) max=1400 ;;
    slot_*) max=640 ;;
    ev_*) max=420 ;;
    *) max=1200 ;;
  esac
  out="public/art/${name}.jpg"
  if [ ! -f "$out" ] || [ "$f" -nt "$out" ]; then
    sips -s format jpeg -s formatOptions 78 -Z "$max" "$f" --out "$out" >/dev/null
    echo "processed $name"
  fi
done
du -sh public/art
