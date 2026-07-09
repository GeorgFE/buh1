#!/usr/bin/env python3
"""
Инъектор v2 — использует brace-matching для нахождения блоков билетов.
Гибче работает с любым порядком полей внутри блока.
"""
import json
import re

TICKETS_FILE = '/home/z/my-project/src/lib/tickets-data.ts'
DEEPSEEK_FILE = '/home/z/my-project/scripts/deepseek_qa.json'
LOG_FILE = '/home/z/my-project/scripts/deepseek_inject_log.txt'

with open(DEEPSEEK_FILE) as f:
    qa_data = json.load(f)

with open(TICKETS_FILE) as f:
    content = f.read()

def normalize(s):
    return re.sub(r'\s+', ' ', re.sub(r'[«»"\'/\\.,!?;:()]', ' ', s.lower())).strip()

def clean_answer(ans):
    ans = re.sub(r'\s*\((Расход|Приход)[^)]*\)\s*$', '', ans)
    m = re.match(r'^(.+?)\s*\.\s*\((Правильный ответ:[^)]+)\)\s*$', ans)
    if m:
        return m.group(1).strip()
    return ans.strip().rstrip('.').strip()

def extract_options_from_multi(ans):
    """Если ответ — multi-correct, вернуть список вариантов."""
    m = re.match(r'^Верны ответы?\s+[\d,\sи-]+\s*\(([^)]+)\)', ans)
    if m:
        opts = [o.strip() for o in re.split(r'\s*\+\s*', m.group(1)) if o.strip()]
        return opts
    m = re.match(r'^(?:Первого|Первые|Верны первые|Второго|Вторые)\s*(?:и|,\s*)?\s*(?:второго|вторые|третьего|третьи)?\s*\(([^)]+)\)', ans)
    if m:
        opts = [o.strip() for o in re.split(r'\s*\+\s*', m.group(1)) if o.strip()]
        return opts
    m = re.match(r'^(?:Справедливы утверждения|Справедливо утверждение)\s+[\d,\sи/]+\s*\(([^)]+)\)', ans)
    if m:
        # Split by / or +
        opts = re.split(r'\s*/\s*|\s*\+\s*', m.group(1))
        return [o.strip() for o in opts if o.strip()]
    m = re.match(r'^(?:Все|Верны все|Всех перечисленных|Для ввода всех перечисленных|Для ввода Всех перечисленных)\s*(?:перечисленные|перечисленных|вышеперечисленные|вышеперечисленных)?\s*\(([^)]+)\)', ans)
    if m:
        opts = [o.strip() for o in re.split(r',\s*(?![^()]*\))', m.group(1)) if o.strip()]
        return opts
    return None

def find_ticket_block(content, ticket_id):
    """Найти блок билета по id, вернуть (start, end) индексы блока (включая {}).
    Блок — это `{ ... }` начинающийся сразу после `id: '<ticket_id>',`.
    """
    # Find the id marker
    id_pattern = re.compile(r"id:\s*'" + re.escape(ticket_id) + r"',")
    m = id_pattern.search(content)
    if not m:
        return None
    # Find the opening brace before this id (walk backwards)
    i = m.start()
    while i > 0 and content[i] != '{':
        i -= 1
    if content[i] != '{':
        return None
    start = i
    # Match braces forward
    depth = 0
    j = start
    in_string = False
    string_char = None
    while j < len(content):
        c = content[j]
        if in_string:
            if c == '\\':
                j += 2
                continue
            if c == string_char:
                in_string = False
        else:
            if c == "'" or c == '"':
                in_string = True
                string_char = c
            elif c == '{':
                depth += 1
            elif c == '}':
                depth -= 1
                if depth == 0:
                    return (start, j + 1)
        j += 1
    return None

def update_field_in_block(block, field_name, new_value, value_type='string'):
    """Обновить поле в блоке. value_type: 'string' or 'array'."""
    if value_type == 'string':
        escaped = new_value.replace("'", "\\'").replace('\n', '\\n')
        # Check if field exists
        pattern = re.compile(r"(" + re.escape(field_name) + r":\s*)'[^']*(?:\\.[^']*)*'(,?)")
        m = pattern.search(block)
        if m:
            old_full = m.group(0)
            new_full = f"{m.group(1)}'{escaped}'{m.group(2)}"
            return block.replace(old_full, new_full), 'updated'
        else:
            # Add field before closing brace
            indent = '\n    '
            insert = f"{indent}{field_name}: '{escaped}',"
            return block[:-1].rstrip() + insert + '\n  }', 'added'
    elif value_type == 'array':
        # new_value is list of strings
        opts_str = ', '.join(f"'{o.replace(chr(39), chr(92)+chr(39))}'" for o in new_value)
        # Check if field exists
        pattern = re.compile(r"(" + re.escape(field_name) + r":\s*)\[[^\]]*\](,?)", re.DOTALL)
        m = pattern.search(block)
        if m:
            old_full = m.group(0)
            new_full = f"{m.group(1)}[{opts_str}]{m.group(2)}"
            return block.replace(old_full, new_full), 'updated'
        else:
            indent = '\n    '
            insert = f"{indent}{field_name}: [{opts_str}],"
            return block[:-1].rstrip() + insert + '\n  }', 'added'
    return block, 'noop'

# Process each ticket from DeepSeek
stats = {
    'updated_correct': 0,
    'updated_answer': 0,
    'added_options': 0,
    'updated_options': 0,
    'skipped_no_match': 0,
    'already_correct': 0,
}

log_lines = []
# Track modifications: (start, end) -> new block. We need to apply them carefully
# because positions shift. Solution: collect changes, then apply from end to start.

modifications = []  # list of (start, end, new_block, ticket_id, actions)

