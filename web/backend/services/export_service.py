"""
Word 导出服务 — 复用 export_docx.py 的逻辑
"""
import re
from pathlib import Path
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn, nsdecls
from docx.oxml import parse_xml


def setup_styles(doc):
    style = doc.styles['Normal']
    font = style.font
    font.name = '宋体'
    font.size = Pt(12)
    style.element.rPr.rFonts.set(qn('w:eastAsia'), '宋体')
    style.paragraph_format.line_spacing = 1.5
    style.paragraph_format.space_after = Pt(6)

    for name, fname, size, bold in [
        ('Heading 1', '黑体', 22, True),
        ('Heading 2', '黑体', 16, True),
        ('Heading 3', '黑体', 14, True),
        ('Heading 4', '宋体', 12, True),
    ]:
        s = doc.styles[name]
        s.font.name = fname
        s.font.size = Pt(size)
        s.font.bold = bold
        s.font.color.rgb = RGBColor(0, 0, 0)
        s.element.rPr.rFonts.set(qn('w:eastAsia'), fname)


def add_formatted_paragraph(doc, text, style=None):
    p = doc.add_paragraph(style=style)
    parts = re.split(r'(\*\*.+?\*\*|`.+?`)', text)
    for part in parts:
        if part.startswith('**') and part.endswith('**'):
            run = p.add_run(part[2:-2])
            run.bold = True
        elif part.startswith('`') and part.endswith('`'):
            run = p.add_run(part[1:-1])
            run.font.name = 'Consolas'
            run.font.size = Pt(10)
        else:
            run = p.add_run(part)
        run.font.name = '宋体'
        run.element.rPr.rFonts.set(qn('w:eastAsia'), '宋体')
    return p


def markdown_to_docx(md_text: str, output_path: Path):
    doc = Document()
    section = doc.sections[0]
    section.page_width = Cm(21)
    section.page_height = Cm(29.7)
    section.top_margin = Cm(2.54)
    section.bottom_margin = Cm(2.54)
    section.left_margin = Cm(3.17)
    section.right_margin = Cm(3.17)
    setup_styles(doc)

    lines = md_text.split('\n')
    i = 0
    in_code = False
    code_content = []

    while i < len(lines):
        line = lines[i]

        if line.strip().startswith('```'):
            if not in_code:
                in_code = True
                code_content = []
            else:
                if code_content:
                    p = doc.add_paragraph()
                    run = p.add_run('\n'.join(code_content))
                    run.font.name = 'Consolas'
                    run.font.size = Pt(9)
                    p.paragraph_format.left_indent = Cm(1)
                in_code = False
                code_content = []
            i += 1
            continue

        if in_code:
            code_content.append(line)
            i += 1
            continue

        if not line.strip() or re.match(r'^---+$', line.strip()):
            i += 1
            continue

        # 表格
        if line.strip().startswith('|'):
            table_lines = []
            while i < len(lines) and lines[i].strip().startswith('|'):
                table_lines.append(lines[i])
                i += 1
            if len(table_lines) >= 2:
                header = [c.strip() for c in table_lines[0].strip('|').split('|')]
                cols = len(header)
                table = doc.add_table(rows=1, cols=cols)
                table.style = 'Table Grid'
                table.alignment = WD_TABLE_ALIGNMENT.CENTER
                for j, h in enumerate(header):
                    cell = table.rows[0].cells[j]
                    cell.text = h
                    for p in cell.paragraphs:
                        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                        for r in p.runs:
                            r.font.bold = True
                            r.font.size = Pt(10)
                            r.font.color.rgb = RGBColor(255, 255, 255)
                    shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="2563EB"/>')
                    cell._tc.get_or_add_tcPr().append(shading)
                for tl in table_lines[2:]:
                    cells = [c.strip() for c in tl.strip('|').split('|')]
                    row = table.add_row()
                    for j, c in enumerate(cells):
                        if j < cols:
                            row.cells[j].text = c
                            for p in row.cells[j].paragraphs:
                                for r in p.runs:
                                    r.font.size = Pt(10)
                doc.add_paragraph()
            continue

        # 标题
        heading = re.match(r'^(#{1,4})\s+(.+)', line)
        if heading:
            level = len(heading.group(1))
            text = re.sub(r'\*\*(.+?)\*\*', r'\1', heading.group(2).strip())
            p = doc.add_heading(text, level=level)
            if level == 1:
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            i += 1
            continue

        # 列表
        if re.match(r'^(\s*)[-*]\s+(.+)', line):
            text = re.match(r'^(\s*)[-*]\s+(.+)', line).group(2)
            add_formatted_paragraph(doc, text, style='List Bullet')
            i += 1
            continue
        if re.match(r'^\d+\.\s+(.+)', line):
            text = re.match(r'^\d+\.\s+(.+)', line).group(1)
            add_formatted_paragraph(doc, text, style='List Number')
            i += 1
            continue

        # 段落
        if line.strip():
            add_formatted_paragraph(doc, line.strip())
        i += 1

    doc.save(str(output_path))
