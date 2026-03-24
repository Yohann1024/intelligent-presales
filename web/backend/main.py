"""
智能售前 Web 应用 — FastAPI 后端
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pathlib import Path

from config import STORAGE_DIR, TEMPLATES_DIR, TENDERS_DIR, VECTORDB_DIR, OUTPUT_DIR
from api import templates, knowledge, generate, upload

# 确保存储目录存在
for d in [STORAGE_DIR, TEMPLATES_DIR, TENDERS_DIR, VECTORDB_DIR, OUTPUT_DIR]:
    d.mkdir(parents=True, exist_ok=True)

app = FastAPI(
    title="智能售前系统",
    description="AI 辅助标书生成平台",
    version="1.0.0"
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 静态文件（导出的文件下载）
app.mount("/files", StaticFiles(directory=str(OUTPUT_DIR)), name="files")

# 注册路由
app.include_router(upload.router, prefix="/api", tags=["文件上传"])
app.include_router(templates.router, prefix="/api/templates", tags=["模板管理"])
app.include_router(knowledge.router, prefix="/api/knowledge", tags=["知识库"])
app.include_router(generate.router, prefix="/api/generate", tags=["标书生成"])


@app.get("/api/health")
async def health():
    return {"status": "ok"}


@app.get("/api/stats")
async def stats():
    """仪表盘统计"""
    import json

    # 模板数
    template_count = len(list(TEMPLATES_DIR.glob("*.json")))

    # 知识库统计
    kb_stats = {"total_chunks": 0, "total_files": 0}
    metadata_file = STORAGE_DIR / "metadata.json"
    if metadata_file.exists():
        metadata = json.loads(metadata_file.read_text(encoding="utf-8"))
        files = metadata.get("files", {})
        kb_stats["total_files"] = len(files)
        kb_stats["total_chunks"] = sum(f.get("chunks", 0) for f in files.values())

    # 生成的标书数
    output_count = len(list(OUTPUT_DIR.glob("*.docx")))

    return {
        "templates": template_count,
        "knowledge_files": kb_stats["total_files"],
        "knowledge_chunks": kb_stats["total_chunks"],
        "generated": output_count,
    }
