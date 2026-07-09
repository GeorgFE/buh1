#!/usr/bin/env python3
"""
Smart one-to-one matching injector for sections 1-4.
Uses greedy bipartite matching: builds all (DB_ticket, user_question) pairs,
sorts by similarity, assigns best matches first.

Reads:
  - scripts/new_answers_v2.json
  - src/lib/tickets-data.ts

Outputs:
  - Modified tickets-data.ts
  - scripts/inject_v2_one_to_one.log
"""

import json
import re
import sys
from pathlib import Path
from difflib import SequenceMatcher

BASE = Path("/home/z/my-project")
TICKETS_FILE = BASE / "src/lib/tickets-data.ts"
NEW_ANSWERS_PATH = BASE / "scripts/new_answers_v2.json"
LOG_PATH = BASE / "scripts/inject_v2_one_to_one.log"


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


def inject_into_block(block: str, options: list, correct: str, update_answer: bool = True) -> str:
    block = strip_options_fields(block)

    if update_answer:
        answer_re = re.compile(r"(\n\s*answer:\s*)'((?:[^'\\]|\\.)*)'(\s*,?\s*\n)")
        m = answer_re.search(block)
        if m:
            existing_answer = m.group(2).replace("\\'", "'")
            sim = similar(existing_answer, correct)
            if sim < 0.7:
                new_answer = escape_js_string(correct)
                block = block[:m.start()] + m.group(1) + "'" + new_answer + "'" + m.group(3) + block[m.end():]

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
    log_lines = ["One-to-one matching inject — sections 1-4", "=" * 60]

    new_answers = json.loads(NEW_ANSWERS_PATH.read_text(encoding='utf-8'))
    by_section = {}
    for a in new_answers:
        by_section.setdefault(a['section'], []).append(a)

    content = TICKETS_FILE.read_text(encoding='utf-8')

    stats = {'matched': 0, 'weak_skipped': 0, 'unmatched_db': 0, 'unmatched_user': 0}

    for section in sorted(by_section.keys()):
        log_lines.append(f"\n--- Section {section} ---")
        db_blocks = find_all_ticket_blocks(content, section)
        user_tickets = by_section[section]

        log_lines.append(f"  DB tickets: {len(db_blocks)}, User tickets: {len(user_tickets)}")

        # Build all pairs (db_ticket, user_question) with similarity scores
        # Use both question similarity and answer similarity for combined score
        pairs = []
        for db_idx, (ticket_id, start, end, block) in enumerate(db_blocks):
            db_q = extract_field(block, 'question')
            db_a = extract_field(block, 'answer')
            for user_idx, parsed in enumerate(user_tickets):
                q_sim = similar(db_q, parsed['question'])
                a_sim = similar(db_a, parsed['correct'])
                # Combined score with weights
                combined = 0.75 * q_sim + 0.25 * a_sim
                pairs.append((combined, q_sim, a_sim, db_idx, user_idx, ticket_id))

        # Sort by combined score descending
        pairs.sort(key=lambda x: -x[0])

        # Greedy one-to-one matching
        matched_db = set()
        matched_user = set()
        matches = []  # (db_idx, user_idx, score, q_sim, a_sim)

        for combined, q_sim, a_sim, db_idx, user_idx, ticket_id in pairs:
            if db_idx in matched_db or user_idx in matched_user:
                continue
            # Only accept strong matches
            if q_sim < 0.5:
                continue
            matched_db.add(db_idx)
            matched_user.add(user_idx)
            matches.append((db_idx, user_idx, combined, q_sim, a_sim))

        log_lines.append(f"  Matched pairs: {len(matches)}")

        # Apply matches
        for db_idx, user_idx, combined, q_sim, a_sim in matches:
            ticket_id, start, end, block = db_blocks[db_idx]
            parsed = user_tickets[user_idx]
            result = find_ticket_block(content, ticket_id)
            if result is None:
                continue
            s, e, b = result
            new_b = inject_into_block(b, parsed['options'], parsed['correct'])
            content = content[:s] + new_b + content[e:]
            stats['matched'] += 1

            if q_sim < 0.7 or combined < 0.7:
                log_lines.append(f"  [{ticket_id}] matched user Q{parsed['number']} (q_sim={q_sim:.2f}, combined={combined:.2f})")
                log_lines.append(f"    DB Q:     {extract_field(b, 'question')[:100]}")
                log_lines.append(f"    User Q:   {parsed['question'][:100]}")
                log_lines.append(f"    User Ans: {parsed['correct'][:100]}")

        # Report unmatched
        for db_idx, (ticket_id, _, _, block) in enumerate(db_blocks):
            if db_idx not in matched_db:
                log_lines.append(f"  UNMATCHED DB: {ticket_id} - {extract_field(block, 'question')[:80]}")
                stats['unmatched_db'] += 1
        for user_idx, parsed in enumerate(user_tickets):
            if user_idx not in matched_user:
                log_lines.append(f"  UNMATCHED USER: Q{parsed['number']} - {parsed['question'][:80]}")
                stats['unmatched_user'] += 1

    # Save
    TICKETS_FILE.write_text(content, encoding='utf-8')

    log_lines.append(f"\n--- Stats ---")
    for k, v in stats.items():
        log_lines.append(f"  {k}: {v}")

    LOG_PATH.write_text("\n".join(log_lines) + "\n", encoding='utf-8')
    print("\n".join(log_lines[-30:]))
    print(f"\nFull log: {LOG_PATH}")


if __name__ == "__main__":
    main()
