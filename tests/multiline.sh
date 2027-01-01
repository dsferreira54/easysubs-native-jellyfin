#!/usr/bin/env bash
# Synthetic lab video with two independent subtitle tracks.
set -euo pipefail
cd "$(dirname "$0")/../.lab/media"
ffmpeg -loglevel error -y -f lavfi -i 'color=size=640x360:rate=10' -f lavfi -i 'anullsrc=r=48000:cl=stereo' -t 180 -c:v libx264 -preset ultrafast -c:a aac -movflags +faststart Dialogue.mp4
cat >Dialogue.en.srt <<'SRT'
1
00:00:00,000 --> 00:00:06,000
Hello my friend.
We walk to school.

2
00:00:06,000 --> 00:00:12,000
One.
Two.
Three.

3
00:00:12,000 --> 00:00:18,000
Just one line.
SRT
cat >Dialogue.pt.srt <<'SRT'
1
00:00:00,000 --> 00:00:06,000
Olá, meu amigo.
Vamos para a escola.

2
00:00:06,000 --> 00:00:12,000
Um.
Dois.
Três.
SRT
