#!/usr/bin/env bash
# Mars course film for phones (plan A, client 2026-12-13: production sharpness): from course_build.py's CRF 8 master
# (KEEP_RAW=1) write HLS with two renditions — 1080x1920 (~7 Mbps) and 720x1280 (~3.5 Mbps), 4 s segments, closed GOPs
# aligned on the segment edges so the loop and any seek land on a keyframe.
#   film_encode.sh MASTER.mkv OUT_DIR   (then OUT_DIR/course.m3u8, hls/ and course.mp4 → public/…/course/)
# SHARP (default 0.7; 0 = off): an unsharp mask baked in at export — polish round 1 of plan A: the Pruna upscale is
# clean but a little soft at phone size, and this brings the window lights and the brush edges back.
# GRAIN (default 0, e.g. 4): a light film grain — tried in polish round 1 and left off (costs bit rate, adds no brush).
set -euo pipefail
src=$1; out=$2; grain=${GRAIN:-0}; sharp=${SHARP:-0.7}
mkdir -p "$out"
fps=24; g=$((fps * 4))
vf_hi="scale=1080:1920:flags=lanczos"; vf_lo="scale=720:1280:flags=lanczos"
if [ "$sharp" != 0 ]; then vf_hi="$vf_hi,unsharp=5:5:$sharp:5:5:0"; vf_lo="$vf_lo,unsharp=5:5:$(python3 -c "print(round($sharp*0.7,3))"):5:5:0"; fi
if [ "$grain" != 0 ]; then vf_hi="$vf_hi,noise=c0s=$grain:c0f=t"; vf_lo="$vf_lo,noise=c0s=$grain:c0f=t"; fi
x264=(-c:v libx264 -preset veryslow -profile:v high -tune film -pix_fmt yuv420p -g $g -keyint_min $g -sc_threshold 0 -an)
rm -rf "$out"/hls && mkdir -p "$out"/hls/1080 "$out"/hls/720
ffmpeg -y -loglevel error -i "$src" -filter_complex "[0:v]split=2[a][b];[a]${vf_hi}[hi];[b]${vf_lo}[lo]" \
  -map '[hi]' "${x264[@]}" -b:v:0 7000k -maxrate:v:0 9000k -bufsize:v:0 14000k \
  -map '[lo]' "${x264[@]}" -b:v:1 3500k -maxrate:v:1 4500k -bufsize:v:1 7000k \
  -f hls -hls_time 4 -hls_playlist_type vod -hls_segment_type fmp4 -hls_fmp4_init_filename init.mp4 -hls_flags independent_segments \
  -var_stream_map "v:0,name:1080 v:1,name:720" -master_pl_name course.m3u8 \
  -hls_segment_filename "$out/hls/%v/s%02d.m4s" "$out/hls/%v/i.m3u8"
mv "$out"/hls/course.m3u8 "$out"/course.m3u8 2>/dev/null || true
sed -i 's#^\(1080\|720\)/#hls/\1/#' "$out"/course.m3u8
# (fMP4 segments, not .ts: a .ts file in public/ is read as TypeScript by tsc and Next.) The fallback for a browser that
# does not play HLS itself: 1080p, two-pass to stay under 19 MB, faststart.
secs=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$src")
rate=$(python3 -c "print(int(19*8e6/$secs*0.96))")
fb=(-vf "$vf_hi" "${x264[@]}" -b:v $rate -maxrate $((rate * 16 / 10)) -bufsize $((rate * 2)) -passlogfile "$out/x264pass")
ffmpeg -y -loglevel error -i "$src" "${fb[@]}" -pass 1 -f mp4 /dev/null
ffmpeg -y -loglevel error -i "$src" "${fb[@]}" -pass 2 -movflags +faststart "$out"/course.mp4
rm -f "$out"/x264pass*
du -sh "$out"/hls/* "$out"/course.mp4; ls -la "$out"/hls/1080 | sort -k5 -n | tail -2
