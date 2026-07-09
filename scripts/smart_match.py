#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Умный матчер: для каждого существующего билета в sections 1-4 находит ЛУЧШЕЕ
совпадение во видео-файле по ТЕКСТУ ВОПРОСА (а не по номеру).

Алгоритм:
1. Парсит upload/...txt -> list of {section, number, question, options, correct_option}
2. Парсит tickets-data.ts -> list of existing tickets (id, section, number, question, answer)
3. Для каждого билета (section 1-4) ищет лучший вопрос из файла по нормализованному
   сравнению текста (sequence ratio).
4. Выводит отчёт о совпадениях и качестве.

Формат вывода:
  tid -> file_qnum (score) [OK|MISMATCH|LOW]
"""
import json
import re
import sys
from difflib import SequenceMatcher
from pathlib import Path

# Импортируем функции из парсера
sys.path.insert(0, '/home/z/my-project/scripts')
from parse_video_qa import parse, dedupe_by_question, normalize, SRC, OUT


def parse_existing_tickets():
    """Парсит tickets-data.ts, возвращает list of dicts."""
    src = Path('/home/z/my-project/src/lib/tickets-data.ts').read_text(encoding='utf-8')
    tickets = []
    # Паттерн билета
    ticket_re = re.compile(
        r"\{\s*\n\s*id:\s*'([^']+)',\s*\n\s*section:\s*(\d+),\s*\n\s*number:\s*(\d+),\s*\n\s*question:\s*'((?:[^'\\]|\\.)*)',\s*\n\s*answer:\s*'((?:[^'\\]|\\.)*)',",
        re.MULTILINE,
    )
    for m in ticket_re.finditer(src):
        tid = m.group(1)
        section = int(m.group(2))
        number = int(m.group(3))
        # Не применяем unicode_escape — он ломает UTF-8. Только разэкранируем \' и \\
        question = m.group(4).replace("\\'", "'").replace('\\"', '"').replace('\\\\', '\\')
        answer = m.group(5).replace("\\'", "'").replace('\\"', '"').replace('\\\\', '\\')
        tickets.append({
            'id': tid,
            'section': section,
            'number': number,
            'question': question,
            'answer': answer,
        })
    return tickets


def similarity(a: str, b: str) -> float:
    """Сравнение нормализованных строк через SequenceMatcher."""
    na = normalize(a)
    nb = normalize(b)
    if not na or not nb:
        return 0.0
    # Используем самый длинный общий фрагмент
    return SequenceMatcher(None, na, nb).ratio()


def main():
    # 1. Парсим файл
    text = SRC.read_text(encoding='utf-8')
    file_items = dedupe_by_question(parse(text))

    # Группируем по разделам
    by_section = {1: [], 2: [], 3: [], 4: []}
    for it in file_items:
        s = it['section']
        if s in by_section:
            by_section[s].append(it)

    # 2. Парсим существующие билеты
    existing = parse_existing_tickets()
    print(f'Существующих билетов: {len(existing)}', file=sys.stderr)
    print(f'Вопросов из файла: {len(file_items)}', file=sys.stderr)

    # 3. Для каждого билета section 1-4 находим лучший матч
    # Стратегия:
    # - Если несколько вопросов файла имеют q_sim >= 0.7 (одинаковый текст вопроса) —
    #   выбираем тот, чей номер совпадает с существующим билетом (ambiguity by number).
    # - Иначе — лучший по комбинированной оценке question_sim + 0.5 * answer_sim.
    matches = []
    for t in existing:
        if t['section'] not in (1, 2, 3, 4):
            continue
        pool = by_section.get(t['section'], [])
        if not pool:
            continue
        # Вычисляем оценки для всех кандидатов
        scored = []
        for it in pool:
            q_sim = similarity(t['question'], it['question'])
            a_sim = similarity(t['answer'], it.get('correct_option') or '') if it.get('correct_option') else 0.0
            combined = q_sim + 0.5 * a_sim
            scored.append((it, q_sim, a_sim, combined))
        # Шаг 1: ищем кандидатов с q_sim >= 0.7 (одинаковый текст вопроса)
        high_q = [s for s in scored if s[1] >= 0.7]
        if len(high_q) == 1:
            best, best_q_sim, best_a_sim, _ = high_q[0]
        elif len(high_q) > 1:
            # Ambiguity: several questions with same text. Prefer the one with matching number.
            num_match = [s for s in high_q if s[0]['number'] == t['number']]
            if num_match:
                best, best_q_sim, best_a_sim, _ = num_match[0]
            else:
                # No number match — pick the one with highest a_sim
                best, best_q_sim, best_a_sim, _ = max(high_q, key=lambda s: s[2])
        else:
            # No high-q candidate — pick by combined score
            best, best_q_sim, best_a_sim, _ = max(scored, key=lambda s: s[3])
        if best is None:
            continue
        # Статус: доверяем, если:
        # - q_sim >= 0.5 (хорошее совпадение вопроса), ИЛИ
        # - q_sim >= 0.3 И a_sim >= 0.5 (умеренное совпадение вопроса + хорошее ответа), ИЛИ
        # - a_sim >= 0.85 (очень хорошее совпадение ответа — сильный сигнал)
        trust = best_q_sim >= 0.5 or (best_q_sim >= 0.3 and best_a_sim >= 0.5) or best_a_sim >= 0.85
        status = 'OK' if trust else 'LOW'
        if trust and best['number'] != t['number']:
            status = 'NUMBER-MISMATCH'
        if trust and best.get('correct_option') and normalize(best['correct_option']) != normalize(t['answer']):
            status = 'ANSWER-MISMATCH'
        matches.append({
            'tid': t['id'],
            'ticket_question': t['question'][:100],
            'ticket_answer': t['answer'][:100],
            'file_qnum': best['number'],
            'file_question': best['question'][:100],
            'file_correct': (best.get('correct_option') or '')[:100],
            'q_sim': best_q_sim,
            'a_sim': best_a_sim,
            'score': best_q_sim + 0.5 * best_a_sim,
            'status': status,
            'trust': trust,
            'options': best.get('options', []),
            'correct_option': best.get('correct_option'),
        })

    # 4. Отчёт
    by_status = {}
    for m in matches:
        by_status.setdefault(m['status'], []).append(m)

    print(f'\n=== Статистика по статусам ===', file=sys.stderr)
    for st in sorted(by_status):
        print(f'  {st}: {len(by_status[st])}', file=sys.stderr)

    # 5. Показать проблемные
    print(f'\n=== NUMBER-MISMATCH (билет -> файл) ===', file=sys.stderr)
    for m in by_status.get('NUMBER-MISMATCH', []):
        print(f"  [{m['tid']}] (Q{m['file_qnum']}, q_sim={m['q_sim']:.2f}, a_sim={m['a_sim']:.2f})", file=sys.stderr)
        print(f"    T: {m['ticket_question']}", file=sys.stderr)
        print(f"    F: {m['file_question']}", file=sys.stderr)

    print(f'\n=== LOW (не удалось доверительно сопоставить) ===', file=sys.stderr)
    for m in by_status.get('LOW', []):
        print(f"  [{m['tid']}] (Q{m['file_qnum']}, q_sim={m['q_sim']:.2f}, a_sim={m['a_sim']:.2f})", file=sys.stderr)
        print(f"    T: {m['ticket_question']}", file=sys.stderr)
        print(f"    F: {m['file_question']}", file=sys.stderr)

    print(f'\n=== ANSWER-MISMATCH (баг в существующем ответе?) ===', file=sys.stderr)
    for m in by_status.get('ANSWER-MISMATCH', []):
        print(f"  [{m['tid']}] (Q{m['file_qnum']}, q_sim={m['q_sim']:.2f}, a_sim={m['a_sim']:.2f})", file=sys.stderr)
        print(f"    T-answer: {m['ticket_answer']}", file=sys.stderr)
        print(f"    F-correct: {m['file_correct']}", file=sys.stderr)

    # 6. Сохранить маппинг для использования в инъекторе
    # ВАЖНО: используем ВСЕ доверенные матчи (status != LOW)
    mapping = {}
    for m in matches:
        if not m['trust']:
            continue
        entry = {}
        if m['options'] and len(m['options']) >= 2:
            entry['options'] = m['options']
        if m['correct_option']:
            entry['correctOption'] = m['correct_option']
        if entry:
            mapping[m['tid']] = entry

    out = Path('/home/z/my-project/scripts/smart_mapping.json')
    out.write_text(json.dumps(mapping, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'\nСохранён маппинг в {out} ({len(mapping)} записей)', file=sys.stderr)


if __name__ == '__main__':
    main()
