#!/usr/bin/env python3
"""
Verify and fix incorrect matches from inject_new_answers_v2.py.
For each DB ticket in sections 1-4, find the best matching user question
and verify the correctOption. Report mismatches and propose fixes.

This time use a stricter matching: 
- For each DB ticket, find best user question (not the other way around)
- This avoids the cascade issue where one mismatch pushes others off
"""

import json
import re
import sys
from pathlib import Path
from difflib import SequenceMatcher

BASE = Path("/home/z/my-project")
TICKETS_FILE = BASE / "src/lib/tickets-data.ts"
NEW_ANSWERS_PATH = BASE / "scripts/new_answers_v2.json"
LOG_PATH = BASE / "scripts/verify_v2.log"


def normalize(s: str) -> str:
    if not s:
        return ""
    s = s.lower()
    s = re.sub(r'[«»“”\"\']', '', s)
    s = re.sub(r'[.,;:!?()\[\]–—-]', ' ', s)
    s = re.sub(r'\s+', ' ', s)
    return s.strip()


def similar(a: str, b: str) -> float:
    return SequenceMatcher(None, normalize(a), normalize(b)).ratio()


def find_all_ticket_blocks(content: str, section: int) -> list:
    blocks = []
    pattern = re.compile(r"id:\s*['\"]" + str(section) + r"-(\w+)['\"]")
    for m in pattern.finditer(content):
        ticket_id = f"{section}-{m.group(1)}"
        open_idx = content.rfind('{', 0, m.start())
        if open_idx == -1:
            continue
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
                        blocks.append((ticket_id, open_idx, i + 1, content[open_idx:i + 1]))
                        break
            i += 1
    return blocks


def extract_field(block: str, field: str) -> str:
    m = re.search(field + r":\s*'((?:[^'\\]|\\.)*)'", block, re.DOTALL)
    if m:
        return m.group(1).replace("\\'", "'").replace("\\\\", "\\")
    m = re.search(field + r':\s*"((?:[^"\\]|\\.)*)"', block, re.DOTALL)
    if m:
        return m.group(1).replace('\\"', '"').replace("\\\\", "\\")
    return ""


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


def escape_js_string(s: str) -> str:
    return s.replace('\\', '\\\\').replace("'", "\\'")


def make_options_array(options: list) -> str:
    items = ', '.join("'" + escape_js_string(o) + "'" for o in options)
    return '[' + items + ']'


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
    log_lines = ["Verify log v2 — sections 1-4", "=" * 60]

    new_answers = json.loads(NEW_ANSWERS_PATH.read_text(encoding='utf-8'))
    by_section = {}
    for a in new_answers:
        by_section.setdefault(a['section'], []).append(a)

    content = TICKETS_FILE.read_text(encoding='utf-8')

    stats = {'verified_ok': 0, 'mismatch_fixed': 0, 'no_match': 0}
    fixes = []

    for section in sorted(by_section.keys()):
        log_lines.append(f"\n--- Section {section} ---")
        db_blocks = find_all_ticket_blocks(content, section)

        # For each DB ticket, find the best matching user question
        for ticket_id, start, end, block in db_blocks:
            db_q = extract_field(block, 'question')
            db_correct = extract_field(block, 'correctOption')

            best_score = 0
            best_parsed = None
            for parsed in by_section[section]:
                q_sim = similar(db_q, parsed['question'])
                if q_sim > best_score:
                    best_score = q_sim
                    best_parsed = parsed

            if best_parsed is None or best_score < 0.3:
                log_lines.append(f"  [{ticket_id}] NO MATCH (best_score={best_score:.2f})")
                log_lines.append(f"    DB Q: {db_q[:100]}")
                stats['no_match'] += 1
                continue

            # Check if correctOption matches
            db_correct_norm = normalize(db_correct)
            user_correct_norm = normalize(best_parsed['correct'])
            correct_sim = similar(db_correct, best_parsed['correct'])

            if correct_sim >= 0.85:
                stats['verified_ok'] += 1
            else:
                # Mismatch! Fix it
                log_lines.append(f"  [{ticket_id}] MISMATCH (q_sim={best_score:.2f}, correct_sim={correct_sim:.2f})")
                log_lines.append(f"    DB Q:          {db_q[:100]}")
                log_lines.append(f"    User Q:        {best_parsed['question'][:100]}")
                log_lines.append(f"    DB correct:    {db_correct[:100]}")
                log_lines.append(f"    User correct:  {best_parsed['correct'][:100]}")

                # If question match is strong (>=0.55), trust the user's data and re-inject
                if best_score >= 0.55:
                    log_lines.append(f"    -> FIXING (re-injecting user's options/correct)")
                    result = find_ticket_block(content, ticket_id)
                    if result:
                        s, e, b = result
                        new_b = inject_into_block(b, best_parsed['options'], best_parsed['correct'])
                        content = content[:s] + new_b + content[e:]
                        fixes.append((ticket_id, db_correct, best_parsed['correct']))
                        stats['mismatch_fixed'] += 1
                else:
                    log_lines.append(f"    -> SKIP (weak match, manual review needed)")

    # Save
    TICKETS_FILE.write_text(content, encoding='utf-8')

    log_lines.append(f"\n--- Stats ---")
    for k, v in stats.items():
        log_lines.append(f"  {k}: {v}")

    log_lines.append(f"\n--- Fixes applied ({len(fixes)}) ---")
    for ticket_id, old, new in fixes:
        log_lines.append(f"  {ticket_id}: '{old[:60]}' -> '{new[:60]}'")

    LOG_PATH.write_text("\n".join(log_lines) + "\n", encoding='utf-8')
    print("\n".join(log_lines[-30:]))
    print(f"\nFull log: {LOG_PATH}")


if __name__ == "__main__":
    main()
