#!/usr/bin/env node
/**
 * apply-originals.mjs
 *
 * Применяет оригинальные формулировки из scripts/originals-parsed.json
 * к файлам src/lib/tickets-data.ts (разделы 1-8) и
 * src/lib/tickets-9-14.ts (разделы 9-14).
 *
 * Что заменяется:
 *   - question       → оригинальный текст вопроса (если есть)
 *   - correctOption  → оригинальный текст правильного ответа
 *   - options        → оригинальный массив вариантов (если существенно отличается)
 *
 * Что НЕ трогается:
 *   - answer         (авторский комментарий)
 *   - logic          (авторский комментарий)
 *   - mnemonic       (авторский комментарий)
 *   - answerType     (авторский комментарий)
 *   - images         (пути к скриншотам)
 *
 * Перед изменением создаётся .bak копия каждого файла.
 *
 * Запуск:
 *   bun scripts/apply-originals.mjs
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = '/home/z/my-project';
const PARSED_PATH = path.join(ROOT, 'scripts/originals-parsed.json');

const TARGETS = [
  { file: 'src/lib/tickets-data.ts', sections: [1, 2, 3, 4, 5, 6, 7, 8] },
  { file: 'src/lib/tickets-9-14.ts', sections: [9, 10, 11, 12, 13, 14] },
];

// ============================================================================
// Утилиты для работы со строками и TS-блоками
// ============================================================================

/** Экранирование одинарной кавычки в JS-строке. */
function escSingle(s) {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

/**
 * Нормализация для сравнения: убираем различия в кавычках («елочки» vs "..." vs '...'),
 * пробелах и регистре. Возвращает «каноничную» форму строки.
 */
function norm(s) {
  if (!s) return '';
  return s
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/[«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Считает, что две строки «совпадают» с учётом нормализации. */
function same(a, b) {
  return norm(a) === norm(b);
}

/**
 * Находит в `text` блок объекта Ticket с заданным id.
 * Возвращает { start, end, content } или null.
 *
 * Алгоритм:
 *   1. Найти `id: '<ticketId>'` в тексте.
 *   2. Пройти назад до открывающей `{`.
 *   3. Пройти вперёд, балансируя `{`/`}` и игнорируя строковые литералы.
 */
function findTicketBlock(text, ticketId) {
  const needle = `id: '${ticketId}'`;
  let searchFrom = 0;
  while (true) {
    const idIdx = text.indexOf(needle, searchFrom);
    if (idIdx === -1) return null;

    // Проверим, что это именно `id: '<ticketId>'` (а не `'something-id: '5-1''`).
    // Символ перед `id:` должен быть `{`, `,`, переводом строки или пробелом.
    const before = text[idIdx - 1];
    if (before && !/[\s{,]/.test(before)) {
      searchFrom = idIdx + 1;
      continue;
    }

    // Идём назад до `{`
    let start = idIdx;
    while (start > 0 && text[start] !== '{') start--;
    if (text[start] !== '{') {
      searchFrom = idIdx + 1;
      continue;
    }

    // Идём вперёд от `{`, балансируя скобки, игнорируя строки.
    let depth = 0;
    let i = start;
    let inStr = false;
    let strCh = '';
    let valid = false;
    while (i < text.length) {
      const c = text[i];
      if (inStr) {
        if (c === '\\') { i += 2; continue; }
        if (c === strCh) { inStr = false; }
        i++;
        continue;
      }
      if (c === "'" || c === '"' || c === '`') {
        inStr = true;
        strCh = c;
        i++;
        continue;
      }
      if (c === '/' && text[i + 1] === '/') {
        // однострочный комментарий — до конца строки
        while (i < text.length && text[i] !== '\n') i++;
        continue;
      }
      if (c === '/' && text[i + 1] === '*') {
        // многострочный комментарий
        i += 2;
        while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
        i += 2;
        continue;
      }
      if (c === '{') { depth++; }
      else if (c === '}') {
        depth--;
        if (depth === 0) {
          valid = true;
          i++;
          break;
        }
      }
      i++;
    }
    if (!valid) {
      searchFrom = idIdx + 1;
      continue;
    }

    return { start, end: i, content: text.slice(start, i) };
  }
}

/**
 * Находит конец строкового литерала, начинающегося с позиции `startPos`
 * (text[startPos] — это `'`, `"` или `` ` ``). Возвращает индекс сразу
 * после закрывающей кавычки или -1, если литерал не закрыт.
 */
function findStringEnd(text, startPos) {
  const quote = text[startPos];
  let i = startPos + 1;
  while (i < text.length) {
    const c = text[i];
    if (c === '\\') { i += 2; continue; }
    if (c === quote) return i + 1;
    i++;
  }
  return -1;
}

/**
 * Заменяет ВСЕ вхождения `field: '...'` (или "...", или `...`) внутри блока
 * на `field: '<newValue>'` (с экранированием). Возвращает новый блок.
 *
 * newValue — это уже чистый текст (без кавычек).
 */
function replaceStringField(block, field, newValue) {
  let result = '';
  let i = 0;
  const fieldPattern = field;
  while (i < block.length) {
    // Ищем `field:` как отдельное поле (а не часть другого идентификатора)
    if (block.startsWith(fieldPattern, i)) {
      const beforeOk = i === 0 || /[\s{,;]/.test(block[i - 1]);
      if (beforeOk) {
        // После имени поля — `:` (возможно с пробелами)
        let j = i + fieldPattern.length;
        // пропускаем пробелы
        while (j < block.length && /\s/.test(block[j])) j++;
        if (block[j] === ':') {
          j++;
          // пропускаем пробелы
          while (j < block.length && /\s/.test(block[j])) j++;
          if (block[j] === "'" || block[j] === '"' || block[j] === '`') {
            const end = findStringEnd(block, j);
            if (end !== -1) {
              // Заменяем строку на newValue в одинарных кавычках
              result += `${fieldPattern}: '${escSingle(newValue)}'`;
              i = end;
              continue;
            }
          }
        }
      }
    }
    result += block[i];
    i++;
  }
  return result;
}

/**
 * Заменяет все вхождения `options: [...]` внутри блока на
 * `options: ['<opt1>', '<opt2>', ...]`. Возвращает новый блок.
 */
function replaceOptionsArray(block, newOptions) {
  let result = '';
  let i = 0;
  while (i < block.length) {
    if (block.startsWith('options', i)) {
      const beforeOk = i === 0 || /[\s{,;]/.test(block[i - 1]);
      if (beforeOk) {
        let j = i + 'options'.length;
        while (j < block.length && /\s/.test(block[j])) j++;
        if (block[j] === ':') {
          j++;
          while (j < block.length && /\s/.test(block[j])) j++;
          if (block[j] === '[') {
            // Находим匹配ing `]`
            let depth = 0;
            let k = j;
            let inStr = false;
            let strCh = '';
            while (k < block.length) {
              const c = block[k];
              if (inStr) {
                if (c === '\\') { k += 2; continue; }
                if (c === strCh) inStr = false;
                k++;
                continue;
              }
              if (c === "'" || c === '"' || c === '`') {
                inStr = true;
                strCh = c;
                k++;
                continue;
              }
              if (c === '[') depth++;
              else if (c === ']') {
                depth--;
                if (depth === 0) {
                  k++;
                  break;
                }
              }
              k++;
            }
            const items = newOptions.map((o) => `'${escSingle(o)}'`).join(', ');
            result += `options: [${items}]`;
            i = k;
            continue;
          }
        }
      }
    }
    result += block[i];
    i++;
  }
  return result;
}

/**
 * Извлекает значение строкового поля `field` из блока (первое совпадение).
 * Возвращает содержимое строки без кавычек (с раскавычиванием эскейпов)
 * или null, если поле не найдено.
 */
function extractStringField(block, field) {
  let i = 0;
  while (i < block.length) {
    if (block.startsWith(field, i)) {
      const beforeOk = i === 0 || /[\s{,;]/.test(block[i - 1]);
      if (beforeOk) {
        let j = i + field.length;
        while (j < block.length && /\s/.test(block[j])) j++;
        if (block[j] === ':') {
          j++;
          while (j < block.length && /\s/.test(block[j])) j++;
          if (block[j] === "'" || block[j] === '"' || block[j] === '`') {
            const end = findStringEnd(block, j);
            if (end !== -1) {
              const raw = block.slice(j + 1, end - 1);
              return raw.replace(/\\(.)/g, '$1');
            }
        }
        }
      }
    }
    i++;
  }
  return null;
}

/**
 * Извлекает массив строк для поля `options`. Возвращает массив строк
 * (с раскавычиванием эскейпов) или null.
 */
function extractOptionsArray(block) {
  let i = 0;
  while (i < block.length) {
    if (block.startsWith('options', i)) {
      const beforeOk = i === 0 || /[\s{,;]/.test(block[i - 1]);
      if (beforeOk) {
        let j = i + 'options'.length;
        while (j < block.length && /\s/.test(block[j])) j++;
        if (block[j] === ':') {
          j++;
          while (j < block.length && /\s/.test(block[j])) j++;
          if (block[j] === '[') {
            // Парсим массив строк
            const items = [];
            let k = j + 1;
            while (k < block.length && block[k] !== ']') {
              while (k < block.length && /[\s,]/.test(block[k])) k++;
              if (block[k] === "'" || block[k] === '"' || block[k] === '`') {
                const end = findStringEnd(block, k);
                if (end === -1) break;
                const raw = block.slice(k + 1, end - 1);
                items.push(raw.replace(/\\(.)/g, '$1'));
                k = end;
              } else if (block[k] === ']') {
                break;
              } else {
                k++;
              }
            }
            return items;
          }
        }
      }
    }
    i++;
  }
  return null;
}

// ============================================================================
// Главная процедура применения
// ============================================================================

function applyToTarget(target, parsed, report) {
  const filePath = path.join(ROOT, target.file);
  const backupPath = filePath + '.bak';

  // Создаём .bak один раз (если уже есть — перезаписываем)
  const original = fs.readFileSync(filePath, 'utf-8');
  fs.writeFileSync(backupPath, original, 'utf-8');
  report.backups.push(target.file + '.bak');

  let text = original;
  let modifiedCount = 0;
  let skippedCount = 0;
  const examples = [];

  for (const sectionId of target.sections) {
    const sectionTickets = parsed[String(sectionId)];
    if (!sectionTickets) {
      report.missing.push(`Раздел ${sectionId}: нет в originals-parsed.json`);
      continue;
    }
    for (const orig of sectionTickets) {
      const ticketId = `${sectionId}-${orig.number}`;
      const blockInfo = findTicketBlock(text, ticketId);
      if (!blockInfo) {
        // Билет есть в источнике, но нет в тренажёре — пропускаем.
        report.missingTickets.push(ticketId);
        skippedCount++;
        continue;
      }

      const block = blockInfo.content;
      let newBlock = block;
      let changed = false;
      const changes = [];

      // 1) question — заменяем только если оригинал непустой
      if (orig.question && orig.question.trim() !== '') {
        const cur = extractStringField(block, 'question');
        if (cur === null || !same(cur, orig.question)) {
          newBlock = replaceStringField(newBlock, 'question', orig.question);
          changes.push({
            field: 'question',
            from: cur || '(отсутствует)',
            to: orig.question,
          });
          changed = true;
        }
      }

      // 2) correctOption — заменяем только если оригинал непустой
      if (orig.correctOption && orig.correctOption.trim() !== '') {
        const cur = extractStringField(block, 'correctOption');
        if (cur === null || !same(cur, orig.correctOption)) {
          newBlock = replaceStringField(newBlock, 'correctOption', orig.correctOption);
          changes.push({
            field: 'correctOption',
            from: cur || '(отсутствует)',
            to: orig.correctOption,
          });
          changed = true;
        }
      }

      // 3) options — заменяем если отсутствует или существенно отличается
      if (orig.options && orig.options.length > 0) {
        const cur = extractOptionsArray(block);
        const shouldReplace =
          !cur ||
          cur.length !== orig.options.length ||
          !orig.options.every((o, idx) => same(o, cur[idx]));
        if (shouldReplace) {
          newBlock = replaceOptionsArray(newBlock, orig.options);
          changes.push({
            field: 'options',
            from: cur ? `[${cur.length} шт.]` : '(отсутствует)',
            to: `[${orig.options.length} шт.]`,
          });
          changed = true;
        }
      }

      if (changed) {
        text =
          text.slice(0, blockInfo.start) + newBlock + text.slice(blockInfo.end);
        modifiedCount++;
        if (examples.length < 10) {
          examples.push({ ticketId, changes });
        }
      }
    }
  }

  if (modifiedCount > 0) {
    fs.writeFileSync(filePath, text, 'utf-8');
  } else {
    // Ничего не меняли — удаляем резервную копию (она не нужна).
    fs.unlinkSync(backupPath);
    report.backups = report.backups.filter((b) => b !== target.file + '.bak');
  }

  report.targets.push({
    file: target.file,
    modified: modifiedCount,
    skipped: skippedCount,
    examples,
  });
}

function main() {
  const parsed = JSON.parse(fs.readFileSync(PARSED_PATH, 'utf-8'));
  const report = {
    backups: [],
    targets: [],
    missing: [],
    missingTickets: [],
  };

  for (const target of TARGETS) {
    applyToTarget(target, parsed, report);
  }

  // Печать отчёта
  console.log('============================================================');
  console.log(' apply-originals.mjs — отчёт');
  console.log('============================================================');
  console.log('');
  console.log('Резервные копии:');
  for (const b of report.backups) console.log(`  ✓ ${b}`);
  console.log('');
  console.log('Изменения по файлам:');
  let totalModified = 0;
  for (const t of report.targets) {
    console.log(`  • ${t.file}: изменено ${t.modified} билетов, пропущено ${t.skipped}`);
    totalModified += t.modified;
  }
  console.log('');
  console.log(`Итого изменено: ${totalModified} билетов.`);
  console.log('');

  if (report.missingTickets.length > 0) {
    console.log(`Билеты из источника, отсутствующие в тренажёре (${report.missingTickets.length}):`);
    for (const id of report.missingTickets) console.log(`  — ${id}`);
    console.log('');
  }

  console.log('Примеры изменений (первые 10):');
  console.log('---------------------------------------------');
  for (const ex of report.targets.flatMap((t) => t.examples)) {
    console.log(`  [${ex.ticketId}]`);
    for (const ch of ex.changes) {
      const from = ch.from.length > 80 ? ch.from.slice(0, 80) + '…' : ch.from;
      const to = ch.to.length > 80 ? ch.to.slice(0, 80) + '…' : ch.to;
      console.log(`    ${ch.field}:`);
      console.log(`      было:  ${from}`);
      console.log(`      стало: ${to}`);
    }
  }
  console.log('');
  console.log('✓ Готово.');
}

main();
