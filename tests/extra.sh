#!/usr/bin/env bash
# Additional fixtures for the Jellyfin OSD, a styled ASS track and a movie with no tracks.
set -euo pipefail
cd "$(dirname "$0")/../.lab/media"
for title in Bare Styled; do
  if [[ ! -e "$title.mp4" ]]; then
    ffmpeg -loglevel error -i Lesson.mp4 -t 40 -c copy -movflags +faststart "$title.mp4"
  fi
done
cat > Styled.en.ass <<'ASS'
[Script Info]
Title: EasySubs Web
ScriptType: v4.00+
PlayResX: 640
PlayResY: 360

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,28,&H0000FFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,0,8,10,10,32,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.00,0:00:15.00,Default,,0,0,0,,Styled subtitle.
Dialogue: 0,0:00:15.00,0:00:39.00,Default,,0,0,0,,Second sentence.
ASS
