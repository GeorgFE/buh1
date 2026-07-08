#!/usr/bin/env python3
"""
Inject options and correctOption into tickets-data.ts and tickets-9-14.ts.

Reads:
  - scripts/new_answers.json (parsed new answers with options)

For each parsed ticket:
  - Find the matching ticket block by id (e.g. '5-1', '9-15') using brace-matching
  - Remove existing options/correctOption fields (idempotency)
  - Add new options/correctOption fields before the closing brace
  - If `answer` differs from `correctOption` after normalization, replace `answer` text
    (fixes real bugs where the original answer text was wrong)

Outputs:
  - Modified tickets-data.ts and tickets-9-14.ts in place
  - scripts/inject_new_answers.log with all changes
"""

import json
import re
import sys
from pathlib import Path
from difflib import SequenceMatcher

BASE = Path("/home/z/my-project")

TICKETS_FILES = [
    BASE / "src/lib/tickets-data.ts",
    BASE / "src/lib/tickets-9-14.ts",
]

NEW_ANSWERS_PATH = BASE / "scripts" / "new_answers.json"
LOG_PATH = BASE / "scripts" / "inject_new_answers.log"


def normalize(s: str) -> str:
    """Normalize text for comparison."""
    if not s:
        return ""
    s = s.lower()
    # Remove punctuation
    s = re.sub(r'[«»“”\"\']', '', s)
    s = re.sub(r'[.,;:!?()\[\]–—-]', ' ', s)
    s = re.sub(r'\s+', ' ', s)
    return s.strip()


def similar(a: str, b: str) -> float:
    """Similarity ratio between two strings (0..1)."""
    return SequenceMatcher(None, normalize(a), normalize(b)).ratio()


def find_ticket_block(content: str, ticket_id: str) -> tuple:
    """
    Find the ticket block by id using string search + brace matching.
    Returns (start_idx, end_idx, block_text) or None.
    The block is the { ... } object containing `id: 'TICKET_ID'`.
    """
    # Find `id: 'TICKET_ID'` or `id: "TICKET_ID"` in content
    pattern = re.compile(r"id:\s*['\"]" + re.escape(ticket_id) + r"['\"]")
    m = pattern.search(content)
    if not m:
        return None

    # Walk backwards to find the opening `{`
    open_idx = content.rfind('{', 0, m.start())
    if open_idx == -1:
        return None

    # Walk forward from open_idx with brace matching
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


def strip_options_fields(block: str) -> tuple:
    """
    Remove existing `options:` and `correctOption:` lines from the block.
    Returns (cleaned_block, removed_options, removed_correctOption).
    """
    removed_options = None
    removed_correct = None

    # Match `options: [...]` (possibly multi-line)
    options_re = re.compile(r'\n\s*options:\s*\[(?:[^\]]*)\],?', re.DOTALL)
    m = options_re.search(block)
    if m:
        removed_options = m.group(0)
        block = block[:m.start()] + block[m.end():]

    # Match `correctOption: '...'` or `correctOption: "..."`
    correct_re = re.compile(r'\n\s*correctOption:\s*([^,}\n]+?),?(?=\n)')
    m = correct_re.search(block)
    if m:
        removed_correct = m.group(0)
        block = block[:m.start()] + block[m.end():]

    return (block, removed_options, removed_correct)


def escape_js_string(s: str) -> str:
    """Escape a string for use in a JS single-quoted string literal."""
    return s.replace('\\', '\\\\').replace("'", "\\'")


def make_options_array(options: list) -> str:
    """Build the JS array literal for options."""
    items = ', '.join("'" + escape_js_string(o) + "'" for o in options)
    return '[' + items + ']'


