#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Проверка расхождений между answer (существующий) и correctOption (из файла).
Выводит список билетов, где answer не совпадает с correctOption.
"""
import json
import re
import sys
from pathlib import Path

TICKETS_FILE = Path('/home/z/my-project/src/lib/tickets-data.ts')


def normalize(s: str) -> str:
    s = s.lower()
    # Удаляем комментарии в скобках
    s = re.sub(r'\s*\([^)]*\)', '', s)
    s = re.sub(r'[«»"\'()]', ' ', s)
    s = re.sub(r'[^\w\s-]', ' ', s, flags=re.UNICODE)
    s = re.sub(r'\s+', ' ', s).strip()
    return s


def main():
    src = TICKETS_FILE.read_text(encoding='utf-8')
    # Найти все блоки билетов с correctOption
    # Паттерн: { id: 'X-Y', ... answer: '...', ... correctOption: '...', ... }
    ticket_re = re.compile(
        r"\{\s*\n\s*id:\s*'([^']+)',\s*\n(.*?)\n\s*\},",
        re.MULTILINE | re.DOTALL,
    )
    mismatches = []
    total_with_correct = 0
    for m in ticket_re.finditer(src):
        tid = m.group(1)
        body = m.group(2)
        ans_m = re.search(r"answer:\s*'((?:[^'\\]|\\.)*)',", body)
        co_m = re.search(r"correctOption:\s*'((?:[^'\\]|\\.)*)',", body)
        if not (ans_m and co_m):
            continue
        total_with_correct += 1
        answer = ans_m.group(1).encode().decode('unicode_escape')
        correct = co_m.group(1).encode().decode('unicode_escape')
        if normalize(answer) != normalize(correct):
            mismatches.append((tid, answer, correct))

    print(f'Всего с correctOption: {total_with_correct}', file=sys.stderr)
    print(f'Расхождений: {len(mismatches)}', file=sys.stderr)
    print()
    for tid, ans, cor in mismatches:
        print(f"[{tid}]")
        print(f"  answer:        {ans}")
        print(f"  correctOption: {cor}")
        print()


if __name__ == '__main__':
    main()
