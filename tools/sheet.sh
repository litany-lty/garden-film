#!/bin/bash
# tools/sheet.sh <tag> <t1> <t2> ... : stills at the given times (640x360, 4 spp), tiled 4x2 into out/sheet_<tag>.jpg
tag=$1; shift
mkdir -p out/tmp
i=0
for t in "$@"; do
  node tools/snap.mjs "out/tmp/${tag}_$i.png" 640x360 "$t" "spp=4" > "out/tmp/${tag}_$i.log" 2>&1 || { echo "snap failed at t=$t"; tail -3 "out/tmp/${tag}_$i.log"; }
  i=$((i+1))
done
ffmpeg -y -loglevel error -i "out/tmp/${tag}_%d.png" -vf "tile=4x2" -frames:v 1 -q:v 3 "out/sheet_${tag}.jpg" && echo "out/sheet_${tag}.jpg"