for item in sorted(qa_data, key=lambda x: (x['section'], x['number'])):
    section = item['section']
    number = item['number']
    ticket_id = f"{section}-{number}"
    raw_answer = item['answer']
    cleaned_answer = clean_answer(raw_answer)
    options = extract_options_from_multi(raw_answer)

    # First try the exact ticket_id
    block_range = find_ticket_block(content, ticket_id)
    
    # If not found or if the existing question doesn't match — try with 'b' suffix
    # (handles 4-71 vs 4-71b case)
    target_id = ticket_id
    if block_range:
        # Check if the question in the block matches the DeepSeek title/answer context
        block_text = content[block_range[0]:block_range[1]]
        # If question in block doesn't reference same key terms as DeepSeek title,
        # try the 'b' variant.
        # Heuristic: if title contains "Розничная" but question doesn't, try 'b'
        title = item.get('title', '')
        q_match = re.search(r"question:\s*'([^']*(?:\\.[^']*)*)'", block_text)
        if q_match and title:
            q_text = q_match.group(1).lower()
            # Extract key terms from title (after the colon)
            key_terms = []
            for term in ['Розничная выручка', 'Получение кредита', 'Оплата поставщику', 
                         'Возврат покупателю', 'Выдача подотчетному', 'Инкассация',
                         'Выплата заработной', 'Взнос наличными', 'Вид операции',
                         'Табличная часть', 'Переводы в пути', 'Получение наличных',
                         'Расходный кассовый', 'Приходный кассовый', 'Кассовая книга',
                         'копии листа', 'Касса в рублях', 'Строки Кассовой',
                         'Обороты не совпадают', 'Отрицательные курсовые', 'Аналитический учет',
                         'Условие для автоматического', 'Перечисление денежных', 'Перечисление денежных средств',
                         'Закладки', 'услуги', 'Доверенность', 'Проводки', 'Оплата платежными',
                         'автоматизированной торговой', 'Фактическое поступление',
                         'Поступление талонов', 'Списание топлива', 'Выдача денежных документов',
                         'Инвентаризация кассы', 'Результаты инвентаризации', 'Недостача',
                         'Излишек', 'основанием для ввода', 'На основании', 'Взнос в уставный']:
                if term.lower() in title.lower():
                    key_terms.append(term.lower())
            
            if key_terms:
                # Check if any key term is in question
                if not any(t in q_text for t in key_terms):
                    # Try 'b' suffix variant
                    alt_id = ticket_id + 'b'
                    alt_range = find_ticket_block(content, alt_id)
                    if alt_range:
                        alt_block = content[alt_range[0]:alt_range[1]]
                        alt_q = re.search(r"question:\s*'([^']*(?:\\.[^']*)*)'", alt_block)
                        if alt_q:
                            alt_q_text = alt_q.group(1).lower()
                            if any(t in alt_q_text for t in key_terms):
                                block_range = alt_range
                                target_id = alt_id
    
    if not block_range:
        stats['skipped_no_match'] += 1
        log_lines.append(f"SKIP {ticket_id}: ticket block not found")
        continue

    start, end = block_range
    block = content[start:end]
    new_block = block
    actions = []

    # 1. Update answer if needed
    ans_match = re.search(r"answer:\s*'([^']*(?:\\.[^']*)*)'", new_block)
    if ans_match:
        current_ans = ans_match.group(1)
        if normalize(current_ans) != normalize(cleaned_answer) and len(cleaned_answer) > 5:
            # Skip if the new answer is just a truncation/expansion of the current
            if not (normalize(current_ans).startswith(normalize(cleaned_answer)) or 
                    normalize(cleaned_answer).startswith(normalize(current_ans))):
                new_block, action = update_field_in_block(new_block, 'answer', cleaned_answer, 'string')
                if action == 'updated':
                    actions.append('updated_answer')

    # 2. Update or add correctOption
    correct_match = re.search(r"correctOption:\s*'([^']*(?:\\.[^']*)*)'", new_block)
    if correct_match:
        current_correct = correct_match.group(1)
        if normalize(current_correct) != normalize(cleaned_answer):
            new_block, action = update_field_in_block(new_block, 'correctOption', cleaned_answer, 'string')
            if action == 'updated':
                actions.append('updated_correct')
        else:
            actions.append('already_correct')
    else:
        new_block, action = update_field_in_block(new_block, 'correctOption', cleaned_answer, 'string')
        if action == 'added':
            actions.append('updated_correct')

    # 3. Update or add options if multi-correct with extractable alternatives
    if options and len(options) >= 2:
        opts_match = re.search(r"options:\s*\[([^\]]*)\]", new_block, re.DOTALL)
        if opts_match:
            current_opts_str = opts_match.group(1)
            current_count = current_opts_str.count("',") + (1 if "'" in current_opts_str else 0)
            # Only replace if current has fewer options
            if current_count < len(options) + 1:
                # Build new options: include the multi-correct answer as first option, then alternatives
                # Actually, the correctOption already contains all variants as the "answer".
                # We don't replace existing options.
                pass
        else:
            new_block, action = update_field_in_block(new_block, 'options', options, 'array')
            if action == 'added':
                actions.append('added_options')

    modifications.append((start, end, new_block, target_id, actions))
    for a in actions:
        if a in stats:
            stats[a] += 1
    if actions:
        log_lines.append(f"{target_id}: {', '.join(actions)} — '{cleaned_answer[:80]}'")
    else:
        log_lines.append(f"OK {target_id}: already correct")

# Apply modifications from end to start
modifications.sort(key=lambda x: x[0], reverse=True)
new_content = content
for start, end, new_block, tid, actions in modifications:
    new_content = new_content[:start] + new_block + new_content[end:]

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
print(f"Modifications applied: {len(modifications)}")
