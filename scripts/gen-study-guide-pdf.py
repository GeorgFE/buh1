#!/usr/bin/env python3
"""
Генератор PDF-методички 1С:Профессионал — Бухгалтерия 8.

Читает download/study-data.json и собирает многостраничный PDF
на ReportLab с цветовой навигацией тем (16 цветов палитры).
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_JUSTIFY, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm, mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import registerFontFamily
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    KeepTogether,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)
from reportlab.platypus.flowables import HRFlowable

# ──────────────────────────── Paths ────────────────────────────

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_JSON = PROJECT_ROOT / "download" / "study-data.json"
OUT_PDF = PROJECT_ROOT / "download" / "study-guide.pdf"

# ──────────────────────────── Fonts ────────────────────────────

# DejaVu Sans имеет полную кириллицу. Oblique/BoldOblique берём из
# поставки matplotlib (system dejavu не включает Oblique варианты).
_FONT_CANDIDATES = {
    "regular": [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ],
    "bold": [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ],
    "oblique": [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf",
        "/home/z/.venv/lib/python3.12/site-packages/matplotlib/mpl-data/fonts/ttf/DejaVuSans-Oblique.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Italic.ttf",
    ],
    "boldoblique": [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-BoldOblique.ttf",
        "/home/z/.venv/lib/python3.12/site-packages/matplotlib/mpl-data/fonts/ttf/DejaVuSans-BoldOblique.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-BoldItalic.ttf",
    ],
}


def _resolve_font(variant: str) -> str:
    for path in _FONT_CANDIDATES[variant]:
        if os.path.exists(path):
            return path
    raise RuntimeError(f"Font variant {variant!r} not found")


def register_fonts() -> None:
    reg = _resolve_font("regular")
    bold = _resolve_font("bold")
    ital = _resolve_font("oblique")
    bital = _resolve_font("boldoblique")

    pdfmetrics.registerFont(TTFont("DejaVuSans", reg))
    pdfmetrics.registerFont(TTFont("DejaVuSans-Bold", bold))
    pdfmetrics.registerFont(TTFont("DejaVuSans-Oblique", ital))
    pdfmetrics.registerFont(TTFont("DejaVuSans-BoldOblique", bital))
    registerFontFamily(
        "DejaVuSans",
        normal="DejaVuSans",
        bold="DejaVuSans-Bold",
        italic="DejaVuSans-Oblique",
        boldItalic="DejaVuSans-BoldOblique",
    )

    # Алиас для моноширинного (для HEX-кодов и т.п.)
    mono_reg = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
    mono_bold = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
    if os.path.exists(mono_reg):
        pdfmetrics.registerFont(TTFont("DejaVuMono", mono_reg))
    if os.path.exists(mono_bold):
        pdfmetrics.registerFont(TTFont("DejaVuMono-Bold", mono_bold))


# ──────────────────────────── Layout ────────────────────────────

PAGE_W, PAGE_H = A4
MARGIN = 1.8 * cm
CONTENT_W = PAGE_W - 2 * MARGIN  # ≈ 482 pt

# Цвета
COL_TITLE_BG = HexColor("#1e293b")      # slate-800 — фон шапки титула
COL_TITLE_FG = HexColor("#f8fafc")      # slate-50
COL_SUBTITLE_FG = HexColor("#cbd5e1")   # slate-300
COL_BODY = HexColor("#1f2937")          # gray-800 — основной текст
COL_MUTED = HexColor("#64748b")         # slate-500
COL_ACCENT = HexColor("#4f46e5")        # indigo-600 — акцент раздела
COL_RULE = HexColor("#cbd5e1")          # slate-300
COL_BG_GOAL = HexColor("#eff6ff")       # blue-50 — фон цели
COL_BG_BIGIDEA = HexColor("#fef3c7")    # amber-100 — фон главной идеи
COL_BG_STRATEGY = HexColor("#fef3c7")   # amber-100 — фон стратегии
COL_BG_REMEMBER = HexColor("#d1fae5")   # emerald-100 — фон "обязательно запомнить"
COL_BG_ANSWER = HexColor("#ecfdf5")     # emerald-50 — фон ответа
COL_BG_LOGIC = HexColor("#f1f5f9")      # slate-100 — фон логики
COL_BG_MNEMONIC = HexColor("#faf5ff")   # purple-50 — фон мнемоники
COL_BG_TOC = HexColor("#f8fafc")        # slate-50
COL_RED = HexColor("#b91c1c")
COL_GREEN_DARK = HexColor("#047857")
COL_AMBER_DARK = HexColor("#92400e")

# Уровни сложности → цвет
DIFF_COLORS = {
    "Лёгкий": "#16a34a",
    "Средний": "#d97706",
    "Сложный": "#dc2626",
    "Очень сложный": "#7c2d12",
}

# Акценты разделов (используется только для тонкой подсказки в шапке)
SECTION_ACCENT_HEX = {
    1: "#e11d48", 2: "#d97706", 3: "#059669", 4: "#0284c7",
    5: "#7c3aed", 6: "#db2777", 7: "#0d9488", 8: "#ea580c",
    9: "#4f46e5", 10: "#c026d3", 11: "#dc2626", 12: "#65a30d",
    13: "#0891b2", 14: "#475569",
}


# ──────────────────────────── Styles ────────────────────────────

def build_styles() -> dict:
    base = getSampleStyleSheet()
    s = {}

    s["title"] = ParagraphStyle(
        "title",
        parent=base["Normal"],
        fontName="DejaVuSans-Bold",
        fontSize=26,
        leading=32,
        textColor=COL_TITLE_FG,
        alignment=TA_CENTER,
        spaceAfter=6,
    )
    s["subtitle"] = ParagraphStyle(
        "subtitle",
        parent=base["Normal"],
        fontName="DejaVuSans-Oblique",
        fontSize=13,
        leading=18,
        textColor=COL_SUBTITLE_FG,
        alignment=TA_CENTER,
        spaceAfter=4,
    )
    s["title_meta"] = ParagraphStyle(
        "title_meta",
        parent=base["Normal"],
        fontName="DejaVuSans",
        fontSize=10,
        leading=14,
        textColor=COL_SUBTITLE_FG,
        alignment=TA_CENTER,
        spaceAfter=4,
    )
    s["title_section_h"] = ParagraphStyle(
        "title_section_h",
        parent=base["Normal"],
        fontName="DejaVuSans-Bold",
        fontSize=14,
        leading=18,
        textColor=COL_TITLE_FG,
        alignment=TA_CENTER,
        spaceAfter=4,
    )
    s["palette_h"] = ParagraphStyle(
        "palette_h",
        parent=base["Normal"],
        fontName="DejaVuSans-Bold",
        fontSize=13,
        leading=18,
        textColor=COL_BODY,
        spaceBefore=10,
        spaceAfter=6,
    )
    s["intro_p"] = ParagraphStyle(
        "intro_p",
        parent=base["Normal"],
        fontName="DejaVuSans",
        fontSize=10,
        leading=14,
        textColor=COL_BODY,
        alignment=TA_JUSTIFY,
        spaceAfter=4,
    )

    s["section_title"] = ParagraphStyle(
        "section_title",
        parent=base["Normal"],
        fontName="DejaVuSans-Bold",
        fontSize=18,
        leading=22,
        textColor=COL_BODY,
        spaceAfter=2,
    )
    s["section_meta"] = ParagraphStyle(
        "section_meta",
        parent=base["Normal"],
        fontName="DejaVuSans",
        fontSize=9,
        leading=12,
        textColor=COL_MUTED,
        spaceAfter=4,
    )
    s["section_goal"] = ParagraphStyle(
        "section_goal",
        parent=base["Normal"],
        fontName="DejaVuSans-Oblique",
        fontSize=10,
        leading=14,
        textColor=COL_BODY,
        alignment=TA_JUSTIFY,
    )

    s["callout_label"] = ParagraphStyle(
        "callout_label",
        parent=base["Normal"],
        fontName="DejaVuSans-Bold",
        fontSize=10,
        leading=13,
        textColor=COL_AMBER_DARK,
        spaceAfter=2,
    )
    s["callout_text"] = ParagraphStyle(
        "callout_text",
        parent=base["Normal"],
        fontName="DejaVuSans",
        fontSize=9.5,
        leading=13,
        textColor=COL_BODY,
        alignment=TA_JUSTIFY,
    )
    s["strategy_label"] = ParagraphStyle(
        "strategy_label",
        parent=base["Normal"],
        fontName="DejaVuSans-Bold",
        fontSize=10,
        leading=13,
        textColor=COL_AMBER_DARK,
        spaceAfter=2,
    )
    s["remember_label"] = ParagraphStyle(
        "remember_label",
        parent=base["Normal"],
        fontName="DejaVuSans-Bold",
        fontSize=10,
        leading=13,
        textColor=COL_GREEN_DARK,
        spaceAfter=2,
    )
    s["remember_item"] = ParagraphStyle(
        "remember_item",
        parent=base["Normal"],
        fontName="DejaVuSans",
        fontSize=9.5,
        leading=13,
        textColor=COL_BODY,
        leftIndent=10,
        bulletIndent=0,
        spaceAfter=2,
    )

    s["toc_h"] = ParagraphStyle(
        "toc_h",
        parent=base["Normal"],
        fontName="DejaVuSans-Bold",
        fontSize=10,
        leading=13,
        textColor=COL_BODY,
        spaceBefore=6,
        spaceAfter=3,
    )
    s["toc_cell"] = ParagraphStyle(
        "toc_cell",
        parent=base["Normal"],
        fontName="DejaVuSans",
        fontSize=8.5,
        leading=11,
        textColor=COL_BODY,
    )
    s["toc_cell_num"] = ParagraphStyle(
        "toc_cell_num",
        parent=base["Normal"],
        fontName="DejaVuSans-Bold",
        fontSize=8.5,
        leading=11,
        textColor=COL_MUTED,
        alignment=TA_CENTER,
    )
    s["toc_cell_count"] = ParagraphStyle(
        "toc_cell_count",
        parent=base["Normal"],
        fontName="DejaVuSans-Bold",
        fontSize=8.5,
        leading=11,
        textColor=COL_BODY,
        alignment=TA_RIGHT,
    )

    s["topic_h"] = ParagraphStyle(
        "topic_h",
        parent=base["Normal"],
        fontName="DejaVuSans-Bold",
        fontSize=12.5,
        leading=15,
        textColor=COL_BODY,
    )
    s["topic_color_label"] = ParagraphStyle(
        "topic_color_label",
        parent=base["Normal"],
        fontName="DejaVuSans-Oblique",
        fontSize=8.5,
        leading=11,
        textColor=COL_MUTED,
        spaceAfter=2,
    )
    s["topic_desc"] = ParagraphStyle(
        "topic_desc",
        parent=base["Normal"],
        fontName="DejaVuSans-Oblique",
        fontSize=9.5,
        leading=13,
        textColor=COL_BODY,
        alignment=TA_JUSTIFY,
        spaceAfter=3,
    )
    s["bullet_label"] = ParagraphStyle(
        "bullet_label",
        parent=base["Normal"],
        fontName="DejaVuSans-Bold",
        fontSize=9.5,
        leading=12,
        textColor=COL_BODY,
        spaceBefore=3,
        spaceAfter=2,
    )
    s["bullet_item"] = ParagraphStyle(
        "bullet_item",
        parent=base["Normal"],
        fontName="DejaVuSans",
        fontSize=9,
        leading=12,
        textColor=COL_BODY,
        leftIndent=10,
        bulletIndent=0,
        spaceAfter=1,
    )
    s["bullet_item_red"] = ParagraphStyle(
        "bullet_item_red",
        parent=base["Normal"],
        fontName="DejaVuSans",
        fontSize=9,
        leading=12,
        textColor=COL_RED,
        leftIndent=10,
        bulletIndent=0,
        spaceAfter=1,
    )

    s["ticket_q"] = ParagraphStyle(
        "ticket_q",
        parent=base["Normal"],
        fontName="DejaVuSans-Bold",
        fontSize=9,
        leading=12,
        textColor=COL_BODY,
        spaceAfter=2,
    )
    s["ticket_label"] = ParagraphStyle(
        "ticket_label",
        parent=base["Normal"],
        fontName="DejaVuSans-Bold",
        fontSize=8.5,
        leading=11,
        textColor=COL_GREEN_DARK,
        spaceAfter=1,
    )
    s["ticket_answer"] = ParagraphStyle(
        "ticket_answer",
        parent=base["Normal"],
        fontName="DejaVuSans",
        fontSize=9,
        leading=12,
        textColor=COL_BODY,
    )
    s["ticket_logic_label"] = ParagraphStyle(
        "ticket_logic_label",
        parent=base["Normal"],
        fontName="DejaVuSans-Bold",
        fontSize=8.5,
        leading=11,
        textColor=HexColor("#334155"),
        spaceAfter=1,
    )
    s["ticket_logic"] = ParagraphStyle(
        "ticket_logic",
        parent=base["Normal"],
        fontName="DejaVuSans-Oblique",
        fontSize=8.5,
        leading=11,
        textColor=HexColor("#334155"),
    )
    s["ticket_mnemonic_label"] = ParagraphStyle(
        "ticket_mnemonic_label",
        parent=base["Normal"],
        fontName="DejaVuSans-Bold",
        fontSize=8.5,
        leading=11,
        textColor=HexColor("#7c3aed"),
        spaceAfter=1,
    )
    s["ticket_mnemonic"] = ParagraphStyle(
        "ticket_mnemonic",
        parent=base["Normal"],
        fontName="DejaVuSans-Oblique",
        fontSize=8.5,
        leading=11,
        textColor=HexColor("#7c3aed"),
    )

    s["footer"] = ParagraphStyle(
        "footer",
        parent=base["Normal"],
        fontName="DejaVuSans",
        fontSize=8,
        leading=10,
        textColor=COL_MUTED,
        alignment=TA_CENTER,
    )
    return s


# ──────────────────────────── Helpers ────────────────────────────


# Замены эмодзи, которых нет в DejaVuSans, на текстовые эквиваленты.
# Источник данных содержит эмодзи как «картинки» UI-иконок 1С (🔔, 🔍, 🔗, 🕐).
# В PDF они бы рендерились как tofu-квадраты — заменяем на текст в скобках.
EMOJI_SUBSTITUTES: dict[str, str] = {
    "\U0001F514": "[колокол]",   # 🔔
    "\U0001F50D": "[лупа]",      # 🔍
    "\U0001F517": "[ссылка]",    # 🔗
    "\U0001F550": "[часы]",      # 🕐
    "\u2764\ufe0f": "[сердце]",  # ❤️
    "\u2764": "[сердце]",
    "\U0001F510": "[ключ]",      # 🔐
    "\U0001F512": "[замок]",     # 🔒
    "\U0001F4C4": "[документ]",  # 📄
    "\U0001F4C1": "[папка]",     # 📁
    "\U0001F4CA": "[график]",    # 📊
    "\U0001F4CB": "[буфер]",     # 📋
    "\U0001F4DD": "[заметка]",   # 📝
    "\U0001F4DE": "[телефон]",   # 📞
    "\U0001F4E7": "[конверт]",   # 📧
    "\U0001F50E": "[поиск]",     # 🔎
    "\U0001F527": "[ключи]",     # 🔧
    "\U0001F680": "[ракета]",    # 🚀
    "\U0001F389": "[праздник]",  # 🎉
    "\u2705": "[OK]",            # ✅
    "\u274C": "[X]",             # ❌
    "\u26A0\ufe0f": "[!]",       # ⚠️
    "\u26A0": "[!]",
    "\U0001F4A1": "[идея]",      # 💡
    "\U0001F511": "[ключ]",      # 🔑
    "\U0001F449": "[стрелка]",   # 👉
    "\U0001F446": "[палец]",     # 👆
    "\U0001F504": "[цикл]",      # 🔄
    "\u2796": "[-]",             # ➖
    "\u2795": "[+]",             # ➕
    "\u2716\ufe0f": "[x]",       # ✖️
    "\u2716": "[x]",
    "\U0001F3AF": "[мишень]",    # 🎯
    "\U0001F4B0": "[деньги]",    # 💰
    "\U0001F4B5": "[доллар]",    # 💵
    "\U0001F9E0": "[мозг]",      # 🧠
    "\u23F1\ufe0f": "[таймер]",  # ⏱️
    "\u23F1": "[таймер]",
    "\u23F0": "[будильник]",     # ⏰
    "\u231B": "[песочные часы]", # ⌛
    "\uFE0F": "",                # variation selector — drop
}

# Символы, которые DejaVuSans поддерживает — оставляем как есть:
#   ☆ ★ ⚙ ≡ ← → ■ ✓ ✗ · — « » ё … °

# Дополнительно: рискованные range-символы (высокая плоскость).
# Заменяем всё, что точно не входит в cmap DejaVuSans.
_DEJAVU_CMAP = None


def _get_dejavu_cmap():
    global _DEJAVU_CMAP
    if _DEJAVU_CMAP is None:
        try:
            path = _resolve_font("regular")
            f = TTFont("__dejavu_check__", path)
            _DEJAVU_CMAP = f.face.charToGlyph
        except Exception:
            _DEJAVU_CMAP = {}
    return _DEJAVU_CMAP


def sanitize_text(text: str) -> str:
    """Замени эмодзи на текст; оставь только глифы, поддерживаемые DejaVuSans."""
    if text is None:
        return ""
    out = []
    cmap = _get_dejavu_cmap()
    for ch in text:
        if ch in EMOJI_SUBSTITUTES:
            out.append(EMOJI_SUBSTITUTES[ch])
            continue
        code = ord(ch)
        # Суррогаты и high-plane emoji, не входящие в cmap
        if code >= 0x1F000 and code not in cmap:
            # Запасная замена — квадратик в виде ■ с пометкой
            out.append(f"[?{code:x}]")
            continue
        if code >= 0x2600 and code <= 0x27BF and code not in cmap:
            out.append(f"[?{code:x}]")
            continue
        out.append(ch)
    return "".join(out)


def esc(text: str) -> str:
    """XML-escape для Paragraph (ReportLab использует мини-XML).
    Сначала санируем эмодзи, потом эскейпим XML-метасимволы."""
    if text is None:
        return ""
    text = sanitize_text(text)
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def colored_square(hex_color: str, size_pt: int = 10) -> str:
    """Цветной ■-маркер в Paragraph (DejaVu рисует U+25A0)."""
    return f'<font name="DejaVuSans" color="{hex_color}" size="{size_pt + 2}">■</font>'


def callout_box(
    label_text: str,
    body_flowables,
    bg_color: HexColor,
    border_color: HexColor,
    styles: dict,
    label_style_key: str,
) -> Table:
    """Одноцветная плашка-выноска с заголовком и телом."""
    label_p = Paragraph(label_text, styles[label_style_key])
    inner = [label_p]
    if isinstance(body_flowables, list):
        inner.extend(body_flowables)
    else:
        inner.append(body_flowables)

    inner_table = Table([[item] for item in inner], colWidths=[CONTENT_W - 18])
    inner_table.setStyle(
        TableStyle(
            [
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 1),
            ]
        )
    )

    box = Table([[inner_table]], colWidths=[CONTENT_W])
    box.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), bg_color),
                ("BOX", (0, 0), (-1, -1), 0.8, border_color),
                ("LEFTPADDING", (0, 0), (-1, -1), 9),
                ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    return box


# ──────────────────────────── Page furniture ────────────────────────────


def on_page(canvas, doc):
    """Footer с номером страницы и копирайтом."""
    canvas.saveState()
    canvas.setFont("DejaVuSans", 8)
    canvas.setFillColor(COL_MUTED)
    page_num = canvas.getPageNumber()
    text_left = "1С:Профессионал · Бухгалтерия 8 — Методичка"
    text_right = f"стр. {page_num}"
    canvas.drawString(MARGIN, 1.0 * cm, text_left)
    canvas.drawRightString(PAGE_W - MARGIN, 1.0 * cm, text_right)
    canvas.setStrokeColor(COL_RULE)
    canvas.setLineWidth(0.4)
    canvas.line(MARGIN, 1.3 * cm, PAGE_W - MARGIN, 1.3 * cm)
    canvas.restoreState()


def on_title_page(canvas, doc):
    """Декор шапки титульной страницы."""
    canvas.saveState()
    # Верхняя цветная полоса
    canvas.setFillColor(COL_TITLE_BG)
    canvas.rect(0, PAGE_H - 5.5 * cm, PAGE_W, 5.5 * cm, fill=1, stroke=0)
    # Тонкая акцентная полоса
    canvas.setFillColor(COL_ACCENT)
    canvas.rect(0, PAGE_H - 5.7 * cm, PAGE_W, 0.2 * cm, fill=1, stroke=0)
    canvas.restoreState()


# ──────────────────────────── Builders ────────────────────────────


def build_title_page(data: dict, styles: dict) -> list:
    flow = []
    flow.append(Spacer(1, 0.6 * cm))
    flow.append(Paragraph("Методичка", styles["title"]))
    flow.append(Paragraph("1С:Профессионал — Бухгалтерия 8", styles["title"]))
    flow.append(Spacer(1, 0.3 * cm))
    flow.append(
        Paragraph(
            "Подробный справочник по 14 разделам с цветовой навигацией",
            styles["subtitle"],
        )
    )
    flow.append(Spacer(1, 0.3 * cm))

    meta_lines = [
        f"Разделов: <b>{len(data['sections'])}</b>",
        f"Тем в учебнике: <b>{sum(len(s['topics']) for s in data['sections'])}</b>",
        f"Цветов-подсказок: <b>{len(data['palette'])}</b>",
    ]
    flow.append(Paragraph(" · ".join(meta_lines), styles["title_meta"]))
    flow.append(Spacer(1, 0.5 * cm))

    intro = (
        "Эта методичка — компактный путеводитель по экзамену «1С:Профессионал — "
        "Бухгалтерия 8». 14 разделов, каждая тема помечена цветом из палитры "
        "из 16 цветов. В тренажёре вопрос помечается тем же цветом-бейджем — "
        "найди в методичке тему нужного цвета и прочитай теорию и ответ."
    )
    flow.append(Paragraph(intro, styles["intro_p"]))
    flow.append(Spacer(1, 0.3 * cm))

    howto = (
        "<b>Как пользоваться:</b><br/>"
        "1. В тренажёре видишь вопрос с цветным бейджем (например, "
        "<font color='#0891b2'><b>■ Голубой</b></font>).<br/>"
        "2. Открываешь методичку, находишь раздел с темой того же цвета.<br/>"
        "3. Читаешь «Ключевые тезисы», «Частые ошибки» и прямой ответ на билет "
        "в блоке «Вопросы по теме»."
    )
    flow.append(Paragraph(howto, styles["intro_p"]))
    flow.append(Spacer(1, 0.4 * cm))

    flow.append(Paragraph("Палитра цветов-подсказок", styles["palette_h"]))
    flow.append(build_palette_legend(data["palette"], styles))
    flow.append(Spacer(1, 0.4 * cm))

    flow.append(Paragraph("Содержание", styles["palette_h"]))
    flow.append(build_toc_global(data["sections"], styles))

    flow.append(PageBreak())
    return flow


def build_palette_legend(palette: list, styles: dict) -> Table:
    """Таблица 16 цветов: квадрат, id, русское название, hex."""
    header = [
        Paragraph("<b>Цвет</b>", styles["toc_cell"]),
        Paragraph("<b>Название</b>", styles["toc_cell"]),
        Paragraph("<b>ID</b>", styles["toc_cell"]),
        Paragraph("<b>HEX</b>", styles["toc_cell"]),
    ]
    rows = [header]
    for c in palette:
        sq = Paragraph(
            f'<font color="{c["hex"]}" size="14">■</font>',
            styles["toc_cell"],
        )
        name = Paragraph(c["name"], styles["toc_cell"])
        cid = Paragraph(c["id"], styles["toc_cell"])
        hexv = Paragraph(
            f'<font name="DejaVuMono">{c["hex"]}</font>',
            styles["toc_cell"],
        )
        rows.append([sq, name, cid, hexv])

    col_w = [0.10 * CONTENT_W, 0.45 * CONTENT_W, 0.25 * CONTENT_W, 0.20 * CONTENT_W]
    t = Table(rows, colWidths=col_w, repeatRows=1)
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), HexColor("#e2e8f0")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, COL_BG_TOC]),
                ("LINEBELOW", (0, 0), (-1, 0), 0.6, HexColor("#94a3b8")),
                ("LINEBELOW", (0, 1), (-1, -2), 0.2, COL_RULE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    return t


def build_toc_global(sections: list, styles: dict) -> Table:
    """Глобальное оглавление: раздел → число тем / билетов."""
    header = [
        Paragraph("<b>№</b>", styles["toc_cell_num"]),
        Paragraph("<b>Раздел</b>", styles["toc_cell"]),
        Paragraph("<b>Тем</b>", styles["toc_cell_num"]),
        Paragraph("<b>Билетов</b>", styles["toc_cell_count"]),
    ]
    rows = [header]
    for s in sections:
        rows.append(
            [
                Paragraph(str(s["sectionId"]), styles["toc_cell_num"]),
                Paragraph(esc(s["title"]), styles["toc_cell"]),
                Paragraph(str(len(s["topics"])), styles["toc_cell_num"]),
                Paragraph(str(s["totalTicketsInTutorial"]), styles["toc_cell_count"]),
            ]
        )

    col_w = [0.08 * CONTENT_W, 0.62 * CONTENT_W, 0.12 * CONTENT_W, 0.18 * CONTENT_W]
    t = Table(rows, colWidths=col_w, repeatRows=1)
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), HexColor("#e2e8f0")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, COL_BG_TOC]),
                ("LINEBELOW", (0, 0), (-1, 0), 0.6, HexColor("#94a3b8")),
                ("LINEBELOW", (0, 1), (-1, -2), 0.2, COL_RULE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    return t


def build_section_topic_toc(section: dict, styles: dict) -> Table:
    """Внутреннее оглавление тем раздела с цветными квадратами."""
    header = [
        Paragraph("<b>Цвет</b>", styles["toc_cell"]),
        Paragraph("<b>№</b>", styles["toc_cell_num"]),
        Paragraph("<b>Тема</b>", styles["toc_cell"]),
        Paragraph("<b>Билетов</b>", styles["toc_cell_count"]),
    ]
    rows = [header]
    for tp in section["topics"]:
        rows.append(
            [
                Paragraph(
                    f'<font color="{tp["color"]["hex"]}" size="12">■</font>',
                    styles["toc_cell"],
                ),
                Paragraph(str(tp["idx"] + 1), styles["toc_cell_num"]),
                Paragraph(esc(tp["title"]), styles["toc_cell"]),
                Paragraph(str(tp["ticketCount"]), styles["toc_cell_count"]),
            ]
        )

    col_w = [0.10 * CONTENT_W, 0.07 * CONTENT_W, 0.65 * CONTENT_W, 0.18 * CONTENT_W]
    t = Table(rows, colWidths=col_w, repeatRows=1)
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), HexColor("#e2e8f0")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, COL_BG_TOC]),
                ("LINEBELOW", (0, 0), (-1, 0), 0.6, HexColor("#94a3b8")),
                ("LINEBELOW", (0, 1), (-1, -2), 0.2, COL_RULE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 2.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
            ]
        )
    )
    return t


def build_topic_heading(topic: dict, styles: dict) -> Table:
    """Цветная шапка темы: левая цветная полоса + номер и заголовок."""
    hex_color = topic["color"]["hex"]
    head_text = (
        f'<font color="{hex_color}">■</font> '
        f'<font color="{hex_color}"><b>{topic["idx"] + 1}.</b></font> '
        f'{esc(topic["title"])}'
    )
    head_para = Paragraph(head_text, styles["topic_h"])
    color_label = Paragraph(
        f'Цвет подсказки: <font color="{hex_color}"><b>{esc(topic["color"]["name"])}</b></font> '
        f'(<font name="DejaVuMono">{hex_color}</font>, id={esc(topic["color"]["id"])})',
        styles["topic_color_label"],
    )

    inner = Table(
        [[head_para], [color_label]],
        colWidths=[CONTENT_W - 14],
    )
    inner.setStyle(
        TableStyle(
            [
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
            ]
        )
    )

    box = Table([[inner]], colWidths=[CONTENT_W])
    box.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, 0), HexColor("#f8fafc")),
                ("LINEBEFORE", (0, 0), (0, -1), 4, HexColor(hex_color)),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    return box


def build_ticket_block(ticket: dict, styles: dict) -> list:
    """Блок одного билета: вопрос, ответ, логика, мнемоника."""
    q_text = f'<font color="#64748b"><b>Билет {esc(ticket["id"])}.</b></font> {esc(ticket["question"])}'
    flow = [Paragraph(q_text, styles["ticket_q"])]

    answer_text = ticket.get("correctOption") or ticket.get("answer") or "—"
    answer_flow = [
        Paragraph("Ответ:", styles["ticket_label"]),
        Paragraph(esc(answer_text), styles["ticket_answer"]),
    ]
    answer_table = Table(
        [[item] for item in answer_flow],
        colWidths=[CONTENT_W - 28],
    )
    answer_table.setStyle(
        TableStyle(
            [
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 1),
            ]
        )
    )
    answer_wrap = Table([[answer_table]], colWidths=[CONTENT_W - 14])
    answer_wrap.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), COL_BG_ANSWER),
                ("LINEBEFORE", (0, 0), (0, -1), 2, COL_GREEN_DARK),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    flow.append(answer_wrap)

    if ticket.get("logic"):
        logic_table = Table(
            [
                [Paragraph("Логика:", styles["ticket_logic_label"])],
                [Paragraph(esc(ticket["logic"]), styles["ticket_logic"])],
            ],
            colWidths=[CONTENT_W - 28],
        )
        logic_table.setStyle(
            TableStyle(
                [
                    ("LEFTPADDING", (0, 0), (-1, -1), 0),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                    ("TOPPADDING", (0, 0), (-1, -1), 0),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                ]
            )
        )
        logic_wrap = Table([[logic_table]], colWidths=[CONTENT_W - 14])
        logic_wrap.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), COL_BG_LOGIC),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        flow.append(logic_wrap)

    if ticket.get("mnemonic"):
        mnem_table = Table(
            [
                [Paragraph("Мнемоника:", styles["ticket_mnemonic_label"])],
                [Paragraph(esc(ticket["mnemonic"]), styles["ticket_mnemonic"])],
            ],
            colWidths=[CONTENT_W - 28],
        )
        mnem_table.setStyle(
            TableStyle(
                [
                    ("LEFTPADDING", (0, 0), (-1, -1), 0),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                    ("TOPPADDING", (0, 0), (-1, -1), 0),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                ]
            )
        )
        mnem_wrap = Table([[mnem_table]], colWidths=[CONTENT_W - 14])
        mnem_wrap.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), COL_BG_MNEMONIC),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        flow.append(mnem_wrap)

    flow.append(Spacer(1, 4))
    return flow


def build_topic(topic: dict, styles: dict) -> list:
    """Полный блок темы: шапка, описание, ключевые тезисы, ошибки, билеты."""
    flow: list = []

    flow.append(build_topic_heading(topic, styles))
    flow.append(Spacer(1, 3))

    if topic.get("description"):
        flow.append(Paragraph(esc(topic["description"]), styles["topic_desc"]))

    if topic.get("keyPoints"):
        flow.append(Paragraph("Ключевые тезисы", styles["bullet_label"]))
        for kp in topic["keyPoints"]:
            flow.append(
                Paragraph(
                    f'<font color="#059669"><b>✓</b></font> {esc(kp)}',
                    styles["bullet_item"],
                    bulletText=None,
                )
            )

    if topic.get("commonMistakes"):
        flow.append(Paragraph("Частые ошибки", styles["bullet_label"]))
        for cm in topic["commonMistakes"]:
            flow.append(
                Paragraph(
                    f'<font color="#dc2626"><b>✗</b></font> {esc(cm)}',
                    styles["bullet_item_red"],
                )
            )

    if topic.get("tickets"):
        flow.append(
            Paragraph(
                f'Вопросы по теме ({len(topic["tickets"])})',
                styles["bullet_label"],
            )
        )
        for tk in topic["tickets"]:
            flow.extend(build_ticket_block(tk, styles))

    flow.append(Spacer(1, 6))
    return flow


def build_section(section: dict, styles: dict) -> list:
    """Полный раздел: шапка, цель, главная идея, оглавление, темы, стратегия."""
    flow: list = []
    sid = section["sectionId"]
    accent_hex = SECTION_ACCENT_HEX.get(sid, "#475569")

    # Шапка раздела
    title_html = (
        f'<font color="{accent_hex}"><b>Раздел {sid}.</b></font> '
        f'{esc(section["title"])}'
    )
    title_p = Paragraph(title_html, styles["section_title"])

    diff_hex = DIFF_COLORS.get(section["difficulty"], "#475569")
    meta_html = (
        f'<font color="{diff_hex}"><b>{esc(section["difficulty"])}</b></font>'
        f' · Время: {esc(section["totalTime"])}'
        f' · Тем: {len(section["topics"])}'
        f' · Билетов в учебнике: {section["totalTicketsInTutorial"]}'
        f' · Всего в разделе: {section["totalTicketsInSection"]}'
    )
    meta_p = Paragraph(meta_html, styles["section_meta"])

    header_inner = Table(
        [[title_p], [meta_p]],
        colWidths=[CONTENT_W - 14],
    )
    header_inner.setStyle(
        TableStyle(
            [
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
            ]
        )
    )
    header_box = Table([[header_inner]], colWidths=[CONTENT_W])
    header_box.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), HexColor("#f8fafc")),
                ("LINEBEFORE", (0, 0), (0, -1), 4, HexColor(accent_hex)),
                ("LINEBELOW", (0, -1), (-1, -1), 0.4, COL_RULE),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    flow.append(header_box)
    flow.append(Spacer(1, 4))

    # Цель
    if section.get("goal"):
        goal_flow = [Paragraph(esc(section["goal"]), styles["section_goal"])]
        goal_box = callout_box(
            "Цель раздела",
            goal_flow,
            COL_BG_GOAL,
            HexColor("#3b82f6"),
            styles,
            "callout_label",
        )
        flow.append(goal_box)
        flow.append(Spacer(1, 4))

    # Главная идея
    if section.get("bigIdea"):
        big_flow = [Paragraph(esc(section["bigIdea"]), styles["callout_text"])]
        big_box = callout_box(
            "Главная идея",
            big_flow,
            COL_BG_BIGIDEA,
            HexColor("#d97706"),
            styles,
            "callout_label",
        )
        flow.append(big_box)
        flow.append(Spacer(1, 6))

    # Оглавление тем
    flow.append(Paragraph("Темы раздела", styles["toc_h"]))
    flow.append(build_section_topic_toc(section, styles))
    flow.append(Spacer(1, 6))

    # Темы
    for tp in section["topics"]:
        # KeepTogether для темы с малым числом билетов
        topic_flow = build_topic(tp, styles)
        # Не объединяем всё в KeepTogether, тема может быть длинной.
        # Но первые 3 элемента (heading + desc + первый пункт) держим вместе.
        try:
            head_block = KeepTogether(topic_flow[:3])
            flow.append(head_block)
            flow.extend(topic_flow[3:])
        except Exception:
            flow.extend(topic_flow)

    # Стратегия по разделу
    if section.get("examStrategy"):
        strat_flow = [
            Paragraph(esc(section["examStrategy"]), styles["callout_text"])
        ]
        strat_box = callout_box(
            "Стратегия по разделу",
            strat_flow,
            COL_BG_STRATEGY,
            HexColor("#d97706"),
            styles,
            "strategy_label",
        )
        flow.append(Spacer(1, 6))
        flow.append(strat_box)

    # Обязательно запомнить
    if section.get("mustRemember"):
        remember_label_p = Paragraph(
            "Обязательно запомнить", styles["remember_label"]
        )
        items = [
            Paragraph(
                f'<font color="#059669"><b>✓</b></font> {esc(m)}',
                styles["remember_item"],
            )
            for m in section["mustRemember"]
        ]
        body_inner = Table(
            [[item] for item in items],
            colWidths=[CONTENT_W - 18],
        )
        body_inner.setStyle(
            TableStyle(
                [
                    ("LEFTPADDING", (0, 0), (-1, -1), 0),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                    ("TOPPADDING", (0, 0), (-1, -1), 0),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 1),
                ]
            )
        )

        remember_inner = Table(
            [[remember_label_p], [body_inner]],
            colWidths=[CONTENT_W - 18],
        )
        remember_inner.setStyle(
            TableStyle(
                [
                    ("LEFTPADDING", (0, 0), (-1, -1), 0),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                    ("TOPPADDING", (0, 0), (-1, -1), 0),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 1),
                ]
            )
        )
        remember_box = Table([[remember_inner]], colWidths=[CONTENT_W])
        remember_box.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), COL_BG_REMEMBER),
                    ("BOX", (0, 0), (-1, -1), 0.8, HexColor("#059669")),
                    ("LEFTPADDING", (0, 0), (-1, -1), 9),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                    ("TOPPADDING", (0, 0), (-1, -1), 6),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        flow.append(Spacer(1, 6))
        flow.append(remember_box)

    flow.append(PageBreak())
    return flow


# ──────────────────────────── Main ────────────────────────────


def build_pdf(data: dict, out_path: Path) -> None:
    register_fonts()
    styles = build_styles()

    doc = BaseDocTemplate(
        str(out_path),
        pagesize=A4,
        leftMargin=MARGIN,
        rightMargin=MARGIN,
        topMargin=MARGIN,
        bottomMargin=1.6 * cm,
        title="Методичка 1С:Профессионал — Бухгалтерия 8",
        author="Z.ai",
        subject="Подробный справочник по 14 разделам с цветовой навигацией",
        creator="Z.ai · ReportLab",
    )

    frame = Frame(
        MARGIN,
        1.6 * cm,
        CONTENT_W,
        PAGE_H - MARGIN - 1.6 * cm,
        leftPadding=0,
        rightPadding=0,
        topPadding=0,
        bottomPadding=0,
        showBoundary=0,
    )

    title_template = PageTemplate(
        id="title",
        frames=[frame],
        onPage=on_title_page,
    )
    body_template = PageTemplate(
        id="body",
        frames=[frame],
        onPage=on_page,
    )
    doc.addPageTemplates([title_template, body_template])

    flow: list = []
    flow.extend(build_title_page(data, styles))
    # Переключаемся на обычный шаблон с футером
    from reportlab.platypus.doctemplate import NextPageTemplate

    flow.insert(len(flow) - 1, NextPageTemplate("body"))

    for section in data["sections"]:
        flow.extend(build_section(section, styles))

    doc.build(flow)


def main() -> int:
    if not DATA_JSON.exists():
        print(f"ERROR: {DATA_JSON} not found. Run export-study-data.ts first.")
        return 1
    with DATA_JSON.open("r", encoding="utf-8") as f:
        data = json.load(f)

    OUT_PDF.parent.mkdir(parents=True, exist_ok=True)
    build_pdf(data, OUT_PDF)

    size_kb = OUT_PDF.stat().st_size / 1024
    print(f"✓ Wrote {OUT_PDF} ({size_kb:.1f} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