def inject_into_block(block: str, options: list, correct: str, log_lines: list, ticket_id: str) -> str:
    """
    Inject options and correctOption into the block before the closing brace.
    Also: if the block has `answer:` whose normalized form differs significantly from
    the new correctOption, replace the answer text.
    """
    # Strip existing options/correctOption first (idempotency)
    block, removed_opts, removed_correct = strip_options_fields(block)

    # Check if `answer` field needs to be updated
    # Find `answer: '...'` (single line, possibly with apostrophes escaped)
    answer_re = re.compile(r"(\n\s*answer:\s*)'((?:[^'\\]|\\.)*)'(\s*,?\s*\n)")
    m = answer_re.search(block)
    if m:
        existing_answer = m.group(2).replace("\\'", "'")
        sim = similar(existing_answer, correct)
        if sim < 0.65:
            # Update the answer field with the new correctOption
            new_answer = escape_js_string(correct)
            block = block[:m.start()] + m.group(1) + "'" + new_answer + "'" + m.group(3) + block[m.end():]
            log_lines.append(f"  [{ticket_id}] answer updated (sim={sim:.2f}): '{existing_answer[:60]}...' -> '{correct[:60]}...'")
        elif sim < 0.95:
            log_lines.append(f"  [{ticket_id}] answer kept (sim={sim:.2f}, close enough): '{existing_answer[:60]}...'")
    else:
        log_lines.append(f"  [{ticket_id}] WARN: no answer field found")

    # Build new fields
    options_str = make_options_array(options)
    correct_str = escape_js_string(correct)

    # Find the closing brace of the object and insert before it
    # Find last `}` in block
    close_idx = block.rfind('}')
    if close_idx == -1:
        log_lines.append(f"  [{ticket_id}] ERROR: no closing brace in block")
        return block

    # Find the last newline before close brace
    nl_idx = block.rfind('\n', 0, close_idx)
    if nl_idx == -1:
        nl_idx = 0

    # Get the indentation (whitespace before close brace)
    indent = block[nl_idx + 1:close_idx]

    # Build the new fields to insert
    new_fields = (
        f"\n{indent}options: {options_str},"
        f"\n{indent}correctOption: '{correct_str}',"
    )

    # Insert before the last newline + closing brace
    # Find the position after the last field's comma (or after the last newline before close brace)
    insert_pos = nl_idx + 1
    new_block = block[:insert_pos] + new_fields.lstrip('\n') + '\n' + block[insert_pos:]

    # Actually, simpler: replace the closing brace's preceding newline region
    # We want: <last_field>,\n    options: [...],\n    correctOption: '...',\n  }
    # Let me redo this more carefully
    # The block ends with something like: "...field: value,\n  }"
    # We want to add our fields before the final "}"

    # Restart with a cleaner approach
    new_block = block[:close_idx]
    # Remove trailing whitespace/newlines from new_block end
    new_block = new_block.rstrip()
    # Check if it ends with comma - if not, add one
    if not new_block.endswith(','):
        new_block += ','
    # Get indent
    indent_match = re.search(r'\n(\s+)\Z', block[:close_idx])
    if not indent_match:
        # Try to find indent from previous line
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


def main():
    log_lines = ["Inject log — new answers", "=" * 60]

    # Load new answers
    if not NEW_ANSWERS_PATH.exists():
        print(f"ERROR: {NEW_ANSWERS_PATH} not found. Run parse_new_answers.py first.")
        sys.exit(1)
    new_answers = json.loads(NEW_ANSWERS_PATH.read_text(encoding='utf-8'))
    log_lines.append(f"Loaded {len(new_answers)} new answers")

    # Group by section
    by_section = {}
    for a in new_answers:
        by_section.setdefault(a['section'], []).append(a)

    # Process each tickets file
    for tickets_file in TICKETS_FILES:
        log_lines.append(f"\n--- Processing {tickets_file.name} ---")
        content = tickets_file.read_text(encoding='utf-8')

        updated_count = 0
        skipped_count = 0

        for section in sorted(by_section.keys()):
            # Determine which file this section belongs to
            # tickets-data.ts has sections 1-8, tickets-9-14.ts has 9-14
            if tickets_file.name == 'tickets-data.ts' and section > 8:
                continue
            if tickets_file.name == 'tickets-9-14.ts' and section < 9:
                continue

            for a in by_section[section]:
                ticket_id = f"{section}-{a['number']}"
                result = find_ticket_block(content, ticket_id)
                if result is None:
                    log_lines.append(f"  [{ticket_id}] SKIP: ticket block not found")
                    skipped_count += 1
                    continue

                start_idx, end_idx, block = result
                new_block = inject_into_block(block, a['options'], a['correct'], log_lines, ticket_id)
                content = content[:start_idx] + new_block + content[end_idx:]
                updated_count += 1

        # Save updated content
        tickets_file.write_text(content, encoding='utf-8')
        log_lines.append(f"\n{tickets_file.name}: updated {updated_count}, skipped {skipped_count}")

    # Write log
    LOG_PATH.write_text("\n".join(log_lines) + "\n", encoding='utf-8')
    print("\n".join(log_lines))


if __name__ == "__main__":
    main()
