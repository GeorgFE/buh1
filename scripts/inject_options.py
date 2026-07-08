#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Инъектор полей `options` и `correctOption` в tickets-data.ts.

Для каждого билета с id вида 'X-Y' (где X — раздел 1..4, Y — номер) находит
соответствующую запись в scripts/video_qa.json и добавляет поля:
  options: string[]      — исходные варианты (в оригинальном порядке)
  correctOption: string  — точный текст правильного варианта из оригинала

Если у записи только correctOption (без options) — добавляем только correctOption.
Если нет ни того, ни другого — билет не трогаем.
"""
import json
import re
import sys
from pathlib import Path

DATA_FILE = Path('/home/z/my-project/scripts/video_qa.json')
TICKETS_FILE = Path('/home/z/my-project/src/lib/tickets-data.ts')


def ts_escape(s: str) -> str:
    """Экранирование строки для TypeScript single-quote."""
    s = s.replace('\\', '\\\\')
    s = s.replace("'", "\\'")
    # Удаляем нежелательные символы управления
    s = s.replace('\n', ' ').replace('\r', ' ').replace('\t', ' ')
    return s


def main():
    data = json.load(DATA_FILE.open(encoding='utf-8'))

    # Построим map: 'X-Y' -> {options, correctOption}
    mapping = {}
    for section_str, items in data.items():
        section = int(section_str)
        for it in items:
            key = f"{section}-{it['number']}"
            entry = {}
            if it.get('options') and len(it['options']) >= 2:
                entry['options'] = it['options']
            if it.get('correct_option'):
                entry['correctOption'] = it['correct_option']
            if entry:
                # Если уже есть запись для этого ключа — мержим, предпочитая более полную
                if key in mapping:
                    prev = mapping[key]
                    if 'options' not in prev and 'options' in entry:
                        prev['options'] = entry['options']
                    if 'correctOption' not in prev and 'correctOption' in entry:
                        prev['correctOption'] = entry['correctOption']
                else:
                    mapping[key] = entry

    print(f'Подготовлено {len(mapping)} записей для инъекции', file=sys.stderr)

    # Читаем tickets-data.ts
    src = TICKETS_FILE.read_text(encoding='utf-8')

    # Паттерн: находим блок объекта билета по `id: 'X-Y'` до закрывающей `},`
    # Поддерживаем как `id: '1-1',` так и `id: '4-71b',` (с буквенным суффиксом)
    # Делаем безопасно: ищем открывающую `{` перед id и закрывающую `},` после
    ticket_re = re.compile(
        r"(\{\s*\n\s*id:\s*'([0-9]+-[0-9]+[a-z]?)',\s*\n(?:.*?\n)*?\s*\})(\s*,\s*\n)",
        re.MULTILINE | re.DOTALL,
    )

    matched = 0
    injected = 0
    skipped_already = 0
    not_in_mapping = 0

    def replace_ticket(m):
        nonlocal matched, injected, skipped_already, not_in_mapping
        block = m.group(1)
        ticket_id = m.group(2)
        tail = m.group(3)
        matched += 1

        if ticket_id not in mapping:
            not_in_mapping += 1
            return m.group(0)

        entry = mapping[ticket_id]

        # Если блок уже содержит options: — не трогаем (идемпотентность)
        if 'options:' in block or 'correctOption:' in block:
            skipped_already += 1
            return m.group(0)

        # Строим строки для вставки перед закрывающей `}`
        lines_to_add = []
        if 'options' in entry:
            opts_lines = []
            for o in entry['options']:
                opts_lines.append(f"      '{ts_escape(o)}',")
            opts_block = "    options: [\n" + "\n".join(opts_lines) + "\n    ],"
            lines_to_add.append(opts_block)
        if 'correctOption' in entry:
            lines_to_add.append(f"    correctOption: '{ts_escape(entry['correctOption'])}',")

        if not lines_to_add:
            return m.group(0)

        # Найдём последнюю `}` в блоке и вставим перед ней
        # Блок заканчивается на `\n  }` — вставляем перед этим
        # Используем regex для замены последнего `\n  }` на `\n<lines>\n  }`
        insert_str = "\n".join(lines_to_add)
        # Заменяем последнее вхождение `\n  }` в блоке
        # Используем rfind
        idx = block.rfind('\n  }')
        if idx == -1:
            idx = block.rfind('\n    }')
        if idx == -1:
            # Пробуем найти `}` с любым отступом
            idx = block.rfind('}')
        if idx == -1:
            return m.group(0)
        # Найдём начало строки с `}`
        line_start = block.rfind('\n', 0, idx)
        if line_start == -1:
            line_start = 0
        # Отступ такой же, как у строки с `}`
        indent_match = re.match(r'(\s*)', block[line_start+1:idx])
        indent = indent_match.group(1) if indent_match else '  '
        # Пересобираем lines_to_add с правильным отступом
        indented_lines = []
        for line in lines_to_add:
            # Убираем текущий отступ (4 пробела) и добавляем indent
            stripped = line.lstrip()
            indented_lines.append(indent + stripped)
        insert_str = "\n".join(indented_lines)
        new_block = block[:line_start+1] + insert_str + "\n" + block[line_start+1:]
        injected += 1
        return new_block + tail

    new_src = ticket_re.sub(replace_ticket, src)

    print(f'Совпадений билета: {matched}', file=sys.stderr)
    print(f'Инъекций выполнено: {injected}', file=sys.stderr)
    print(f'Пропущено (уже есть): {skipped_already}', file=sys.stderr)
    print(f'Не в маппинге: {not_in_mapping}', file=sys.stderr)

    # Записываем обратно
    TICKETS_FILE.write_text(new_src, encoding='utf-8')
    print(f'Файл {TICKETS_FILE} обновлён', file=sys.stderr)


if __name__ == '__main__':
    main()
