#!/usr/bin/env bash
set -eu
mkdir -p .lab/media
cd .lab/media
ffmpeg -loglevel error -y -f lavfi -i 'testsrc2=size=640x360:rate=15' -f lavfi -i 'anullsrc=r=48000:cl=stereo' -t 120 -c:v libx264 -preset ultrafast -crf 28 -c:a aac -movflags +faststart Lesson.mp4
python3 - <<'PY'
from pathlib import Path
for language, lines in [('en', ['Hello my friend.', 'We walk to school.', 'Look at the sky.', 'Today is a beautiful day.']),('pt',['Olá meu amigo.', 'Vamos a pé à escola.', 'Olhe para o céu.', 'Hoje é um dia lindo.'])]:
    def time(s):
        return f'00:{s//60:02}:{s%60:02},000'
    Path('Lesson.'+language+'.srt').write_text(''.join(f'{i+1}\n{time(i*6)} --> {time(i*6+6)}\n{lines[i%4]}\n\n' for i in range(20)))
PY
ffmpeg -loglevel error -y -i Lesson.mp4 -i Lesson.en.srt -map 0 -map 1 -c copy -metadata:s:s:0 language=eng Embedded.mkv
