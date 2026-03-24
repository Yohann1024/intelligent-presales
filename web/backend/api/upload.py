"""
文件上传与解析 API
"""
import uuid
import json
import shutil
from pathlib import Path
from fastapi import APIRouter, UploadFile, File, HTTPException

from config import TENDERS_DIR, TEMPLATES_DIR
from services.parser import parse_file, extract_tender_summary

router = APIRouter()


@router.post("/upload/tender")
async def upload_tender(file: UploadFile = File(...)):
    """上传招标文件"""
    ext = Path(file.filename).suffix.lower()
    if ext not in (".pdf", ".docx", ".doc", ".txt", ".md"):
        raise HTTPException(400, f"不支持的文件格式: {ext}")

    file_id = str(uuid.uuid4())[:8]
    save_path = TENDERS_DIR / f"{file_id}{ext}"
    with open(save_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    # 解析文件
    content = parse_file(save_path)
    if not content:
        raise HTTPException(400, "文件解析失败")

    # 提取招标摘要
    summary = extract_tender_summary(content)

    # 保存解析结果
    result = {
        "id": file_id,
        "filename": file.filename,
        "path": str(save_path),
        "content_length": len(content),
        "summary": summary,
    }
    meta_path = TENDERS_DIR / f"{file_id}.json"
    meta_path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")

    return result


@router.post("/upload/template")
async def upload_template(file: UploadFile = File(...)):
    """上传模板（完整历史中标书）"""
    ext = Path(file.filename).suffix.lower()
    if ext not in (".pdf", ".docx", ".doc", ".txt", ".md"):
        raise HTTPException(400, f"不支持的文件格式: {ext}")

    file_id = str(uuid.uuid4())[:8]
    save_path = TEMPLATES_DIR / f"{file_id}{ext}"
    with open(save_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    # 解析
    content = parse_file(save_path)
    if not content:
        raise HTTPException(400, "文件解析失败")

    # 保存模板元数据
    meta = {
        "id": file_id,
        "filename": file.filename,
        "path": str(save_path),
        "content_length": len(content),
        "page_estimate": max(1, len(content) // 500),
    }
    meta_path = TEMPLATES_DIR / f"{file_id}.json"
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

    # 保存解析后的文本
    text_path = TEMPLATES_DIR / f"{file_id}.txt"
    text_path.write_text(content, encoding="utf-8")

    return meta
