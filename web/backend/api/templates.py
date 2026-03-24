"""
模板管理 API
"""
import json
from pathlib import Path
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from config import TEMPLATES_DIR

router = APIRouter()


class TemplateUpdate(BaseModel):
    name: str | None = None
    industry: str | None = None
    tags: list[str] | None = None


@router.get("/")
async def list_templates():
    """获取所有模板"""
    templates = []
    for meta_file in sorted(TEMPLATES_DIR.glob("*.json")):
        meta = json.loads(meta_file.read_text(encoding="utf-8"))
        templates.append(meta)
    return templates


@router.get("/{template_id}")
async def get_template(template_id: str):
    """获取模板详情"""
    meta_path = TEMPLATES_DIR / f"{template_id}.json"
    if not meta_path.exists():
        raise HTTPException(404, "模板不存在")
    meta = json.loads(meta_path.read_text(encoding="utf-8"))

    # 读取内容预览
    text_path = TEMPLATES_DIR / f"{template_id}.txt"
    if text_path.exists():
        content = text_path.read_text(encoding="utf-8")
        meta["preview"] = content[:3000]
        meta["chapters"] = extract_chapters(content)
    return meta


@router.put("/{template_id}")
async def update_template(template_id: str, data: TemplateUpdate):
    """更新模板信息"""
    meta_path = TEMPLATES_DIR / f"{template_id}.json"
    if not meta_path.exists():
        raise HTTPException(404, "模板不存在")
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    if data.name:
        meta["name"] = data.name
    if data.industry:
        meta["industry"] = data.industry
    if data.tags is not None:
        meta["tags"] = data.tags
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta


@router.delete("/{template_id}")
async def delete_template(template_id: str):
    """删除模板"""
    meta_path = TEMPLATES_DIR / f"{template_id}.json"
    if not meta_path.exists():
        raise HTTPException(404, "模板不存在")

    # 删除所有相关文件
    for f in TEMPLATES_DIR.glob(f"{template_id}*"):
        f.unlink()
    return {"message": "已删除"}


def extract_chapters(content: str) -> list[dict]:
    """从内容中提取章节目录"""
    import re
    chapters = []
    for match in re.finditer(r'^(#{1,3})\s+(.+)', content, re.MULTILINE):
        level = len(match.group(1))
        title = match.group(2).strip()
        chapters.append({"level": level, "title": title})
    return chapters
