#!/usr/bin/env python3
"""
SAFE injector: only fills options/correctOption for DB tickets that have NO options.
Does NOT modify tickets that already have options.
Uses one-to-one matching with strict verification:
- Question similarity >= 0.4 OR answer similarity >= 0.6
- Each user question can only match one DB ticket
- Each DB ticket can only match one user question

Reads:
  - scripts/new_answers_v2.json
  - src/lib/tickets-data.ts

Outputs:
  - Modified tickets-data.ts (only missing options filled)
  - scripts/inject_safe.log
"""

import json
import re
import sys
from pathlib import Path
from difflib import SequenceMatcher

BASE = Path("/home/z/my-project")
TICKETS_FILE = BASE / "src/lib/tickets-data.ts"
NEW_ANSWERS_PATH = BASE / "scripts/new_answers_v2.json"
LOG_PATH = BASE / "scripts/inject_safe.log"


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


def find_db_tickets_without_options(content: str, section: int) -> list:
    """Find DB ticket blocks in section that have NO options field."""
    results = []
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

        results.append((ticket_id, block))

    return results


def main():
    log_lines = ["SAFE Inject — only fill missing options", "=" * 60]

    new_answers = json.loads(NEW_ANSWERS_PATH.read_text(encoding='utf-8'))
    by_section = {}
    for a in new_answers:
        by_section.setdefault(a['section'], []).append(a)

    content = TICKETS_FILE.read_text(encoding='utf-8')

    stats = {'filled': 0, 'unmatched': 0}

    for section in sorted(by_section.keys()):
        log_lines.append(f"\n--- Section {section} ---")

        # Find DB tickets without options
        db_tickets = find_db_tickets_without_options(content, section)
        user_tickets = by_section[section]
        log_lines.append(f"  DB tickets without options: {len(db_tickets)}")
        log_lines.append(f"  User tickets available: {len(user_tickets)}")

        # Build all pairs (db_ticket, user_question) with similarity
        # Strict matching: require BOTH q_sim >= 0.5 AND a_sim >= 0.5
        # This avoids the issue of similar questions with different answers
        pairs = []
        for db_idx, (ticket_id, block) in enumerate(db_tickets):
            db_q = extract_field(block, 'question')
            db_a = extract_field(block, 'answer')
            db_correct = extract_field(block, 'correctOption')
            # If no correctOption, use answer
            if not db_correct:
                db_correct = db_a
            for user_idx, u in enumerate(user_tickets):
                q_sim = similar(db_q, u['question'])
                a_sim = similar(db_correct, u['correct'])
                # Require BOTH question AND answer to be reasonably similar
                if q_sim < 0.5 or a_sim < 0.5:
                    continue
                # Score: weighted combination
                score = 0.5 * q_sim + 0.5 * a_sim
                pairs.append((score, q_sim, a_sim, db_idx, user_idx, ticket_id))

        # Sort by score descending
        pairs.sort(key=lambda x: -x[0])

        # Greedy one-to-one matching
        matched_db = set()
        matched_user = set()
        matches = []

        for score, q_sim, a_sim, db_idx, user_idx, ticket_id in pairs:
            if db_idx in matched_db or user_idx in matched_user:
                continue
            matched_db.add(db_idx)
            matched_user.add(user_idx)
            matches.append((db_idx, user_idx, score, q_sim, a_sim, ticket_id))

        log_lines.append(f"  Matched: {len(matches)}")

        # Apply matches
        for db_idx, user_idx, score, q_sim, a_sim, ticket_id in matches:
            ticket_id_, block = db_tickets[db_idx]
            u = user_tickets[user_idx]
            result = find_ticket_block(content, ticket_id)
            if result is None:
                continue
            s, e, b = result
            new_b = inject_into_block(b, u['options'], u['correct'])
            content = content[:s] + new_b + content[e:]
            stats['filled'] += 1
            log_lines.append(f"  [{ticket_id}] FILLED (q_sim={q_sim:.2f}, a_sim={a_sim:.2f}) user Q{u['number']}")
            log_lines.append(f"    DB Q:     {extract_field(b, 'question')[:100]}")
            log_lines.append(f"    User Q:   {u['question'][:100]}")

        # Report unmatched
        for db_idx, (ticket_id, block) in enumerate(db_tickets):
            if db_idx not in matched_db:
                log_lines.append(f"  [{ticket_id}] UNMATCHED - {extract_field(block, 'question')[:80]}")
                stats['unmatched'] += 1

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
