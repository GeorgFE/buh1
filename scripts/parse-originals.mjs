#!/usr/bin/env node
/**
 * parse-originals.mjs
 *
 * Парсер оригинальных формулировок билетов 1С:Профессионал.
 * Читает исходные файлы из upload/ и сохраняет результат в
 * scripts/originals-parsed.json.
 *
 * Поддерживаемые форматы:
 *   A1 — `**Билет №N: <текст вопроса>**`           (раздел 5)
 *   A2 — `**Билет №N:** <текст вопроса>`           (разделы 7, 8, 9, 10–14)
 *   B  — `## Вопрос N из M\n<текст вопроса>`       (разделы 1–4)
 *   C  — `**Билет №N:** <правильный ответ> [Правильный]\n*Другие варианты:* opt1 / opt2 / ...`
 *        (раздел 6 — в источнике НЕТ текста вопроса, только правильный
 *         ответ и список других вариантов)
 *
 * Запуск:
 *   bun scripts/parse-originals.mjs
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = '/home/z/my-project';
const OUT = path.join(ROOT, 'scripts/originals-parsed.json');

// Карточка источника: путь → (sectionId, format)
const SOURCES = [
  // Формат A1 — раздел 5
  { file: 'upload/new-answers/section-5-full.txt', sectionId: 5, format: 'A' },
  // Формат A2 — разделы 7, 8, 9, 10, 11, 12, 13, 14
  { file: 'upload/new-answers/section-8-full.txt', sectionId: 8, format: 'A' },
  { file: 'upload/new-answers/section-10-full.txt', sectionId: 10, format: 'A' },
  { file: 'upload/new-answers/section-11-full.txt', sectionId: 11, format: 'A' },
  { file: 'upload/new-answers/section-12-full.txt', sectionId: 12, format: 'A' },
  { file: 'upload/new-answers/section-13-full.txt', sectionId: 13, format: 'A' },
  { file: 'upload/new-answers/section-14-full.txt', sectionId: 14, format: 'A' },
  { file: 'upload/new-answers/section-10-14.txt', sectionId: 9, format: 'A' }, // только раздел 9
  { file: 'upload/Pasted Content_1783541728092.txt', sectionId: 7, format: 'A' },
  // Формат C — раздел 6 (нет текста вопроса в источнике)
  { file: 'upload/Pasted Content_1783541592002.txt', sectionId: 6, format: 'C' },
  // Формат B — разделы 1-4
  { file: 'upload/new-answers-v2/section-1-full.txt', sectionId: 1, format: 'B' },
  { file: 'upload/new-answers-v2/section-2-full.txt', sectionId: 2, format: 'B' },
  { file: 'upload/new-answers-v2/section-3-full.txt', sectionId: 3, format: 'B' },
  { file: 'upload/new-answers-v2/section-4-full.txt', sectionId: 4, format: 'B' },
];

// Ожидаемое количество билетов по разделам (для статистики/контроля).
const EXPECTED = {
  1: 40, 2: 28, 3: 30, 4: 119, 5: 41, 6: 73, 7: 83, 8: 44,
  9: 87, 10: 48, 11: 60, 12: 58, 13: 50, 14: 20,
};

/**
 * Очистка текста от markdown-маркеров:
 *  - `[Правильный]`
 *  - `✅` (с опциональным пробелом)
 *  - `**` (bold)
 *  - `*` (italic — все оставшиеся одиночные звёздочки)
 *  - ведущие номера `1.`, `2.` и т.д.
 *  - ведущие дефисы `- ` или `* `
 */
function clean(s) {
  let r = s;
  r = r.replace(/\[Правильный\]/g, '');
  r = r.replace(/✅\s*/g, '');
  r = r.replace(/\*\*/g, '');   // bold
  r = r.replace(/\*/g, '');     // italic (остальные)
  r = r.replace(/^\s*\d+\.\s*/, ''); // ведущий "1. "
  r = r.replace(/^\s*-\s+/, '');     // ведущий "- "
  r = r.replace(/^\s*\\\*\s+/, '');  // ведущий "* " (экранированный)
  // trim trailing whitespace and final period? — нет, точку оставляем как в оригинале.
  return r.trim();
}

/**
 * Считаем, что строка является началом опции:
 *   `1. ...`, `2. ...`, `- ...`, `* ...`, `✅ ...`
 */
function isOptionLine(line) {
  return /^\s*\d+\.\s+/.test(line)
      || /^\s*-\s+/.test(line)
      || /^\s*✅\s+/.test(line)
      || /^\s*\*\s+/.test(line);
}

