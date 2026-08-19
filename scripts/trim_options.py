#!/usr/bin/env python3
"""Обрезает options до 5 элементов (стандарт экзамена 1С)."""
import re
import sys

TICKETS_FILE = '/home/z/my-project/src/lib/tickets-data.ts'

with open(TICKETS_FILE) as f:
    content = f.read()

# Find each `options: [...]` block and check if it has > 5 items
# Pattern: options: [ ... ],
def fix_options(content):
    pattern = re.compile(r"(options:\s*\[)([^\]]*)(\],)", re.DOTALL)
    fixed = 0
    def replacer(m):
        nonlocal fixed
        prefix = m.group(1)
        body = m.group(2)
        suffix = m.group(3)
        # Count items: split by ', ' at the top level
        # Items are quoted strings: 'text' or "text"
        items = re.findall(r"'([^']*(?:\\.[^']*)*)'", body)
        if len(items) > 5:
            # Keep first 5 items
            kept = items[:5]
            new_body = ', '.join("'" + it.replace("'", "\\'") + "'" for it in kept)
            new_body = '\n      ' + new_body + ',\n    '
            fixed += 1
            return prefix + new_body + suffix
        return m.group(0)
    new_content = pattern.sub(replacer, content)
    return new_content, fixed

new_content, fixed = fix_options(content)
with open(TICKETS_FILE, 'w') as f:
    f.write(new_content)
print(f"Fixed {fixed} options blocks (trimmed to 5)")
