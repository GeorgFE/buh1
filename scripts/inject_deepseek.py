#!/usr/bin/env python3
"""
Инъектор обновлений из DeepSeek share в tickets-data.ts.

Делает:
1. Для каждого билета 4-71..4-119 и 5-1..5-41 добавляет/обновляет поле
   `correctOption` с точным текстом правильного ответа из DeepSeek.
2. Для билетов где в чате есть альтернативные варианты (фразы вида
   "Верны ответы X и Y (вариант1 + вариант2)") — парсит их и
   добавляет в поле `options`.
3. Для билетов 5-1..5-41, у которых ещё нет `options`, добавляет
   `correctOption` (минимум) и `options` если удалось распарсить.
4. Обновляет `answer` если нормализованный текст сильно отличается
   (исправляет реальные баги в данных).
"""
import json
import re
import os

TICKETS_FILE = '/home/z/my-project/src/lib/tickets-data.ts'
DEEPSEEK_FILE = '/home/z/my-project/scripts/deepseek_qa.json'
LOG_FILE = '/home/z/my-project/scripts/deepseek_inject_log.txt'

with open(DEEPSEEK_FILE) as f:
    qa_data = json.load(f)

# Build lookup: (section, number) -> {answer, why, title}
qa_lookup = {}
for item in qa_data:
    key = (item['section'], item['number'])
    qa_lookup[key] = item

with open(TICKETS_FILE) as f:
    content = f.read()

# Helper: normalize text for comparison
def normalize(s):
    return re.sub(r'\s+', ' ', re.sub(r'[«»"\'/\\.,!?;:()]', ' ', s.lower())).strip()

# Parse out author comments in parentheses for some answers — they're notes, not part of answer
def clean_answer(ans):
    # Remove trailing parenthetical comments like "(Расход — выдача)" or "(Приход — поступление)"
    # but keep parenthetical that is part of the official answer (like "Верны ответы 1 и 2 (...)")
    # Heuristic: remove "(Расход — выдача)" / "(Приход — поступление)" / "(Правильный ответ: ...)"
    ans = re.sub(r'\s*\((Расход|Приход)[^)]*\)\s*$', '', ans)
    # Remove ". (Правильный ответ: Первый и второй)" — but keep info about which is correct
    m = re.match(r'^(.+?)\s*\.\s*\((Правильный ответ:[^)]+)\)\s*$', ans)
    if m:
        # Reformat: keep the explanation of which options are correct
        return m.group(1).strip()
    return ans.strip().rstrip('.').strip()

# Try to extract multiple options from "Верны ответы X и Y (вар1 + вар2 + ...)"
def extract_options_from_multi(ans):
    """If answer is multi-correct, return list of all options mentioned."""
    # Pattern: "Верны ответы 1 и 2 (вар1 + вар2)"
    m = re.match(r'^Верны ответы?\s+(\d+(?:\s*и\s*\d+)+|\d+\s*и\s*\d+|\d+,\s*\d+\s*и\s*\d+|\d+\s*-\s*\d+)\s*\(([^)]+)\)', ans)
    if m:
        nums_part = m.group(1)
        opts_part = m.group(2)
        opts = [o.strip() for o in re.split(r'\s*\+\s*', opts_part) if o.strip()]
        return opts
    # Pattern: "Первого и второго (вар1 + вар2)"
    m = re.match(r'^(?:Первого|Первые|Верны первые)\s+(?:и|,\s*)?\s*(?:второго|вторые|третьего|третьи)?\s*\(([^)]+)\)', ans)
    if m:
        opts = [o.strip() for o in re.split(r'\s*\+\s*', m.group(1)) if o.strip()]
        return opts
    # Pattern: "Все перечисленные (вар1, вар2, вар3, вар4)"
    m = re.match(r'^(?:Все|Верны все|Всех перечисленных)\s*(?:перечисленные|перечисленных|вышеперечисленные|вышеперечисленных)?\s*\(([^)]+)\)', ans)
    if m:
        opts = [o.strip() for o in re.split(r',\s*(?![^()]*\))', m.group(1)) if o.strip()]
        return opts
    return None

