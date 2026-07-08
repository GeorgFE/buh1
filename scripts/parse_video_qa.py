#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Парсер файла chat-Анализ видео с вопросами и ответами.txt
Извлекает вопросы, варианты ответов и правильные варианты по разделам 1-4.
Сохраняет результат в JSON: scripts/video_qa.json
"""
import json
import re
import sys
from pathlib import Path

SRC = Path('/home/z/my-project/upload/chat-Анализ видео с вопросами и ответами.txt')
OUT = Path('/home/z/my-project/scripts/video_qa.json')


def normalize(s: str) -> str:
    """Нормализация для сравнения: lowercase, удалить пунктуацию и лишние пробелы."""
    s = s.lower()
    s = re.sub(r'[«»"\'()]', ' ', s)
    s = re.sub(r'[^\w\s-]', ' ', s, flags=re.UNICODE)
    s = re.sub(r'\s+', ' ', s).strip()
    return s


def strip_markdown_emphasis(s: str) -> str:
    """Удалить markdown-выделения (**bold**, *italic*) и маркер ✅."""
    s = s.replace('✅', '')
    # Удалить ** и *
    s = re.sub(r'\*+', '', s)
    s = s.strip()
    return s


def parse(text: str):
    """Возвращает list из {section, number, question, options, correct_option}."""
    results = []
    lines = text.split('\n')
    i = 0
    current_section = None
    n = len(lines)

    # Паттерны
    section_re = re.compile(r'^# Анализ видео.*?Раздел\s*["\u201c\u201d]([^"\u201c\u201d]+)["\u201c\u201d]', re.UNICODE)
    question_header_res = [
        re.compile(r'^##\s*Вопрос\s+(\d+)\s+из\s+\d+', re.UNICODE),
        re.compile(r'^###\s*\*\*Вопрос\s+(\d+)\s+из\s+\d+\*\*', re.UNICODE),
        re.compile(r'^\*\*Вопрос\s+(\d+)\s+из\s+\d+\*\*', re.UNICODE),
    ]
    bullet_re = re.compile(r'^[-\*]\s+', re.UNICODE)

    while i < n:
        line = lines[i]
        stripped = line.strip()

        # 1. Определяем раздел
        m = section_re.search(stripped)
        if m:
            section_title = m.group(1).strip()
            # Извлекаем номер раздела
            num_m = re.match(r'^(\d+)', section_title)
            if num_m:
                current_section = int(num_m.group(1))
            elif 'Интерфейс' in section_title:
                current_section = 1
            else:
                # Не удалось определить — пропускаем
                current_section = None
            i += 1
            continue

        # 2. Ищем заголовок вопроса
        qnum = None
        for pat in question_header_res:
            mq = pat.match(stripped)
            if mq:
                qnum = int(mq.group(1))
                break

        if qnum is not None and current_section is not None and current_section in (1, 2, 3, 4):
            # Если строка имеет вид "## Вопрос N из M" — вопрос на следующей строке
            # Если строка имеет вид "**Вопрос N из M**" — вопрос может быть на этой же строке или следующей
            # Читаем вопрос
            question_text = ''
            opts = []
            correct_opt = None
            # Случай А: формат "*   **Текст вопроса:** ..." (video 7+)
            # Проверим следующие строки
            j = i + 1
            # Пропускаем пустые
            while j < n and not lines[j].strip():
                j += 1
            if j < n:
                nxt = lines[j].strip()
                # Случай "*   **Текст вопроса:** ..." — парсим по-особому
                tq_m = re.match(r'^[-\*]\s+\*\*Текст вопроса:\*\*\s*(.+)$', nxt, re.UNICODE)
                if tq_m:
                    question_text = strip_markdown_emphasis(tq_m.group(1))
                    j += 1
                    # Ищем "Правильный ответ"
                    while j < n:
                        ln = lines[j].strip()
                        if not ln:
                            j += 1
                            continue
                        if ln.startswith('---') or any(p.match(ln) for p in question_header_res):
                            break
                        ans_m = re.match(r'^[-\*]\s+\*\*Правильный ответ:\*\*\s*(.+)$', ln, re.UNICODE)
                        if ans_m:
                            correct_opt = strip_markdown_emphasis(ans_m.group(1))
                            opts.append(correct_opt)
                            j += 1
                            continue
                        # Любая другая строка-маркер — игнорируем (или это вариант без пометки)
                        if bullet_re.match(ln):
                            txt = strip_markdown_emphasis(bullet_re.sub('', ln))
                            if txt:
                                opts.append(txt)
                        j += 1
                else:
                    # Обычный формат: вопрос сразу после заголовка, потом варианты
                    # Вопрос — это строка вида **...** (bold)
                    qtext_m = re.match(r'^\*\*(.+?)\*{0,2}\s*$', nxt, re.UNICODE)
                    if qtext_m:
                        question_text = strip_markdown_emphasis(nxt)
                        j += 1
                    else:
                        # Возможно, вопрос без markdown — просто текст
                        question_text = strip_markdown_emphasis(nxt)
                        j += 1
                    # Читаем варианты
                    while j < n:
                        ln = lines[j].strip()
                        if not ln:
                            j += 1
                            continue
                        if ln.startswith('---'):
                            break
                        if any(p.match(ln) for p in question_header_res):
                            break
                        if section_re.search(ln):
                            break
                        if bullet_re.match(ln):
                            raw = bullet_re.sub('', ln)
                            # Проверяем, есть ли ✅
                            is_correct = '✅' in raw
                            txt = strip_markdown_emphasis(raw)
                            if txt:
                                opts.append(txt)
                                if is_correct and correct_opt is None:
                                    correct_opt = txt
                        j += 1

            if question_text and opts:
                # Дедупликация вариантов с сохранением порядка
                seen = set()
                uniq_opts = []
                for o in opts:
                    key = normalize(o)
                    if key not in seen:
                        seen.add(key)
                        uniq_opts.append(o)
                # Если correct_opt не найден явно, но есть совпадение по normalize с одним из opts — берём его
                if correct_opt is None:
                    # возможно в формате без ✅, но совпадает с текстом после "Правильный ответ"
                    pass
                # Ещё раз проверим, что correct_opt в opts
                if correct_opt and correct_opt not in uniq_opts:
                    # Попробуем найти по normalize
                    cn = normalize(correct_opt)
                    for o in uniq_opts:
                        if normalize(o) == cn:
                            correct_opt = o
                            break
                results.append({
                    'section': current_section,
                    'number': qnum,
                    'question': question_text,
                    'options': uniq_opts,
                    'correct_option': correct_opt,
                })
            i = j
            continue

        i += 1

    return results


def dedupe_by_question(items):
    """Дедупликация по (section, number). Если есть несколько записей для одного
    (section, number) — оставляем лучшую: с correct_option и наибольшим числом вариантов.
    Если обе с correct_option — берём ту, где больше вариантов."""
    by_key = {}
    for it in items:
        key = (it['section'], it['number'])
        prev = by_key.get(key)
        if prev is None:
            by_key[key] = it
            continue
        # Сравниваем качество
        def score(x):
            return (1 if x['correct_option'] else 0, len(x['options']))
        if score(it) > score(prev):
            by_key[key] = it
    return list(by_key.values())


def main():
    text = SRC.read_text(encoding='utf-8')
    items = parse(text)
    items = dedupe_by_question(items)

    # Разделяем по разделам
    by_section = {1: [], 2: [], 3: [], 4: []}
    for it in items:
        s = it['section']
        if s in by_section:
            by_section[s].append(it)

    # Сортируем внутри раздела по number
    for s in by_section:
        by_section[s].sort(key=lambda x: x['number'])

    # Статистика
    print('=== Статистика ===', file=sys.stderr)
    for s in sorted(by_section):
        lst = by_section[s]
        with_correct = sum(1 for it in lst if it['correct_option'])
        with_options = sum(1 for it in lst if len(it['options']) >= 2)
        print(f'Раздел {s}: {len(lst)} вопросов, с correct_option: {with_correct}, с ≥2 вариантами: {with_options}', file=sys.stderr)

    OUT.write_text(json.dumps(by_section, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'Сохранено в {OUT}', file=sys.stderr)


if __name__ == '__main__':
    main()
