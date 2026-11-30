#!/usr/bin/env bash
# Assemble a ready-to-push Hugging Face Space folder (Docker SDK) from this repo.
#   deploy/huggingface/build-space.sh [out-dir]      (default: ./build/hf-space)
# Then:  cd <out-dir> && git init && git remote add origin https://huggingface.co/spaces/<you>/padho-bolo
#        git add . && git commit -m "Padho Bolo demo" && git push -u origin main
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="${1:-$ROOT/build/hf-space}"
rm -rf "$OUT"
mkdir -p "$OUT"
rsync -a --exclude node_modules --exclude dist --exclude test-results --exclude playwright-report \
  "$ROOT/frontend" "$OUT/"
rsync -a --exclude .venv --exclude data --exclude __pycache__ --exclude .pytest_cache --exclude tests \
  "$ROOT/backend" "$OUT/"
rsync -a "$ROOT/contracts" "$OUT/"
cp "$ROOT/deploy/huggingface/Dockerfile" "$ROOT/deploy/huggingface/README.md" "$OUT/"
cp "$ROOT/LICENSE" "$OUT/"
# HF stores binary files (images, wasm) via Xet/LFS; mark them so `git push` accepts them.
printf '*.webp filter=lfs diff=lfs merge=lfs -text\n*.png filter=lfs diff=lfs merge=lfs -text\n' > "$OUT/.gitattributes"
echo "Space folder ready: $OUT"
