#!/bin/bash
# enc.sh in.mp4 out-base  → out-base.mp4 (H.264, 640x960, no audio, ≤ ~1.2 MB) + out-base.webm (VP9)
set -e
IN=$1; OUT=$2
# the last frame equals the first (the loop): drop it so the loop has no stutter
N=$(ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=nb_read_frames -of csv=p=0 "$IN")
VF="trim=end_frame=$((N-1)),setpts=PTS-STARTPTS,scale=640:960:flags=lanczos"
for crf in 21 23 25 28 31; do
  ffmpeg -v error -y -i "$IN" -an -vf "$VF" -c:v libx264 -profile:v high -pix_fmt yuv420p -crf $crf -preset slow -movflags +faststart "$OUT.mp4"
  [ $(stat -c%s "$OUT.mp4") -le 1250000 ] && break
done
ffmpeg -v error -y -i "$IN" -an -vf "$VF" -c:v libvpx-vp9 -b:v 0 -crf 34 -row-mt 1 -deadline good -cpu-used 2 "$OUT.webm"
ls -la "$OUT.mp4" "$OUT.webm" | awk '{print $5, $9}'
