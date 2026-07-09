#!/usr/bin/env python3
"""
Parser for sections 1-4 new answer files (format ## Вопрос N из N + ✅ markers).
Reads:
  - upload/new-answers-v2/section-1-full.txt   (40 tickets)
  - upload/new-answers-v2/section-2-full.txt   (28 tickets)
  - upload/new-answers-v2/section-3-full.txt   (30 tickets)
  - upload/new-answers-v2/section-4-full.txt   (119 tickets)

Outputs:
  - scripts/new_answers_v2.json  (all parsed tickets)
  - scripts/new_answers_v2.log   (parse statistics)
"""

import json
import re
import sys
from pathlib import Path

BASE = Path("/home/z/my-project")

SOURCES = [
    ("upload/new-answers-v2/section-1-full.txt", 1),
    ("upload/new-answers-v2/section-2-full.txt", 2),
    ("upload/new-answers-v2/section-3-full.txt", 3),
    ("upload/new-answers-v2/section-4-full.txt", 4),
]

# Match headers like: ## Вопрос 1 из 40
HEADER_RE = re.compile(r'^\s*##\s*Вопрос\s+(\d+)\s+из\s+\d+', re.IGNORECASE)

# Match option lines starting with - or •
OPTION_RE = re.compile(r'^\s*[-•]\s+(.*)$')

# Marker for correct answer in option line
CORRECT_MARK = '✅'


def normalize(text: str) -> str:
    """Normalize text: strip markdown bold/italic, ✅ marker, trim, collapse whitespace."""
    s = text
    s = re.sub(r'\*\*', '', s)
    s = re.sub(r'\*([^*]+?)\*', r'\1', s)
    s = s.replace(CORRECT_MARK, '')
    # Strip emoji-like characters that might remain
    s = re.sub(r'[\u2705\u2713\u2714\u2717\u2718]', '', s)
    s = s.strip().strip('*').strip()
    s = re.sub(r'\s+', ' ', s)
    return s.strip()


def parse_file(path: Path, section: int) -> list:
    """Parse a file and return list of {section, number, question, options, correct}."""
    if not path.exists():
        print(f"[WARN] file not found: {path}", file=sys.stderr)
        return []

    text = path.read_text(encoding='utf-8')
    lines = text.splitlines()

    tickets = []
    current_ticket = None
    current_question_lines = []
    in_options = False

    i = 0
    while i < len(lines):
        line = lines[i]
        m = HEADER_RE.match(line)
        if m:
            # Save previous ticket
            if current_ticket is not None:
                # If question not yet set, join accumulated question lines
                if not current_ticket['question'] and current_question_lines:
                    current_ticket['question'] = ' '.join(current_question_lines).strip()
                    current_question_lines = []
                # Only keep if we have options
                if current_ticket['options']:
                    tickets.append(current_ticket)

            num = int(m.group(1))
            current_ticket = {
                'section': section,
                'number': num,
                'question': '',
                'options': [],
                'correct': None,
            }
            current_question_lines = []
            in_options = False

            # The question might be on the same line after the header, or on the next line
            rest_of_line = line[m.end():].strip()
            if rest_of_line:
                # Strip leading ** and :
                rest_of_line = re.sub(r'^[\s:*]+', '', rest_of_line).strip()
                if rest_of_line:
                    current_question_lines.append(rest_of_line)
        else:
            if current_ticket is not None:
                stripped = line.strip()
                om = OPTION_RE.match(line)
                if om:
                    # This is an option line
                    opt_text = om.group(1).strip()
                    is_correct = CORRECT_MARK in opt_text
                    clean = normalize(opt_text)
                    if clean:
                        current_ticket['options'].append(clean)
                        if is_correct:
                            current_ticket['correct'] = clean
                    in_options = True
                elif stripped and not stripped.startswith('#') and not in_options:
                    # Could be question text (continuation)
                    # Skip if it's just a header decoration or empty
                    if not re.match(r'^[-=*_]+$', stripped):
                        current_question_lines.append(stripped)
                elif stripped and not stripped.startswith('#') and in_options:
                    # End of options for this ticket - might be question of next ticket without header
                    pass
        i += 1

    # Save last ticket
    if current_ticket is not None:
        if not current_ticket['question'] and current_question_lines:
            current_ticket['question'] = ' '.join(current_question_lines).strip()
        if current_ticket['options']:
            tickets.append(current_ticket)

    # Filter out tickets with no options or no correct
    tickets = [t for t in tickets if t['options'] and t['correct']]
    return tickets


def main():
    all_tickets = []
    log_lines = ["Parse log — new answers v2 (sections 1-4)", "=" * 60]

    for rel_path, section in SOURCES:
        path = BASE / rel_path
        tickets = parse_file(path, section)
        all_tickets.extend(tickets)
        with_correct = sum(1 for t in tickets if t['correct'])
        log_lines.append(f"Section {section:2d}: parsed {len(tickets):3d} tickets (file: {rel_path})")

    log_lines.append("-" * 60)
    log_lines.append(f"Total parsed: {len(all_tickets)} tickets")

    # Save JSON
    out_json = BASE / "scripts" / "new_answers_v2.json"
    out_json.write_text(json.dumps(all_tickets, ensure_ascii=False, indent=2), encoding='utf-8')
    log_lines.append(f"Saved to: {out_json}")

    # Save log
    out_log = BASE / "scripts" / "new_answers_v2.log"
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
        # Show first ticket as sample
        if by_section[s]:
            t = by_section[s][0]
            print(f"    Sample Q1: {t['question'][:100]}")
            print(f"    Sample A1: {t['correct'][:100]}")


if __name__ == "__main__":
    main()
