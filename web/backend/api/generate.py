"""
标书生成 API — 基于模板改写 + 知识库检索 + 历史记录
"""
import json
import re
import time
from pathlib import Path
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse, FileResponse
from pydantic import BaseModel
from typing import Optional

from config import TEMPLATES_DIR, OUTPUT_DIR, STORAGE_DIR
from services.ai_client import stream_ai_generate
from services.search_service import search_kb

router = APIRouter()

HISTORY_DIR = STORAGE_DIR / "history"
HISTORY_DIR.mkdir(parents=True, exist_ok=True)


class GenerateRequest(BaseModel):
    tender_id: str
    template_id: str
    api_key: str
    api_url: str = "https://api.deepseek.com/v1"
    model: str = "deepseek-chat"
    custom_instructions: str = ""


class ExportRequest(BaseModel):
    content: str
    filename: str = "投标文件"


class SaveHistoryRequest(BaseModel):
    tender_name: str
    template_id: str
    content: str
    char_count: int


@router.post("/start")
async def start_generation(req: GenerateRequest):
    """启动标书生成（流式返回，支持多轮续写）"""
    from config import TENDERS_DIR

    # 读取招标文件
    tender_meta_path = TENDERS_DIR / f"{req.tender_id}.json"
    if not tender_meta_path.exists():
        raise HTTPException(404, "招标文件不存在")
    tender_meta = json.loads(tender_meta_path.read_text(encoding="utf-8"))

    # 读取模板
    template_text_path = TEMPLATES_DIR / f"{req.template_id}.txt"
    if not template_text_path.exists():
        raise HTTPException(404, "模板不存在")
    template_content = template_text_path.read_text(encoding="utf-8")

    # 构建提示词
    tender_summary = tender_meta.get("summary", "")

    # 检索知识库补充内容
    kb_context = ""
    try:
        results = search_kb(tender_summary[:200], top_k=5)
        if results:
            kb_context = "\n\n".join([
                f"【参考片段-{i+1}】\n{r['text'][:500]}"
                for i, r in enumerate(results)
            ])
    except Exception:
        pass

    system_prompt = """你是一个资深的投标文件撰写专家。你的任务是基于用户提供的历史中标模板，根据新的招标要求进行改写，生成一份完整的投标文件。

## 核心规则

1. **基于模板改写** — 保留模板的结构、深度和篇幅，将内容适配到新的招标要求
2. **章节编号连续** — 从"一"开始递增，不允许跳号
3. **不重复** — 同一主题只在一个章节阐述，不得在多处重复
4. **不编造** — 资质、业绩、报价等事实信息用【待补充】占位
5. **篇幅充足** — 保持与模板相当的篇幅和深度，每个章节都要写深写透
6. **专业正式** — 使用标准投标文件语言，避免口语化
7. **术语一致** — 全文同一概念使用统一术语和参数"""

    user_prompt = f"""## 招标文件要求摘要

{tender_summary}

## 历史中标模板（请基于此模板改写）

{template_content[:30000]}

## 知识库补充参考

{kb_context if kb_context else "（无额外参考内容）"}

{f"## 用户额外要求{chr(10)}{req.custom_instructions}" if req.custom_instructions else ""}

请基于以上模板，严格按照招标文件要求改写生成完整的投标文件。保持模板的篇幅深度，替换项目名称、技术参数等具体信息。"""

    # 流式生成（支持多轮续写）
    return StreamingResponse(
        stream_ai_generate(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            api_key=req.api_key,
            api_url=req.api_url,
            model=req.model,
            max_rounds=5,
        ),
        media_type="text/event-stream",
    )


@router.post("/export")
async def export_docx(req: ExportRequest):
    """导出 Word 文档"""
    from services.export_service import markdown_to_docx

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    # Sanitize filename
    safe_name = re.sub(r'[^\w\u4e00-\u9fff\-_]', '_', req.filename)
    output_path = OUTPUT_DIR / f"{safe_name}.docx"
    try:
        markdown_to_docx(req.content, output_path)
    except Exception as e:
        raise HTTPException(500, f"导出失败: {str(e)}")
    return FileResponse(
        str(output_path),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        filename=f"{safe_name}.docx",
    )


@router.post("/save")
async def save_history(req: SaveHistoryRequest):
    """保存生成历史"""
    record_id = f"{int(time.time() * 1000)}"
    record = {
        "id": record_id,
        "tender_name": req.tender_name,
        "template_id": req.template_id,
        "char_count": req.char_count,
        "page_estimate": max(1, req.char_count // 500),
        "created_at": time.strftime("%Y-%m-%d %H:%M"),
    }
    # Save content
    (HISTORY_DIR / f"{record_id}.txt").write_text(req.content, encoding="utf-8")
    # Save metadata
    history_index = HISTORY_DIR / "index.json"
    records = []
    if history_index.exists():
        records = json.loads(history_index.read_text(encoding="utf-8"))
    records.insert(0, record)
    history_index.write_text(json.dumps(records, ensure_ascii=False, indent=2), encoding="utf-8")
    return record


@router.get("/history")
async def list_history():
    """获取生成历史列表"""
    history_index = HISTORY_DIR / "index.json"
    if not history_index.exists():
        return []
    return json.loads(history_index.read_text(encoding="utf-8"))


@router.get("/history/{record_id}")
async def get_history_detail(record_id: str):
    """获取历史详情（含内容）"""
    content_path = HISTORY_DIR / f"{record_id}.txt"
    if not content_path.exists():
        raise HTTPException(404, "记录不存在")
    history_index = HISTORY_DIR / "index.json"
    records = json.loads(history_index.read_text(encoding="utf-8"))
    meta = next((r for r in records if r["id"] == record_id), {})
    return {
        **meta,
        "content": content_path.read_text(encoding="utf-8"),
    }
