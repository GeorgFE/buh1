#!/usr/bin/env python3
"""
Генератор MP3 для разделов тренажёра 1С:Профессионал.

Использует Microsoft Edge TTS (edge-tts) с натуральным русским женским голосом
ru-RU-SvetlanaNeural. Настройки по умолчанию соответствуют запросу пользователя:
  - russian female → ru-RU-SvetlanaNeural
  - extra fast → rate = +50%

Особенности:
1. Разбивает длинный текст на чанки по предложениям (до 2500 символов).
2. Генерирует MP3 для каждого чанка через edge-tts.
3. Склеивает все чанки в один MP3 через ffmpeg.

Использование:
  python3 scripts/generate-mp3-edge.py 1                 # один раздел, default +50%
  python3 scripts/generate-mp3-edge.py 1 --rate +30      # своя скорость
  python3 scripts/generate-mp3-edge.py 1 --voice Dmitry  # мужской голос
  python3 scripts/generate-mp3-edge.py all               # все 14 разделов
"""

import argparse
import asyncio
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import edge_tts

TXT_DIR = Path("upload/compact-txt")
OUT_DIR = Path("upload/mp3")

# Доступные русские голоса edge-tts
VOICES = {
    "svetlana": "ru-RU-SvetlanaNeural",  # женский, дружелюбный (по умолчанию)
    "dmitry": "ru-RU-DmitryNeural",      # мужской, дружелюбный
}

MAX_CHUNK = 2500  # edge-tts не принимает очень длинный текст, разбиваем


def split_text(text: str, max_len: int = MAX_CHUNK) -> list[str]:
    """Разбивает текст на чанки по предложениям (перенос строки = граница)."""
    # Текст уже разбит на строки (вопросы). Используем перенос строки как границу.
    lines = text.split("\n")
    chunks: list[str] = []
    current = ""
    for line in lines:
        line = line.strip()
        if not line:
            continue
        if len(current) + len(line) + 1 <= max_len:
            current = (current + " " + line).strip() if current else line
        else:
            if current:
                chunks.append(current)
            # Если одна строка длиннее max_len — режем по словам
            if len(line) > max_len:
                words = line.split()
                buf = ""
                for w in words:
                    if len(buf) + len(w) + 1 <= max_len:
                        buf = (buf + " " + w).strip() if buf else w
                    else:
                        if buf:
                            chunks.append(buf)
                        buf = w
                current = buf
            else:
                current = line
    if current:
        chunks.append(current)
    return chunks


async def synthesize_chunk(
    text: str, voice: str, rate: str, out_path: Path,
    max_retries: int = 3, timeout_sec: float = 90.0,
) -> bool:
    """Синтезирует один чанк через edge-tts с таймаутом и retry.

    Возвращает True при успехе, False при неудаче после всех попыток.
    """
    import asyncio as _aio

    for attempt in range(1, max_retries + 1):
        try:
            communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate)
            await _aio.wait_for(communicate.save(str(out_path)), timeout=timeout_sec)
            # Проверим, что файл создан и не пустой
            if out_path.exists() and out_path.stat().st_size > 100:
                return True
            # Файл пустой/мелкий — попробуем ещё раз
            out_path.unlink(missing_ok=True)
            print(f" (пустой файл, retry {attempt}/{max_retries})", end="", flush=True)
        except _aio.TimeoutError:
            print(f" (timeout {timeout_sec:.0f}s, retry {attempt}/{max_retries})", end="", flush=True)
        except Exception as e:
            print(f" (err: {str(e)[:50]}, retry {attempt}/{max_retries})", end="", flush=True)
        # Небольшая пауза перед retry
        await _aio.sleep(2 * attempt)
    return False