# Stats
stats = {
    'updated_correctOption': 0,
    'updated_answer': 0,
    'added_options': 0,
    'skipped_no_match': 0,
    'already_correct': 0,
}

log_lines = []

# Process: find each ticket block and update
# Ticket block format:
#   {
#     id: '4-71',
#     section: 4,
#     number: 71,
#     question: '...',
#     answer: '...',
#     answerType: '...',
#     logic?: '...',
#     mnemonic?: '...',
#     options?: [...],
#     correctOption?: '...'
#   },

# Strategy: for each (section, number) in qa_lookup, find the ticket block by id
# and modify the answer / correctOption / options.

new_content = content
# Track which tickets we've modified (to avoid double-modification)
processed = set()

# Sort qa_data so we process in order
qa_data_sorted = sorted(qa_data, key=lambda x: (x['section'], x['number']))

# Use a function to safely replace within a specific ticket block
def update_ticket_block(content, ticket_id, new_correct, new_options, why_text):
    """
    Find the ticket block by id and update its correctOption/answer/options.
    Returns (new_content, action) where action is one of: 'updated_correct', 'updated_answer', 'added_options', 'already_correct', 'not_found'
    """
    # Pattern: block starts with `{ id: '<ticket_id>',` and ends with `},`
    # We use the id to locate and parse the block
    # Match block: from "id: 'X-Y'," to the next "}," at the same brace level
    # Simpler: regex to match a whole ticket block
    pattern = re.compile(
        r"(\{\s*id:\s*'" + re.escape(ticket_id) + r"',\s*"
        r"section:\s*\d+,\s*"
        r"number:\s*\d+,\s*"
        r"question:\s*'[^']*(?:\\.[^']*)*',\s*"
        r"answer:\s*'[^']*(?:\\.[^']*)*',\s*"
        r"answerType:\s*'[^']*',\s*"
        r"(?:logic:\s*'[^']*(?:\\.[^']*)*',\s*)?"
        r"(?:mnemonic:\s*'[^']*(?:\\.[^']*)*',\s*)?"
        r"(?:options:\s*\[[^\]]*\],\s*)?"
        r"(?:correctOption:\s*'[^']*(?:\\.[^']*)*',\s*)?"
        r"\})",
        re.DOTALL
    )
    m = pattern.search(content)
    if not m:
        return content, 'not_found'

    block = m.group(1)
    new_block = block
    actions = []

    # 1. Check if we need to update answer
    answer_match = re.search(r"answer:\s*'([^']*(?:\\.[^']*)*)',", block)
    if answer_match:
        current_answer = answer_match.group(1)
        current_norm = normalize(current_answer)
        new_norm = normalize(new_correct)
        if current_norm != new_norm and len(new_correct) > 5:
            # Check if current answer is essentially the same (just truncated)
            if new_norm.startswith(current_norm) or current_norm.startswith(new_norm):
                # Keep existing — it's just truncated
                pass
            else:
                # Replace answer
                escaped_new = new_correct.replace("'", "\\'")
                new_block = new_block.replace(
                    f"answer: '{current_answer}',",
                    f"answer: '{escaped_new}',"
                )
                actions.append('updated_answer')

    # 2. Update or add correctOption
    correct_match = re.search(r"correctOption:\s*'([^']*(?:\\.[^']*)*)',", block)
    if correct_match:
        current_correct = correct_match.group(1)
        if normalize(current_correct) != normalize(new_correct):
            escaped_new = new_correct.replace("'", "\\'")
            new_block = new_block.replace(
                f"correctOption: '{current_correct}',",
                f"correctOption: '{escaped_new}',"
            )
            actions.append('updated_correct')
        else:
            actions.append('already_correct')
    else:
        # Add correctOption before closing }
        escaped_new = new_correct.replace("'", "\\'")
        # Insert before the final }
        # Use indentation matching existing fields
        new_block = re.sub(
            r"(\s)\}\s*$",
            f"\\1    correctOption: '{escaped_new}',\\1}}",
            new_block
        )
        actions.append('updated_correct')

    # 3. Update or add options if provided
    if new_options and len(new_options) >= 2:
        opts_str = ', '.join(f"'{o.replace(chr(39), chr(92)+chr(39))}'" for o in new_options)
        opts_match = re.search(r"options:\s*\[([^\]]*)\],", block)
        if opts_match:
            # Replace existing options if different
            current_opts = opts_match.group(1)
            # Don't replace if current options has more entries
            current_count = current_opts.count("',") + (1 if "'" in current_opts else 0)
            if current_count < len(new_options):
                new_block = new_block.replace(
                    f"options: [{current_opts}],",
                    f"options: [{opts_str}],"
                )
                actions.append('updated_options')
        else:
            # Add options before correctOption (or before closing })
            escaped_new = new_correct.replace("'", "\\'")
            if 'correctOption:' in new_block:
                new_block = re.sub(
                    r"(\s+)(correctOption:)",
                    f"\\1    options: [{opts_str}],\\1\\2",
                    new_block
                )
            else:
                new_block = re.sub(
                    r"(\s)\}\s*$",
                    f"\\1    options: [{opts_str}],\\1}}",
                    new_block
                )
            actions.append('added_options')

    new_content = content[:m.start()] + new_block + content[m.end():]
    return new_content, actions


