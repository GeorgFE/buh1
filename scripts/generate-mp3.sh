#!/usr/bin/env bash
#
# Генератор MP3 аудио для разделов тренажёра 1С:Профессионал.
#
# Использует espeak-ng (офлайн TTS с поддержкой русского) + ffmpeg.
# Вход:  upload/compact-txt/razdel-NN-*.txt  (чистый текст, только буквы/цифры/пробелы)
# Выход: upload/mp3/razdel-NN.mp3
#
# Запуск:
#   ./scripts/generate-mp3.sh 1        # только 1 раздел
#   ./scripts/generate-mp3.sh 1 4 9    # разделы 1, 4, 9
#   ./scripts/generate-mp3.sh all      # все 14 разделов
#
# Параметры espeak-ng:
#   -v ru           — русский голос
#   -s 160          — скорость 160 слов/мин (норма ~180; чуть медленнее для учебного материала)
#   -a 150          — амплитуда (громкость) 150 (норма 100)
#   -g 5            — пауза между словами 5 мс (для разборчивости)
#   -p 50           — питч 50 (норма 50)
#
set -euo pipefail

TXT_DIR="upload/compact-txt"
OUT_DIR="upload/mp3"
mkdir -p "$OUT_DIR"

SPEED="${TTS_SPEED:-160}"       # слов/мин
AMP="${TTS_AMP:-150}"           # громкость 0-200
GAP="${TTS_GAP:-5}"             # пауза между словами, мс
MP3_BITRATE="${MP3_BITRATE:-96}" # kbps

generate_one() {
  local num="$1"
  local padded
  padded=$(printf "%02d" "$num")
  local txt_file
  txt_file=$(ls "$TXT_DIR"/razdel-"${padded}"-*.txt 2>/dev/null | head -1 || true)
  if [ -z "$txt_file" ]; then
    echo "✗ Раздел $num: txt-файл не найден в $TXT_DIR/"
    return 1
  fi
  local out_wav="$OUT_DIR/razdel-${padded}.wav"
  local out_mp3="$OUT_DIR/razdel-${padded}.mp3"

  local txt_size
  txt_size=$(wc -c < "$txt_file")

  echo "── Раздел $num ──"
  echo "   источник: $txt_file ($txt_size байт)"

  # Шаг 1: txt → WAV через espeak-ng (русский голос)
  espeak-ng -v ru -s "$SPEED" -a "$AMP" -g "$GAP" -p 50 \
    -f "$txt_file" -w "$out_wav" 2>/dev/null
  local wav_dur
  wav_dur=$(ffprobe -v quiet -show_entries format=duration \
    -of default=noprint_wrappers=1:nokey=1 "$out_wav")
  echo "   WAV: $(ls -la "$out_wav" | awk '{print $5}') байт, ${wav_dur} сек"

  # Шаг 2: WAV → MP3 через ffmpeg
  ffmpeg -y -i "$out_wav" -codec:a libmp3lame -b:a "${MP3_BITRATE}k" \
    "$out_mp3" 2>/dev/null
  local mp3_size
  mp3_size=$(ls -la "$out_mp3" | awk '{print $5}')
  local mp3_dur
  mp3_dur=$(ffprobe -v quiet -show_entries format=duration \
    -of default=noprint_wrappers=1:nokey=1 "$out_mp3")
  echo "   MP3: $mp3_size байт, ${mp3_dur} сек"
  echo "   ✅ готов: $out_mp3"
  echo ""

  # Удаляем промежуточный WAV для экономии места
  rm -f "$out_wav"
}

# ──────────────────────────────────────────────────────────────────────
echo "=== Генератор MP3 для разделов тренажёра 1С:Профессионал ==="
echo "Параметры: скорость=$SPEED слов/мин, громкость=$AMP, пауза=$GAP мс, битрейт=$MP3_BITRATE kbps"
echo ""

if [ "$#" -eq 0 ]; then
  echo "Использование:"
  echo "  $0 1            # один раздел"
  echo "  $0 1 4 9        # несколько разделов"
  echo "  $0 all          # все 14 разделов"
  exit 1
fi

if [ "$1" = "all" ]; then
  for n in 1 2 3 4 5 6 7 8 9 10 11 12 13 14; do
    generate_one "$n" || true
  done
else
  for n in "$@"; do
    generate_one "$n" || true
  done
fi

echo "=== Готово ==="
echo "Файлы в: $OUT_DIR/"
ls -la "$OUT_DIR"/razdel-*.mp3 2>/dev/null || echo "(нет файлов)"