/**
 * Заголовок билета в формате A (A1 или A2)?
 *   A1: `**Билет №N: вопрос**`         (вся строка обёрнута в **)
 *   A2: `**Билет №N:** вопрос`         (после : сразу **, потом текст вопроса)
 *   C:  `**Билет №N:** ответ [Правильный]`  (текст после ** содержит [Правильный])
 *
 * Возвращает { num, rest, kind } где kind ∈ {'A1','A2','C'}, или null.
 */
function matchTicketA(line) {
  // A1: **Билет №N: question** (закрывающие ** в конце строки)
  let m = line.match(/^\*\*Билет\s*№\s*(\d+)\s*:\s+(.+?)\*\*\s*$/);
  if (m) {
    return { num: parseInt(m[1], 10), rest: m[2], kind: 'A1' };
  }
  // A2 или C: **Билет №N:** rest
  m = line.match(/^\*\*Билет\s*№\s*(\d+)\s*:\*\*\s*(.+)$/);
  if (m) {
    const rest = m[2];
    if (/\[Правильный\]/.test(rest)) {
      return { num: parseInt(m[1], 10), rest, kind: 'C' };
    }
    return { num: parseInt(m[1], 10), rest, kind: 'A2' };
  }
  return null;
}

function matchTicketB(line) {
  const m = line.match(/^##\s*Вопрос\s+(\d+)\s+из\s+\d+/i);
  if (m) return { num: parseInt(m[1], 10) };
  return null;
}

/**
 * Парсинг опций для формата A (строки, начинающиеся с `1.`, `2.`, ... или `* `, или `✅ `).
 * Возвращает { options, correctOption, nextI }.
 *
 * Поддерживает вопросы, разбитые на 2 строки: если после заголовка идёт
 * строка, не являющаяся опцией и не являющаяся пустой, считаем её
 * продолжением вопроса.
 */
function parseOptionsA(lines, startI, questionSoFar) {
  const options = [];
  let correctOption = '';
  let i = startI;
  let questionContinuation = '';

  // Сначала проверим, нет ли продолжения вопроса (строка не пустая и не опция).
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') break;
    if (isOptionLine(line)) break;
    if (matchTicketA(line)) break;
    if (matchTicketB(line)) break;
    // Продолжение вопроса
    questionContinuation = (questionContinuation ? questionContinuation + ' ' : '') + line.trim();
    i++;
  }

  // Теперь парсим опции.
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') {
      // Пустая строка — конец блока опций (если уже что-то собрали).
      if (options.length > 0) { i++; break; }
      i++;
      continue;
    }
    if (matchTicketA(line) || matchTicketB(line)) break;
    if (!isOptionLine(line)) {
      // Если уже что-то собрали — это может быть заголовок следующего блока
      // без пустой строки-разделителя. Прерываемся.
      if (options.length > 0) break;
      // Иначе пропускаем «мусорную» строку.
      i++;
      continue;
    }
    const cleaned = clean(line);
    if (!cleaned) { i++; continue; }
    if (/\[Правильный\]/.test(line) || /✅/.test(line)) {
      correctOption = cleaned;
    }
    options.push(cleaned);
    i++;
  }

  return { options, correctOption, nextI: i, questionContinuation };
}

/**
 * Парсинг для формата C (раздел 6).
 * correctOption уже известен — на той же строке, что и `**Билет №N:**`.
 * На следующей строке — `*Другие варианты:* opt1 / opt2 / ...`.
 * Если её нет — формируем массив из одного правильного ответа.
 */
function parseFormatC(lines, startI, correctOption) {
  let i = startI;
  let otherOptions = [];
  while (i < lines.length) {
    const line = lines[i];
    if (matchTicketA(line)) break;
    if (matchTicketB(line)) break;
    const m = line.match(/^\*Другие варианты:\*\s*(.+)$/);
    if (m) {
      const rest = m[1].trim();
      otherOptions = rest.split(/\s+\/\s+/).map((s) => clean(s)).filter(Boolean);
      i++;
      break;
    }
    if (line.trim() === '') {
      i++;
      continue;
    }
    // Если строка не «Другие варианты» и не пустая, и не заголовок —
    // скорее всего, это уже следующий блок без пустой строки.
    break;
  }
  // Формируем options: [correctOption, ...otherOptions]
  const options = [correctOption, ...otherOptions];
  return { options, correctOption, nextI: i };
}

/**
 * Парсинг для формата B (## Вопрос N из M).
 * Вопрос — следующая непустая строка после заголовка.
 * Опции — последующие строки `- opt` (или `✅ opt`).
 */
