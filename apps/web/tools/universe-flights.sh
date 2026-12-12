#!/usr/bin/env bash
# Turns the home page's camera flights into frame stacks.
#
# The universe on the home page scrubs each flight with the scroll. Jumping a
# <video> around that often stutters and flashes, so each flight is shipped as
# numbered WebP frames that universe.js preloads and shows one by one.
#
# Source videos live in tools/universe-flights/<name>.mp4, where <name> is the
# clip in CLIPS in src/components/universe/universe.js (arrival-approach,
# approach-atrium, atrium-lounge, lounge-hall). To replace a flight, drop the
# new MP4 there under the same name and run, from apps/web:
#
#   bash tools/universe-flights.sh
#
# It writes public/universe/flights/<name>/NNN.webp (1280 wide),
# public/universe/flights/<name>-m/NNN.webp (854 wide, phones) and the frame
# counts to src/components/universe/flights.json. Needs ffmpeg with libwebp.
set -euo pipefail
cd "$(dirname "$0")/.."

SRC=tools/universe-flights
OUT=public/universe/flights
FPS=12          # frames per second of flight; 8 s of flight = 97 frames
QUALITY=58      # WebP quality; no visible loss on these dark, soft scenes

mkdir -p "$OUT"
json="{"
sep=""
for mp4 in "$SRC"/*.mp4; do
  name=$(basename "$mp4" .mp4)
  for variant in "1280:" "854:-m"; do
    width=${variant%%:*}
    suffix=${variant#*:}
    dir="$OUT/$name$suffix"
    rm -rf "$dir"
    mkdir -p "$dir"
    ffmpeg -v error -i "$mp4" -an \
      -vf "fps=$FPS,scale=$width:-2:flags=lanczos" \
      -c:v libwebp -quality "$QUALITY" -compression_level 6 \
      -start_number 0 "$dir/%03d.webp"
  done
  count=$(find "$OUT/$name" -name '*.webp' | wc -l | tr -d ' ')
  mobile=$(find "$OUT/$name-m" -name '*.webp' | wc -l | tr -d ' ')
  if [ "$count" != "$mobile" ]; then
    echo "$name: $count desktop frames but $mobile phone frames" >&2
    exit 1
  fi
  echo "$name: $count frames, $(du -sh "$OUT/$name" | cut -f1) desktop, $(du -sh "$OUT/$name-m" | cut -f1) phone"
  json="$json$sep\"$name\":$count"
  sep=","
done
echo "$json}" > src/components/universe/flights.json
echo "Wrote src/components/universe/flights.json"
