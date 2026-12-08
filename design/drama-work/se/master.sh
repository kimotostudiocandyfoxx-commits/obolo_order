#!/bin/bash
# loudness master in place: two-pass loudnorm to -16 LUFS, TP -1.5, video stream copied
F="$1"; T="${F%.mp4}.tmp.mp4"
J=$(ffmpeg -nostats -i "$F" -vn -af loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
mi=$(echo "$J" | python3 -c "import json,sys;d=json.load(sys.stdin);print(d['input_i'],d['input_tp'],d['input_lra'],d['input_thresh'],d['target_offset'])")
read II TP LRA TH OFF <<< "$mi"
ffmpeg -v error -y -i "$F" -c:v copy -af "loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=$II:measured_TP=$TP:measured_LRA=$LRA:measured_thresh=$TH:offset=$OFF:linear=true,aresample=48000" -c:a aac -b:a 192k -aspect 16:9 "$T" && mv "$T" "$F"
ffmpeg -nostats -i "$F" -vn -af ebur128=peak=true -f null - 2>&1 | grep -A14 Summary | grep -E "I:|Peak:|LRA:" | tr -s ' ' | tr '\n' ' '; echo
