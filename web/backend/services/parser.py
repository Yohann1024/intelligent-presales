"""
文档解析服务 — 复用 Skill 的解析逻辑
"""
import re
from pathlib import Path
from typing import Optional

import pdfplumber
from docx import Document as DocxDocument


def parse_docx(file_path: Path) -> str:
    doc = DocxDocument(str(file_path))
    parts = []
    for para in doc.paragraphs:
        text = para.text.strip()
        if not text:
            continue
        if para.style and para.style.name.startswith("Heading"):
            level = para.style.name.replace("Heading ", "").replace("Heading", "1")
            try:
                level = int(level)
            except ValueError:
                level = 1
            parts.append(f"\n{'#' * level} {text}\n")
        else:
            parts.append(text)
    return "\n".join(parts)


def parse_pdf(file_path: Path) -> str:
    parts = []
    with pdfplumber.open(str(file_path)) as pdf:
        for i, page in enumerate(pdf.pages):
            text = page.extract_text() or ""
            if text.strip():
                parts.append(text)
    return "\n\n".join(parts)


def parse_text(file_path: Path) -> str:
    return file_path.read_text(encoding="utf-8")


def parse_file(file_path: Path) -> Optional[str]:
    ext = file_path.suffix.lower()
    try:
        if ext == ".docx":
            return parse_docx(file_path)
        elif ext == ".pdf":
            return parse_pdf(file_path)
        elif ext in (".txt", ".md"):
            return parse_text(file_path)
        return None
    except Exception as e:
        print(f"解析失败: {file_path.name} — {e}")
        return None


def extract_tender_summary(content: str) -> str:
    """提取招标文件摘要（取前 5000 字作为摘要）"""
    return content[:5000]
