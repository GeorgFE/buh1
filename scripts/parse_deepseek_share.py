#!/usr/bin/env python3
"""
Парсер для DeepSeek chat share: extracts correct answers + explanations
for tickets 4-71..4-119 and 5-1..5-41.
Outputs: scripts/deepseek_qa.json
"""
import json
import re
import os

INPUT = '/tmp/deepseek_text.md'
OUTPUT = '/home/z/my-project/scripts/deepseek_qa.json'

with open(INPUT) as f:
    text = f.read()

# The text was saved via JSON.stringify so it's a quoted string with literal \n
import json as _json
try:
    text = _json.loads(text)
except Exception:
    # already plain text - replace literal \n
    text = text.replace('\\n', '\n').strip('"')

# Normalize whitespace inside lines but keep newlines
lines = text.split('\n')

# Find section blocks based on the introduction text
# Section 4 starts with "Разбор билетов 71–81" then "билеты 82–100" then "101–119"
# Section 5 starts with "Разбор билетов 1–21" then "22–41"

# Strategy: iterate lines, track current section based on context,
# parse "🟢 NN. Title" or "🟢 NN–MM. Title" + sub-items

current_section = None
current_number = None
current_title = None

results = []  # list of {section, number, title, answer, why}

def add_entry(section, number, title, answer, why):
    if section is None or number is None or answer is None:
        return
    answer = answer.strip().rstrip('.').strip()
    if not answer:
        return
    # Skip if answer is too short or too meta
    if len(answer) < 3:
        return
    results.append({
        'section': section,
        'number': int(number),
        'title': title.strip() if title else '',
        'answer': answer,
        'why': (why or '').strip(),
    })

i = 0
while i < len(lines):
    line = lines[i]
    stripped = line.strip()

    # Detect section changes
    if 'Разбор билетов 71' in line or 'билетов 71' in line or 'билеты 71' in line:
        current_section = 4
    elif 'Разбор билетов 82' in line or 'билетов 82' in line:
        current_section = 4
    elif 'Разбор билетов 101' in line or 'билетов 101' in line:
        current_section = 4
    elif 'Разбор билетов 1–21' in line or 'билеты 1–21' in line or 'Разбор билетов 1-21' in line:
        current_section = 5
    elif 'Разбор билетов 22' in line or 'билеты 22' in line:
        current_section = 5
    elif 'Сейчас буду присылать 5' in line:
        current_section = 5

    # Detect ticket header: "🟢 71. Title" or "🟢 88–89. Title"
    m = re.match(r'^🟢\s*(\d+)(?:[–-](\d+))?\.\s*(.+)$', stripped)
    if m:
        first_num = int(m.group(1))
        second_num = int(m.group(2)) if m.group(2) else None
        title = m.group(3).strip()
        current_title = title

        # Look ahead for answer and explanation
        # Format: "Правильный ответ (Зеленый): ..." or "Правильный ответ: ..."
        # Or "Вопрос: ..." then "Правильный ответ (Зеленый): ..."
        # Or sub-numbered "NN (label): answer"

        if second_num is None:
            # Single ticket - look for "Правильный ответ" within next 10 lines
            j = i + 1
            answer = None
            why = []
            question_text = None
            end_search = min(i + 15, len(lines))
            while j < end_search:
                l = lines[j].strip()
                if re.match(r'^🟢\s*\d+', l):
                    break
                if l.startswith('Вопрос:'):
                    question_text = l[len('Вопрос:'):].strip()
                m_ans = re.match(r'^Правильный ответ(?:\s*\(Зеленый\))?\s*:\s*(.+)$', l)
                if m_ans and not answer:
                    answer = m_ans.group(1).strip()
                elif l.startswith('Почему:') or l.startswith('Логика:') or l.startswith('Комментарий:'):
                    why.append(l)
                elif answer and l and not l.startswith('image.png') and not l.startswith('PNG'):
                    # Continuation of why
                    if not l.startswith('🟢') and not re.match(r'^\d+\s*\(', l):
                        why.append(l)
                j += 1
            # Clean: stop why at next 🟢 or image or end of useful info
            why_text = ' '.join(why).strip()
            # Truncate why at first "💡" or "🏁" or next section
            for marker in ['💡', '🏁', '📋']:
                idx = why_text.find(marker)
                if idx >= 0:
                    why_text = why_text[:idx].strip()
            if question_text:
                title = question_text
            add_entry(current_section, first_num, title, answer, why_text)
            i = j
            continue
        else:
            # Range of tickets - look for sub-items "NN (label): answer"
            j = i + 1
            end_search = min(i + 30, len(lines))
            while j < end_search:
                l = lines[j].strip()
                if re.match(r'^🟢\s*\d+', l):
                    break
                # Match "NN (label): answer" or "NN-NN (label): answer"
                m_sub = re.match(r'^(\d+)\s*\(([^)]+)\)\s*:\s*(.+)$', l)
                if m_sub:
                    sub_num = int(m_sub.group(1))
                    label = m_sub.group(2)
                    sub_ans = m_sub.group(3).strip()
                    # Look ahead for "Почему:" / "Логика:"
                    k = j + 1
                    sub_why = []
                    while k < min(j + 5, len(lines)):
                        lk = lines[k].strip()
                        if lk.startswith('Почему:') or lk.startswith('Логика:') or lk.startswith('Комментарий:'):
                            sub_why.append(lk)
                            k += 1
                            continue
                        if re.match(r'^\d+\s*\(', lk) or re.match(r'^🟢', lk):
                            break
                        if sub_why and lk and not lk.startswith('image.png'):
                            sub_why.append(lk)
                        k += 1
                    add_entry(current_section, sub_num, f"{label} — {title}", sub_ans, ' '.join(sub_why))
                    j = k
                    continue
                j += 1
            i = j
            continue

    i += 1

# Deduplicate by (section, number) - keep the first
seen = set()
deduped = []
for r in results:
    key = (r['section'], r['number'])
    if key in seen:
        continue
    seen.add(key)
    deduped.append(r)

# Sort
deduped.sort(key=lambda r: (r['section'], r['number']))

# Print summary
print(f"Total parsed: {len(deduped)}")
by_section = {}
for r in deduped:
    by_section.setdefault(r['section'], []).append(r)
for sec in sorted(by_section.keys()):
    items = by_section[sec]
    print(f"\nSection {sec}: {len(items)} tickets")
    if items:
        print(f"  Range: {items[0]['number']} - {items[-1]['number']}")
    # Show first 3 samples
    for r in items[:3]:
        print(f"  {sec}-{r['number']}: A='{r['answer'][:80]}...'")

with open(OUTPUT, 'w', encoding='utf-8') as f:
    json.dump(deduped, f, ensure_ascii=False, indent=2)

print(f"\nSaved to {OUTPUT}")
