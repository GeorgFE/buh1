#!/usr/bin/env python3
"""
Unified parser for new answer files.
Reads:
  - upload/new-answers/section-5-full.txt      (41 tickets)
  - upload/new-answers/section-8-full.txt      (44 tickets)
  - upload/new-answers/section-10-full.txt     (48 tickets)
  - upload/new-answers/section-11-full.txt     (60 tickets)
  - upload/new-answers/section-12-full.txt     (58 tickets)
  - upload/new-answers/section-13-full.txt     (50 tickets)
  - upload/new-answers/section-14-full.txt     (20 tickets)
  - upload/Pasted Content_1783551215416.txt    (section 6: 73 tickets full)
  - upload/Pasted Content_1783551223766.txt    (section 7: 83 tickets full)
  - upload/Pasted Content_1783551241438.txt    (section 9: 87 tickets full)

Outputs:
  - scripts/new_answers.json (all parsed tickets)
  - scripts/new_answers.log  (parse statistics)
"""

import json
import os
import re
import sys
from pathlib import Path

BASE = Path("/home/z/my-project")

# Map of file path -> section number to extract
SOURCES = [
    # Section 5 (from user's chat message)
    ("upload/new-answers/section-5-full.txt", 5),
    # Section 6 (full breakdown in file 1)
    ("upload/Pasted Content_1783551215416.txt", 6),
    # Section 7 (file 2)
    ("upload/Pasted Content_1783551223766.txt", 7),
    # Section 8 (from user's chat message)
    ("upload/new-answers/section-8-full.txt", 8),
    # Section 9 (file 3)
    ("upload/Pasted Content_1783551241438.txt", 9),
    # Section 10 (from user's chat message)
    ("upload/new-answers/section-10-full.txt", 10),
    # Section 11
    ("upload/new-answers/section-11-full.txt", 11),
    # Section 12
    ("upload/new-answers/section-12-full.txt", 12),
    # Section 13
    ("upload/new-answers/section-13-full.txt", 13),
    # Section 14
    ("upload/new-answers/section-14-full.txt", 14),
]

# Regex to detect ticket blocks. Examples:
#   **Билет №1:** ...question text...
#   **Билет №2:** В программе "1С:Бухгалтерия 8" ...
TICKET_RE = re.compile(r'^\s*\*\*Билет\s*№(\d+)\**\s*[:.]?\s*(.*)$')

# Regex to detect option lines. Examples:
#   1. Some text
#   2. **Some text [Правильный]**
#   3. **Some text** [Правильный]
#   5. Some text **[Правильный]**
OPTION_RE = re.compile(r'^\s*(\d+)\.\s+(.*)$')

# Marker for correct answer
CORRECT_MARK = '[Правильный]'


def normalize(text: str) -> str:
    """Normalize text: strip bold/italic markers, correct markers, trim, collapse whitespace."""
    s = text
    # Remove markdown bold ** and italic * (single asterisks used for italic)
    # Be careful: do ** first, then *
    s = re.sub(r'\*\*', '', s)
    s = re.sub(r'\*([^*]+?)\*', r'\1', s)  # italic *text* -> text
    # Remove [Правильный] marker
    s = s.replace(CORRECT_MARK, '')
    # Remove trailing/leading spaces and asterisks
    s = s.strip().strip('*').strip()
    # Collapse whitespace
    s = re.sub(r'\s+', ' ', s)
    return s.strip()


def parse_compact_section6(lines: list, section: int) -> list:
    """
    Section 6 in file 1 uses a compact format:
        **Билет №1:** <correct answer>. [Правильный]
        *Другие варианты:* <opt1> / <opt2> / <opt3> / <opt4>

    Or sometimes (with title):
        **Билет №1:** Title question
        <correct answer>. [Правильный]
        *Другие варианты:* <opt1> / <opt2> / <opt3> / <opt4>
    """
    tickets = []
    current_ticket = None
    pending_correct = None

    i = 0
    while i < len(lines):
        line = lines[i]
        m = TICKET_RE.match(line)
        if m:
            if current_ticket is not None:
                tickets.append(current_ticket)
            num = int(m.group(1))
            rest = m.group(2).strip()
            rest = re.sub(r'^\*+', '', rest).strip()

            current_ticket = {
                'section': section,
                'number': num,
                'question': '',
                'options': [],
                'correct': None,
            }
            # Check if the correct answer is on the same line
            if CORRECT_MARK in rest:
                # The whole rest is the correct answer
                clean = normalize(rest)
                if clean:
                    current_ticket['correct'] = clean
                    current_ticket['options'].append(clean)
                    current_ticket['question'] = '(compact format - no question text)'
            else:
                # The rest is likely the question, and the correct answer is on the next line
                current_ticket['question'] = rest.rstrip(':').strip()
                pending_correct = True
        else:
            if current_ticket is not None:
                stripped = line.strip()
                if stripped.startswith('*Другие варианты:'):
                    # Parse the alternatives
                    content = stripped.replace('*Другие варианты:', '').strip()
                    parts = [p.strip() for p in content.split('/') if p.strip()]
                    for p in parts:
                        clean = normalize(p)
                        if clean:
                            current_ticket['options'].append(clean)
                    pending_correct = False
                elif stripped.startswith('*') and 'вариант' in stripped.lower():
                    # Other variant markers
                    content = re.sub(r'^\*[^:]*:\s*', '', stripped)
                    parts = [p.strip() for p in content.split('/') if p.strip()]
                    for p in parts:
                        clean = normalize(p)
                        if clean:
                            current_ticket['options'].append(clean)
                elif pending_correct and CORRECT_MARK in stripped:
                    # The correct answer line (when question is on previous line)
                    clean = normalize(stripped)
                    if clean:
                        current_ticket['correct'] = clean
                        current_ticket['options'].insert(0, clean)
                    pending_correct = False
        i += 1

    if current_ticket is not None:
        tickets.append(current_ticket)

    # Filter out tickets with no options or no correct
    tickets = [t for t in tickets if t['options'] and t['correct']]
    return tickets


