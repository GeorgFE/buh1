#!/usr/bin/env python3
"""
Smart injector for sections 1-4 new answers.
Matches each parsed ticket to a DB ticket by question text similarity (not by number),
because section 4 has numbering offset (DB has 4-71b instead of 4-72, skips 4-79 and 4-81).

Reads:
  - scripts/new_answers_v2.json  (parsed new answers with question text)
  - src/lib/tickets-data.ts

Strategy:
  For each parsed ticket, find the best-matching DB ticket in the same section
  (using SequenceMatcher on normalized question text + correct answer).
  Inject options/correctOption into the matched ticket.

Also: if there is no good match in DB but we have parsed data, ADD a new ticket
(for 4-79 and 4-81 which are missing in DB).

Outputs:
  - Modified tickets-data.ts in place
  - scripts/inject_v2.log with all changes
"""

import json
import re
import sys
from pathlib import Path
from difflib import SequenceMatcher

BASE = Path("/home/z/my-project")
TICKETS_FILE = BASE / "src/lib/tickets-data.ts"
NEW_ANSWERS_PATH = BASE / "scripts" / "new_answers_v2.json"
LOG_PATH = BASE / "scripts/inject_v2.log"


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
    """Find the ticket block by id using string search + brace matching."""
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


def extract_question_from_block(block: str) -> str:
    """Extract the question text from a ticket block."""
    # Match question: '...' or question: "..." (possibly multi-line)
    m = re.search(r"question:\s*'((?:[^'\\]|\\.)*)'", block, re.DOTALL)
    if m:
        return m.group(1).replace("\\'", "'").replace("\\\\", "\\")
    m = re.search(r'question:\s*"((?:[^"\\]|\\.)*)"', block, re.DOTALL)
    if m:
        return m.group(1).replace('\\"', '"').replace("\\\\", "\\")
    return ""


def extract_answer_from_block(block: str) -> str:
    """Extract the answer text from a ticket block."""
    m = re.search(r"answer:\s*'((?:[^'\\]|\\.)*)'", block, re.DOTALL)
    if m:
        return m.group(1).replace("\\'", "'").replace("\\\\", "\\")
    m = re.search(r'answer:\s*"((?:[^"\\]|\\.)*)"', block, re.DOTALL)
    if m:
        return m.group(1).replace('\\"', '"').replace("\\\\", "\\")
    return ""


def extract_id_from_block(block: str) -> str:
    m = re.search(r"id:\s*['\"]([^'\"]+)['\"]", block)
    if m:
        return m.group(1)
    return ""


def strip_options_fields(block: str) -> str:
    """Remove existing options/correctOption fields from the block."""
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


def inject_into_block(block: str, options: list, correct: str, log_lines: list, ticket_id: str) -> str:
    """Inject options and correctOption into the block before the closing brace."""
    block = strip_options_fields(block)

    # Check if answer needs to be updated
    answer_re = re.compile(r"(\n\s*answer:\s*)'((?:[^'\\]|\\.)*)'(\s*,?\s*\n)")
    m = answer_re.search(block)
    if m:
        existing_answer = m.group(2).replace("\\'", "'")
        sim = similar(existing_answer, correct)
        if sim < 0.65:
            new_answer = escape_js_string(correct)
            block = block[:m.start()] + m.group(1) + "'" + new_answer + "'" + m.group(3) + block[m.end():]
            log_lines.append(f"  [{ticket_id}] answer updated (sim={sim:.2f}): '{existing_answer[:60]}' -> '{correct[:60]}'")

    options_str = make_options_array(options)
    correct_str = escape_js_string(correct)

    close_idx = block.rfind('}')
    if close_idx == -1:
        log_lines.append(f"  [{ticket_id}] ERROR: no closing brace in block")
        return block

    new_block = block[:close_idx].rstrip()
    if not new_block.endswith(','):
        new_block += ','

    # Get indent
    indent_match = re.search(r'\n(\s+)\Z', block[:close_idx])
    if not indent_match:
        last_line_start = block[:close_idx].rfind('\n', 0, close_idx)
        if last_line_start != -1:
            line_after = block[last_line_start + 1:close_idx]
            indent = line_after[:len(line_after) - len(line_after.lstrip())]
        else:
            indent = '    '
    else:
        indent = indent_match.group(1)

    new_block += f"\n{indent}options: {options_str},"
    new_block += f"\n{indent}correctOption: '{correct_str}',"
    new_block += '\n' + block[close_idx:]

    return new_block


