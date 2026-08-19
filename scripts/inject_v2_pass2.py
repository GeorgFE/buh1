#!/usr/bin/env python3
"""
Second-pass fixer for remaining unmatched section 1-4 tickets.
Uses lower threshold but requires answer similarity verification.
"""

import json
import re
import sys
from pathlib import Path
from difflib import SequenceMatcher

BASE = Path("/home/z/my-project")
TICKETS_FILE = BASE / "src/lib/tickets-data.ts"
NEW_ANSWERS_PATH = BASE / "scripts/new_answers_v2.json"
LOG_PATH = BASE / "scripts/inject_v2_pass2.log"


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


def extract_field(block: str, field: str) -> str:
    m = re.search(field + r":\s*'((?:[^'\\]|\\.)*)'", block, re.DOTALL)
    if m:
        return m.group(1).replace("\\'", "'").replace("\\\\", "\\")
    m = re.search(field + r':\s*"((?:[^"\\]|\\.)*)"', block, re.DOTALL)
    if m:
        return m.group(1).replace('\\"', '"').replace("\\\\", "\\")
    return ""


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
    log_lines = ["Pass 2 — second-pass fixer for unmatched tickets", "=" * 60]

    new_answers = json.loads(NEW_ANSWERS_PATH.read_text(encoding='utf-8'))
    by_section = {}
    for a in new_answers:
        by_section.setdefault(a['section'], []).append(a)

    content = TICKETS_FILE.read_text(encoding='utf-8')

    # Find all DB ticket blocks
    sections_to_process = [1, 2, 3, 4]
    stats = {'fixed': 0, 'still_unmatched': 0}

    for section in sections_to_process:
        log_lines.append(f"\n--- Section {section} ---")
        user_tickets = by_section.get(section, [])

        # Find all DB tickets in this section that have NO options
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
            block_end = -1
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
                            block_end = i + 1
                            break
                i += 1
            if block_end == -1:
                continue

            block = content[open_idx:block_end]

            # Check if this block has options field
            if re.search(r'\noptions:\s*\[', block):
                continue  # Already has options, skip

            # No options, try to find a match
            db_q = extract_field(block, 'question')
            db_a = extract_field(block, 'answer')

            # Find best matching user question
            best_score = 0
            best_user = None
            best_q_sim = 0
            best_a_sim = 0
            for u in user_tickets:
                q_sim = similar(db_q, u['question'])
                a_sim = similar(db_a, u['correct'])
                # Combined: emphasize question but consider answer
                combined = 0.6 * q_sim + 0.4 * a_sim
                if combined > best_score:
                    best_score = combined
                    best_user = u
                    best_q_sim = q_sim
                    best_a_sim = a_sim

            if best_user is None or best_score < 0.3:
                log_lines.append(f"  [{ticket_id}] STILL UNMATCHED (best_score={best_score:.2f})")
                log_lines.append(f"    DB Q: {db_q[:100]}")
                stats['still_unmatched'] += 1
                continue

            # Verify: answer similarity must be reasonable
            if best_a_sim < 0.3:
                log_lines.append(f"  [{ticket_id}] SKIP (answer mismatch, a_sim={best_a_sim:.2f})")
                log_lines.append(f"    DB Q:     {db_q[:100]}")
                log_lines.append(f"    User Q:   {best_user['question'][:100]}")
                log_lines.append(f"    DB A:     {db_a[:100]}")
                log_lines.append(f"    User A:   {best_user['correct'][:100]}")
                stats['still_unmatched'] += 1
                continue

            log_lines.append(f"  [{ticket_id}] FIXING (q_sim={best_q_sim:.2f}, a_sim={best_a_sim:.2f})")
            log_lines.append(f"    DB Q:     {db_q[:100]}")
            log_lines.append(f"    User Q:   {best_user['question'][:100]}")

            result = find_ticket_block(content, ticket_id)
            if result is None:
                continue
            s, e, b = result
            new_b = inject_into_block(b, best_user['options'], best_user['correct'])
            content = content[:s] + new_b + content[e:]
            stats['fixed'] += 1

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