async def generate_section(section_num: int, voice_id: str, rate: str, skip_existing: bool = True) -> Path | None:
    """Генерирует MP3 для указанного раздела."""
    padded = f"{section_num:02d}"
    # Находим txt-файл раздела
    txt_files = list(TXT_DIR.glob(f"razdel-{padded}-*.txt"))
    if not txt_files:
        print(f"✗ Раздел {section_num}: txt-файл не найден")
        return None
    txt_file = txt_files[0]
    out_mp3 = OUT_DIR / f"razdel-{padded}.mp3"

    # Пропускаем уже готовые валидные файлы
    if skip_existing and out_mp3.exists() and out_mp3.stat().st_size > 5000:
        # Проверим длительность — должна быть > 30 сек
        dur_proc = subprocess.run(
            ["ffprobe", "-v", "quiet", "-show_entries", "format=duration",
             "-of", "default=noprint_wrappers=1:nokey=1", str(out_mp3)],
            capture_output=True, text=True,
        )
        try:
            dur = float(dur_proc.stdout.strip()) if dur_proc.stdout.strip() else 0
        except ValueError:
            dur = 0
        if dur > 30:
            print(f"── Раздел {section_num} ── ✓ УЖЕ ГОТОВ ({out_mp3.stat().st_size//1024} KB, {dur:.0f} сек) — пропускаем")
            return out_mp3
        else:
            print(f"── Раздел {section_num} ── ⚠ файл существует но битый ({dur:.0f} сек) — перегенерирую")

    text = txt_file.read_text(encoding="utf-8")
    print(f"── Раздел {section_num} ──")
    print(f"   источник: {txt_file.name} ({len(text)} символов)")
    print(f"   голос: {voice_id}, скорость: {rate}")

    chunks = split_text(text)
    print(f"   чанков: {len(chunks)}")

    # Генерируем каждый чанк во временный файл
    tmp_dir = Path(tempfile.mkdtemp(prefix=f"tts-{padded}-"))
    chunk_files: list[Path] = []
    try:
        for i, chunk in enumerate(chunks, 1):
            chunk_path = tmp_dir / f"chunk-{i:03d}.mp3"
            print(f"   [{i}/{len(chunks)}] синтез ({len(chunk)} символов)...", end="", flush=True)
            ok = await synthesize_chunk(chunk, voice_id, rate, chunk_path)
            if ok:
                chunk_files.append(chunk_path)
                print(f" ✓")
            else:
                print(f" ✗ FAILED (пропускаем чанк после 3 retry)")
                # Запишем в лог, но продолжим — лучше частичный MP3, чем никакого

        # Если все чанки упали — нечего склеивать
        if not chunk_files:
            print(f"   ✗ ВСЕ чанки упали — раздел {section_num} пропущен")
            return None

        # Склеиваем все чанки через ffmpeg concat
        concat_list = tmp_dir / "concat.txt"
        concat_list.write_text(
            "\n".join(f"file '{cf.absolute()}'" for cf in chunk_files),
            encoding="utf-8",
        )

        print(f"   склейка {len(chunk_files)} файлов в финальный MP3...")
        result = subprocess.run(
            [
                "ffmpeg", "-y", "-f", "concat", "-safe", "0",
                "-i", str(concat_list),
                "-c:a", "libmp3lame", "-b:a", "96k",
                str(out_mp3),
            ],
            capture_output=True,
            text=True,
        )
        if result.returncode != 0:
            print(f"   ✗ ffmpeg ошибка: {result.stderr[-500:]}")
            return None

        # Получаем длительность
        dur_proc = subprocess.run(
            ["ffprobe", "-v", "quiet", "-show_entries", "format=duration",
             "-of", "default=noprint_wrappers=1:nokey=1", str(out_mp3)],
            capture_output=True, text=True,
        )
        duration = float(dur_proc.stdout.strip()) if dur_proc.stdout.strip() else 0
        size_mb = out_mp3.stat().st_size / (1024 * 1024)
        m, s = divmod(int(duration), 60)
        print(f"   ✅ готов: {out_mp3}")
        print(f"      размер: {size_mb:.2f} MB, длительность: {m}:{s:02d} ({duration:.1f} сек)")
        print()
        return out_mp3

    finally:
        # Чистим временные файлы
        for cf in chunk_files:
            try:
                cf.unlink()
            except OSError:
                pass
        try:
            (tmp_dir / "concat.txt").unlink(missing_ok=True)
            tmp_dir.rmdir()
        except OSError:
            pass


async def main():
    parser = argparse.ArgumentParser(description="Генератор MP3 для разделов 1С:Профессионал")
    parser.add_argument("sections", nargs="+", help="Номера разделов (1-14) или 'all'")
    parser.add_argument("--voice", default="svetlana",
                        choices=["svetlana", "dmitry"],
                        help="Голос: svetlana (жен, по умолч.) или dmitry (муж)")
    parser.add_argument("--rate", default="+50%",
                        help="Скорость: +0%% (норма), +30%% (быстро), +50%% (extra fast, по умолч.)")
    args = parser.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    voice_id = VOICES[args.voice]
    rate = args.rate

    print("=== Генератор MP3 (Microsoft Edge TTS) ===")
    print(f"Голос: {voice_id} ({'женский' if args.voice == 'svetlana' else 'мужской'})")
    print(f"Скорость: {rate} ({'extra fast' if '+50' in rate else 'custom'})")
    print()

    if args.sections == ["all"]:
        sections = list(range(1, 15))
    else:
        sections = []
        for s in args.sections:
            try:
                sections.append(int(s))
            except ValueError:
                print(f"⚠ Неверный номер раздела: {s}")

    results: list[tuple[int, Path | None]] = []
    for num in sections:
        mp3 = await generate_section(num, voice_id, rate)
        results.append((num, mp3))

    print("=== ИТОГ ===")
    for num, mp3 in results:
        if mp3 and mp3.exists():
            size_mb = mp3.stat().st_size / (1024 * 1024)
            print(f"  Раздел {num:2d}: ✓ {mp3.name} ({size_mb:.2f} MB)")
        else:
            print(f"  Раздел {num:2d}: ✗ ошибка")


if __name__ == "__main__":
    asyncio.run(main())
