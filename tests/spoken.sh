#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.lab/media"
# An independent fixture with known, synthetic speech for the optional models and Anki tests.
espeak-ng -v en-us -s 135 -w ../example.wav 'Hello my friend. We walk to school. Look at the sky. Today is a beautiful day.'
ffmpeg -loglevel error -y -i Lesson.mp4 -stream_loop -1 -i ../example.wav -map 0:v -map 1:a -t 42 -c:v copy -ar 48000 -c:a aac -movflags +faststart Spoken.mp4
cp Lesson.en.srt Spoken.en.srt
