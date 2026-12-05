#!/usr/bin/env bash
cd "$(dirname "$0")"
for v in eiffel yamaguchi emu; do
  PYTHONUTF8=1 python build_video.py $v es >/dev/null || exit 1
  python gen_audio.py >/dev/null && python mix.py voice.mp3 music.wav sfx.wav >/dev/null || exit 1
  d=jobs/$v-es; mkdir -p $d; cp web/chapter.json voice.mp3 mix_raw.wav $d/
  python -c "import json;print('$v-es', json.load(open('$d/chapter.json'))['total'])"
done
echo JOBSDONE