def parse_file(path: Path, section: int) -> list:
    """Parse a file and return list of {section, number, question, options, correct}."""
    if not path.exists():
        print(f"[WARN] file not found: {path}", file=sys.stderr)
        return []

    text = path.read_text(encoding='utf-8')
    lines = text.splitlines()

    # For section 6, the file contains both section 6 details AND brief answers for 7-14.
    # We need to extract only the section 6 portion.
    if section == 6:
        start_idx = None
        end_idx = len(lines)
        for i, line in enumerate(lines):
            if 'Раздела 6' in line and 'Детальный разбор' in line:
                start_idx = i
            elif start_idx is not None and i > start_idx and line.startswith('### ') and ('Что делать' in line or 'Краткий список' in line):
                end_idx = i
                break
        if start_idx is None:
            print(f"[WARN] section 6 marker not found in {path}", file=sys.stderr)
            return []
        section_lines = lines[start_idx:end_idx]
        return parse_compact_section6(section_lines, section)

    tickets = []
    current_ticket = None

    i = 0
    while i < len(lines):
        line = lines[i]
        m = TICKET_RE.match(line)
        if m:
            # Save previous ticket
            if current_ticket is not None:
                tickets.append(current_ticket)
            num = int(m.group(1))
            question = m.group(2).strip()
            # Strip leading ** from question and trailing :
            question = re.sub(r'^\*+', '', question).rstrip(':').strip()
            current_ticket = {
                'section': section,
                'number': num,
                'question': question,
                'options': [],
                'correct': None,
            }
        else:
            if current_ticket is not None:
                om = OPTION_RE.match(line)
                if om:
                    opt_text = om.group(2).strip()
                    is_correct = CORRECT_MARK in opt_text
                    clean = normalize(opt_text)
                    if clean:
                        current_ticket['options'].append(clean)
                        if is_correct:
                            current_ticket['correct'] = clean
        i += 1

    if current_ticket is not None:
        tickets.append(current_ticket)

    # Filter out tickets with no options
    tickets = [t for t in tickets if t['options'] and t['correct']]
    return tickets


def main():
    all_tickets = []
    log_lines = []
    log_lines.append(f"Parse log — new answers")
    log_lines.append(f"=" * 60)

    for rel_path, section in SOURCES:
        path = BASE / rel_path
        tickets = parse_file(path, section)
        all_tickets.extend(tickets)
        with_correct = sum(1 for t in tickets if t['correct'])
        log_lines.append(f"Section {section:2d}: parsed {len(tickets):3d} tickets (file: {rel_path})")

    log_lines.append(f"-" * 60)
    log_lines.append(f"Total parsed: {len(all_tickets)} tickets")

    # Save JSON
    out_json = BASE / "scripts" / "new_answers.json"
    out_json.write_text(json.dumps(all_tickets, ensure_ascii=False, indent=2), encoding='utf-8')
    log_lines.append(f"Saved to: {out_json}")

    # Save log
    out_log = BASE / "scripts" / "new_answers.log"
    out_log.write_text("\n".join(log_lines) + "\n", encoding='utf-8')

    print("\n".join(log_lines))

    # Per-section breakdown
    by_section = {}
    for t in all_tickets:
        by_section.setdefault(t['section'], []).append(t)
    print("\nPer-section breakdown:")
    for s in sorted(by_section.keys()):
        nums = sorted(t['number'] for t in by_section[s])
        print(f"  Section {s:2d}: {len(nums):3d} tickets (1..{max(nums)})")


if __name__ == "__main__":
    main()
