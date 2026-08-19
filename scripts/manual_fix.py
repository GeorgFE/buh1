#!/usr/bin/env python3
"""
Manual fix for remaining 8 tickets that couldn't be auto-matched.
Uses explicit ticket_id -> user_question_number mapping.
"""

import json
import re
import sys
from pathlib import Path

BASE = Path("/home/z/my-project")
TICKETS_FILE = BASE / "src/lib/tickets-data.ts"
NEW_ANSWERS_PATH = BASE / "scripts/new_answers_v2.json"
LOG_PATH = BASE / "scripts/manual_fix.log"

# Explicit mapping: ticket_id -> user_question_number
MANUAL_MAP = {
    '1-16': 16,
    '4-80': 80,
    '4-83': 83,
    '4-84': 84,
    '4-89': 89,
    '4-90': 90,
    '4-105': 105,
    '4-114': 114,
}


def escape_js_string(s: str) -> str:
    return s.replace('\\', '\\\\').replace("'", "\\'")


def make_options_array(options: list) -> str:
    items = ', '.join("'" + escape_js_string(o) + "'" for o in options)
    return '[' + items + ']'


def find_ticket_block(content: str, ticket_id: str) -> tuple:
    pattern = re.compile(r"id:\s*['\"]" + re.escape(ticket_id) + r"['\"]")
    m = pattern.search(content)
    if not m:
        return None
    open_idx = content.rfind('{', 0, m.start())
    if open_idx == -1:
        return None
    depth = 0
    i = open_idx
    in_string = False
    string_char = None
    while i < len(content):
        c = content[i]
        if in_string:
            if c == '\\':
                i += 2
                continue
            if c == string_char:
                in_string = False
        else:
            if c == '"' or c == "'":
                in_string = True
                string_char = c
            elif c == '{':
                depth += 1
            elif c == '}':
                depth -= 1
                if depth == 0:
                    return (open_idx, i + 1, content[open_idx:i + 1])
        i += 1
    return None


def strip_options_fields(block: str) -> str:
    options_re = re.compile(r'\n\s*options:\s*\[(?:[^\]]*)\],?', re.DOTALL)
    block = options_re.sub('', block)
    correct_re = re.compile(r'\n\s*correctOption:\s*([^,}\n]+?),?(?=\n)', re.DOTALL)
    block = correct_re.sub('', block)
    return block


def inject_into_block(block: str, options: list, correct: str) -> str:
    block = strip_options_fields(block)
    options_str = make_options_array(options)
    correct_str = escape_js_string(correct)
    close_idx = block.rfind('}')
    if close_idx == -1:
        return block
    new_block = block[:close_idx].rstrip()
    if not new_block.endswith(','):
        new_block += ','
    indent_match = re.search(r'\n(\s+)\Z', block[:close_idx])
    if not indent_match:
        indent = '    '
    else:
        indent = indent_match.group(1)
    new_block += f"\n{indent}options: {options_str},"
    new_block += f"\n{indent}correctOption: '{correct_str}',"
    new_block += '\n' + block[close_idx:]
    return new_block


def main():
    log_lines = ["Manual fix for 8 remaining tickets", "=" * 60]

    new_answers = json.loads(NEW_ANSWERS_PATH.read_text(encoding='utf-8'))
    # Index by (section, number)
    by_key = {}
    for a in new_answers:
        by_key[(a['section'], a['number'])] = a

    content = TICKETS_FILE.read_text(encoding='utf-8')

    fixed = 0
    for ticket_id, user_q_num in MANUAL_MAP.items():
        section = int(ticket_id.split('-')[0])
        key = (section, user_q_num)
        if key not in by_key:
            log_lines.append(f"  [{ticket_id}] ERROR: user Q{user_q_num} not found in parsed data")
            continue

        u = by_key[key]
        result = find_ticket_block(content, ticket_id)
        if result is None:
            log_lines.append(f"  [{ticket_id}] ERROR: ticket block not found")
            continue

        s, e, b = result
        new_b = inject_into_block(b, u['options'], u['correct'])
        content = content[:s] + new_b + content[e:]
        fixed += 1
        log_lines.append(f"  [{ticket_id}] FIXED with user Q{user_q_num}")
        log_lines.append(f"    Options: {len(u['options'])} items")
        log_lines.append(f"    Correct: {u['correct'][:100]}")

    TICKETS_FILE.write_text(content, encoding='utf-8')

    log_lines.append(f"\nFixed: {fixed}")
    LOG_PATH.write_text("\n".join(log_lines) + "\n", encoding='utf-8')
    print("\n".join(log_lines))


if __name__ == "__main__":
    main()