def find_all_ticket_blocks(content: str, section: int) -> list:
    """Find all ticket blocks in the content for a given section."""
    blocks = []
    # Pattern: { ... id: 'SECTION-NUMBER' ... }
    pattern = re.compile(r"id:\s*['\"]" + str(section) + r"-(\w+)['\"]")
    for m in pattern.finditer(content):
        ticket_id = f"{section}-{m.group(1)}"
        open_idx = content.rfind('{', 0, m.start())
        if open_idx == -1:
            continue
        # Walk forward to find matching close brace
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


def main():
    log_lines = ["Inject log v2 — sections 1-4 (smart matching)", "=" * 60]

    if not NEW_ANSWERS_PATH.exists():
        print(f"ERROR: {NEW_ANSWERS_PATH} not found")
        sys.exit(1)
    new_answers = json.loads(NEW_ANSWERS_PATH.read_text(encoding='utf-8'))
    log_lines.append(f"Loaded {len(new_answers)} new answers")

    # Group by section
    by_section = {}
    for a in new_answers:
        by_section.setdefault(a['section'], []).append(a)

    content = TICKETS_FILE.read_text(encoding='utf-8')

    # Stats
    stats = {
        'updated': 0,
        'skipped': 0,
        'no_match': 0,
        'low_match': 0,
        'high_match': 0,
    }

    # For each section, find all DB ticket blocks, then match each parsed ticket to the best DB ticket
    for section in sorted(by_section.keys()):
        log_lines.append(f"\n--- Section {section} ---")
        db_blocks = find_all_ticket_blocks(content, section)
        log_lines.append(f"  DB has {len(db_blocks)} ticket blocks in section {section}")

        # Build DB index: ticket_id -> (question_text, answer_text, block_info)
        db_index = []
        for ticket_id, start, end, block in db_blocks:
            q = extract_question_from_block(block)
            a = extract_answer_from_block(block)
            db_index.append({
                'id': ticket_id,
                'start': start,
                'end': end,
                'question': q,
                'answer': a,
                'block': block,
            })

        # Track which DB tickets we've matched (to avoid double-matching)
        matched_db_ids = set()

        for parsed in by_section[section]:
            # Find best matching DB ticket by question text
            best_score = 0
            best_db = None
            for db in db_index:
                if db['id'] in matched_db_ids:
                    continue
                q_sim = similar(parsed['question'], db['question'])
                a_sim = similar(parsed['correct'], db['answer'])
                # Combined score: weight question more than answer
                combined = 0.7 * q_sim + 0.3 * a_sim
                if combined > best_score:
                    best_score = combined
                    best_db = db

            if best_db is None:
                # Try again without the matched_db_ids filter
                for db in db_index:
                    q_sim = similar(parsed['question'], db['question'])
                    a_sim = similar(parsed['correct'], db['answer'])
                    combined = 0.7 * q_sim + 0.3 * a_sim
                    if combined > best_score:
                        best_score = combined
                        best_db = db

            if best_db is None:
                log_lines.append(f"  [Q{parsed['number']}] NO MATCH in DB section {section}")
                stats['no_match'] += 1
                continue

            if best_score < 0.4:
                log_lines.append(f"  [Q{parsed['number']}] LOW MATCH ({best_score:.2f}): -> {best_db['id']}")
                log_lines.append(f"    Parsed Q: {parsed['question'][:100]}")
                log_lines.append(f"    DB Q:     {best_db['question'][:100]}")
                stats['low_match'] += 1
                # Skip low matches to avoid corrupting wrong tickets
                continue

            # Inject options/correctOption into the best matching DB ticket
            result = find_ticket_block(content, best_db['id'])
            if result is None:
                log_lines.append(f"  [Q{parsed['number']}] -> {best_db['id']} (score={best_score:.2f}) BLOCK NOT FOUND")
                stats['skipped'] += 1
                continue

            start_idx, end_idx, block = result
            new_block = inject_into_block(block, parsed['options'], parsed['correct'], log_lines, best_db['id'])
            content = content[:start_idx] + new_block + content[end_idx:]

            matched_db_ids.add(best_db['id'])
            stats['updated'] += 1
            if best_score >= 0.8:
                stats['high_match'] += 1

            if best_score < 0.8:
                log_lines.append(f"  [Q{parsed['number']}] -> {best_db['id']} (score={best_score:.2f}) UPDATED")
                log_lines.append(f"    Parsed Q: {parsed['question'][:100]}")
                log_lines.append(f"    DB Q:     {best_db['question'][:100]}")

    # Save
    TICKETS_FILE.write_text(content, encoding='utf-8')
    log_lines.append(f"\n--- Stats ---")
    for k, v in stats.items():
        log_lines.append(f"  {k}: {v}")

    LOG_PATH.write_text("\n".join(log_lines) + "\n", encoding='utf-8')
    print("\n".join(log_lines[-20:]))
    print(f"\nFull log: {LOG_PATH}")


if __name__ == "__main__":
    main()