function parseFormatB(lines, headerI) {
  let i = headerI + 1;
  // Пропускаем пустые
  while (i < lines.length && lines[i].trim() === '') i++;
  // Вопрос — первая непустая строка
  let question = '';
  if (i < lines.length) {
    question = clean(lines[i]);
    i++;
  }
  // Пропускаем пустые
  while (i < lines.length && lines[i].trim() === '') i++;
  // Опции
  const options = [];
  let correctOption = '';
  while (i < lines.length) {
    const line = lines[i];
    if (matchTicketB(line)) break;
    if (matchTicketA(line)) break;
    if (line.trim() === '') break;
    if (!isOptionLine(line)) {
      // Продолжение вопроса? или мусор?
      // Если уже есть опции — пропускаем. Если опций ещё нет — добавляем к вопросу.
      if (options.length === 0) {
        question = (question + ' ' + line.trim()).trim();
        i++;
        continue;
      }
      break;
    }
    const cleaned = clean(line);
    if (!cleaned) { i++; continue; }
    if (/✅/.test(line)) {
      correctOption = cleaned;
    }
    options.push(cleaned);
    i++;
  }
  return { question, options, correctOption, nextI: i };
}

function parseSource(src) {
  const filePath = path.join(ROOT, src.file);
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split(/\r?\n/);
  const tickets = [];
  let i = 0;
  // Для section-10-14.txt: пропускать всё, пока не найдём заголовок раздела 9.
  // Внутри файла могут быть и другие разделы, но нас интересует только 9.
  let skipUntilSection9Header = src.sectionId === 9 && src.file.includes('section-10-14');

  while (i < lines.length) {
    const line = lines[i];

    if (skipUntilSection9Header) {
      // Ждём строку вида `### 📋 Раздел 9:...`
      if (/Раздел\s*9/i.test(line) && /^\s*###/.test(line)) {
        skipUntilSection9Header = false;
      }
      i++;
      continue;
    }

    const a = matchTicketA(line);
    if (a && (src.format === 'A' || src.format === 'C')) {
      if (a.kind === 'C') {
        // Формат C — нет вопроса
        const correctOption = clean(a.rest);
        const { options, nextI } = parseFormatC(lines, i + 1, correctOption);
        tickets.push({
          number: a.num,
          question: '',
          options,
          correctOption,
        });
        i = nextI;
        continue;
      } else {
        // Формат A1 или A2 — есть вопрос
        const initialQuestion = clean(a.rest);
        const { options, correctOption, nextI, questionContinuation } =
          parseOptionsA(lines, i + 1, initialQuestion);
        const question = questionContinuation
          ? `${initialQuestion} ${questionContinuation}`.trim()
          : initialQuestion;
        tickets.push({ number: a.num, question, options, correctOption });
        i = nextI;
        continue;
      }
    }

    const b = matchTicketB(line);
    if (b && src.format === 'B') {
      const { question, options, correctOption, nextI } = parseFormatB(lines, i);
      tickets.push({ number: b.num, question, options, correctOption });
      i = nextI;
      continue;
    }

    i++;
  }

  return tickets;
}

function main() {
  const result = {};
  const stats = {};

  for (const src of SOURCES) {
    const tickets = parseSource(src);
    // Сортируем по номеру
    tickets.sort((a, b) => a.number - b.number);
    // Дедупликация (если есть дубли — берём первый)
    const seen = new Set();
    const deduped = [];
    for (const t of tickets) {
      if (seen.has(t.number)) continue;
      seen.add(t.number);
      deduped.push(t);
    }
    result[String(src.sectionId)] = deduped;
    stats[src.sectionId] = {
      file: src.file,
      format: src.format,
      parsed: deduped.length,
      expected: EXPECTED[src.sectionId] || 0,
    };
  }

  fs.writeFileSync(OUT, JSON.stringify(result, null, 2) + '\n', 'utf-8');

  console.log('✓ Парсер завершён.');
  console.log(`✓ Выходной файл: ${path.relative(ROOT, OUT)}`);
  console.log('');
  console.log('Статистика по разделам:');
  console.log('=============================================');
  console.log('Раздел | Формат | Найдено | Ожидается | OK?');
  console.log('---------------------------------------------');
  let totalParsed = 0;
  let totalExpected = 0;
  for (const sid of Object.keys(stats).map(Number).sort((a, b) => a - b)) {
    const s = stats[sid];
    const ok = s.parsed === s.expected ? '✓' : `✗ (разница ${s.parsed - s.expected})`;
    console.log(
      `  ${String(sid).padStart(2)}   |   ${s.format}    |  ${String(s.parsed).padStart(3)}   |   ${String(s.expected).padStart(3)}    | ${ok}`,
    );
    totalParsed += s.parsed;
    totalExpected += s.expected;
  }
  console.log('---------------------------------------------');
  console.log(
    `ИТОГО: ${totalParsed} билетов (ожидалось ${totalExpected}). Совпадение: ${
      totalParsed === totalExpected ? '✓' : '✗'
    }`,
  );
}

main();