# Process each ticket
for item in qa_data_sorted:
    section = item['section']
    number = item['number']
    ticket_id = f"{section}-{number}"
    if ticket_id in processed:
        continue
    processed.add(ticket_id)

    raw_answer = item['answer']
    cleaned_answer = clean_answer(raw_answer)
    why_text = item.get('why', '')

    # Try to extract multi-options
    options = extract_options_from_multi(raw_answer)

    # Some answers are lists of options joined by commas (when the answer IS the list)
    # E.g. "Списание задолженности, Зачет задолженности, Перенос задолженности, Зачет авансов"
    # This is the "Все перечисленные" case where the correct answer lists all options.
    # Don't treat those as alternative options — they ARE the answer.

    # For multi-correct answers, we extracted options. The correctOption is still the full text.
    new_content, actions = update_ticket_block(new_content, ticket_id, cleaned_answer, options, why_text)

    if actions == 'not_found':
        stats['skipped_no_match'] += 1
        log_lines.append(f"SKIP {ticket_id}: ticket block not found")
    else:
        for a in actions:
            if a in stats:
                stats[a] += 1
        if 'updated_answer' in actions:
            log_lines.append(f"UPDATED_ANSWER {ticket_id}: '{cleaned_answer[:80]}'")
        elif 'updated_correct' in actions:
            log_lines.append(f"UPDATED_CORRECT {ticket_id}: '{cleaned_answer[:80]}'")
        elif 'added_options' in actions:
            log_lines.append(f"ADDED_OPTIONS {ticket_id}: {len(options)} options")
        elif 'updated_options' in actions:
            log_lines.append(f"UPDATED_OPTIONS {ticket_id}: {len(options)} options")
        else:
            log_lines.append(f"OK {ticket_id}: already correct")

# Write back
with open(TICKETS_FILE, 'w') as f:
    f.write(new_content)

with open(LOG_FILE, 'w') as f:
    f.write('\n'.join(log_lines) + '\n\n---\nStats:\n')
    for k, v in stats.items():
        f.write(f'  {k}: {v}\n')

print("\n=== Stats ===")
for k, v in stats.items():
    print(f"  {k}: {v}")
print(f"\nLog saved to {LOG_FILE}")
