#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Финальный инъектор: использует smart_mapping.json (результат умного матчера).

Действия:
1. Удаляет все ранее добавленные поля `options:` и `correctOption:` из tickets-data.ts.
2. Для каждого билета из smart_mapping.json добавляет `options` и `correctOption`
   перед закрывающей `}` блока билета.
3. Для билетов, где answer НЕ совпадает с correctOption (нормализованно) —
   заменяет answer на correctOption (исправляет реальные баги в данных).
"""
import json
import re
import sys
from pathlib import Path

TICKETS_FILE = Path('/home/z/my-project/src/lib/tickets-data.ts')
MAPPING_FILE = Path('/home/z/my-project/scripts/smart_mapping.json')


def ts_escape(s: str) -> str:
    """Экранирование строки для TypeScript single-quote."""
    s = s.replace('\\', '\\\\')
    s = s.replace("'", "\\'")
    s = s.replace('\n', ' ').replace('\r', ' ').replace('\t', ' ')
    return s


def normalize(s: str) -> str:
    """Нормализация для сравнения: lowercase, удалить пунктуацию и комментарии в скобках."""
    s = s.lower()
    # Удаляем комментарии в скобках
    s = re.sub(r'\s*\([^)]*\)', '', s)
    s = re.sub(r'[«»"\'()]', ' ', s)
    s = re.sub(r'[^\w\s-]', ' ', s, flags=re.UNICODE)
    s = re.sub(r'\s+', ' ', s).strip()
    return s


def remove_existing_fields(src: str) -> str:
    """Удаляет все блоки options: [...] и строки correctOption: '...' из исходника."""
    # Удаляем многострочные блоки options: [\n ...\n    ],
    # 
    #     options: [
    #       '...',
    #       '...',
    #     ],
    options_block_re = re.compile(
        r"\n\s*options:\s*\[\s*(?:\n\s*'[^']*'\s*,\s*)*\s*\],?",
        re.MULTILINE,
    )
    src = options_block_re.sub('', src)
    # Удаляем строки correctOption: '...',
    correct_option_re = re.compile(
        r"\n\s*correctOption:\s*'(?:[^'\\]|\\.)*',?",
        re.MULTILINE,
    )
    src = correct_option_re.sub('', src)
    return src


def inject_fields(src: str, mapping: dict):
    """Инъекция options и correctOption в каждый блок билета по id."""
    # Паттерн: находим блок билета по id
    ticket_re = re.compile(
        r"(\{\s*\n\s*id:\s*'([^']+)',\s*\n(?:.*?\n)*?\s*\})(\s*,\s*\n)",
        re.MULTILINE | re.DOTALL,
    )

    injected = 0
    answers_updated = 0

    def replace_ticket(m):
        nonlocal injected, answers_updated
        block = m.group(1)
        ticket_id = m.group(2)
        tail = m.group(3)

        if ticket_id not in mapping:
            return m.group(0)

        entry = mapping[ticket_id]
        lines_to_add = []

        if 'options' in entry and len(entry['options']) >= 2:
            opts_lines = []
            for o in entry['options']:
                opts_lines.append(f"      '{ts_escape(o)}',")
            opts_block = "    options: [\n" + "\n".join(opts_lines) + "\n    ],"
            lines_to_add.append(opts_block)

        if 'correctOption' in entry:
            lines_to_add.append(f"    correctOption: '{ts_escape(entry['correctOption'])}',")

        if not lines_to_add:
            return m.group(0)

        # Найдём последнее вхождение `\n  }` (или с другим отступом) — закрывающая скобка блока
        idx = block.rfind('\n  }')
        if idx == -1:
            idx = block.rfind('\n    }')
        if idx == -1:
            idx = block.rfind('}')
        if idx == -1:
            return m.group(0)
        # Найдём отступ закрывающей скобки
        line_start = block.rfind('\n', 0, idx)
        if line_start == -1:
            line_start = 0
        indent_match = re.match(r'(\s*)', block[line_start+1:idx])
        indent = indent_match.group(1) if indent_match else '  '
        # Пересобираем lines_to_add с правильным отступом
        indented_lines = []
        for line in lines_to_add:
            stripped = line.lstrip()
            indented_lines.append(indent + stripped)
        insert_str = "\n".join(indented_lines)
        new_block = block[:line_start+1] + insert_str + "\n" + block[line_start+1:]
        injected += 1

        # Дополнительно: если answer не совпадает с correctOption (нормализованно) —
        # заменяем answer на correctOption (исправляем реальные баги).
        if 'correctOption' in entry:
            # Извлечём текущий answer из new_block
            ans_m = re.search(r"answer:\s*'((?:[^'\\]|\\.)*)',", new_block)
            if ans_m:
                current_answer = ans_m.group(1).replace("\\'", "'").replace('\\"', '"').replace('\\\\', '\\')
                if normalize(current_answer) != normalize(entry['correctOption']):
                    # Заменяем answer на correctOption
                    new_answer_escaped = ts_escape(entry['correctOption'])
                    new_block = re.sub(
                        r"answer:\s*'(?:[^'\\]|\\.)*',",
                        f"answer: '{new_answer_escaped}',",
                        new_block,
                        count=1,
                    )
                    answers_updated += 1

        return new_block + tail

    new_src = ticket_re.sub(replace_ticket, src)
    print(f'Инъекций выполнено: {injected}', file=sys.stderr)
    print(f'Ответов обновлено (исправлено багов): {answers_updated}', file=sys.stderr)
    return new_src


def main():
    src = TICKETS_FILE.read_text(encoding='utf-8')
    print(f'Исходный размер: {len(src)} символов', file=sys.stderr)

    # 1. Удаляем ранее добавленные поля
    src = remove_existing_fields(src)
    print(f'После удаления старых полей: {len(src)} символов', file=sys.stderr)

    # 2. Загружаем маппинг
    mapping = json.load(MAPPING_FILE.open(encoding='utf-8'))
    print(f'Записей в маппинге: {len(mapping)}', file=sys.stderr)

    # 3. Инъекция
    new_src = inject_fields(src, mapping)

    # 4. Записываем
    TICKETS_FILE.write_text(new_src, encoding='utf-8')
    print(f'Файл {TICKETS_FILE} обновлён, финальный размер: {len(new_src)} символов', file=sys.stderr)


if __name__ == '__main__':
    main()
