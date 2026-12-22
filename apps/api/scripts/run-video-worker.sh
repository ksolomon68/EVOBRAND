#!/usr/bin/env bash
set -e
# Cron does not inherit the cPanel Node Selector environment.
video_api_dir="$(cd "$(dirname "$0")/.." && pwd)"
video_activation=""
for candidate in "$HOME"/nodevenv/EVOBRAND/apps/api/*/bin/activate; do
  if [ -f "$candidate" ]; then video_activation="$candidate"; break; fi
done
if [ -n "$video_activation" ]; then source "$video_activation"; fi
cd "$video_api_dir"
# One worker at a time. The lock is released by the system when the worker ends,
# however it ends. (Hosts without flock still have the worker's database lock.)
mkdir -p tmp
if command -v flock >/dev/null; then
  exec 9> tmp/video-worker.lock
  flock -n 9 || exit 0
fi
# Longer than the slowest allowed conversion; also stops a running FFmpeg.
max_seconds="${VIDEO_WORKER_MAX_SECONDS:-4200}"
if command -v timeout >/dev/null; then
  exec timeout -k 15 "$max_seconds" node src/video/worker.js --once
fi
exec node src/video/worker.js --once
