"""
知识库管理 API
"""
import json
import uuid
import shutil
from pathlib import Path
from fastapi import APIRouter, UploadFile, File, HTTPException
from pydantic import BaseModel

from config import STORAGE_DIR, VECTORDB_DIR, DOCUMENTS_DIR

router = APIRouter()


class SearchQuery(BaseModel):
    query: str
    top_k: int = 5
    tag: str | None = None


@router.get("/stats")
async def knowledge_stats():
    """知识库统计"""
    metadata_file = STORAGE_DIR / "metadata.json"
    if not metadata_file.exists():
        return {"total_chunks": 0, "total_files": 0, "files": [], "project_types": {}}

    metadata = json.loads(metadata_file.read_text(encoding="utf-8"))
    files_data = metadata.get("files", {})

    files_list = []
    project_types = {}
    for fhash, info in files_data.items():
        files_list.append(info)
        ptype = info.get("project_type", "未分类")
        project_types[ptype] = project_types.get(ptype, 0) + 1

    return {
        "total_chunks": sum(f.get("chunks", 0) for f in files_data.values()),
        "total_files": len(files_data),
        "files": files_list,
        "project_types": project_types,
    }


@router.post("/ingest")
async def ingest_files(files: list[UploadFile] = File(...)):
    """上传文件并入库"""
    DOCUMENTS_DIR.mkdir(parents=True, exist_ok=True)

    # 保存上传的文件
    saved_files = []
    for file in files:
        ext = Path(file.filename).suffix.lower()
        if ext not in (".docx", ".pdf", ".txt", ".md", ".png", ".jpg", ".jpeg"):
            continue
        save_path = DOCUMENTS_DIR / file.filename
        with open(save_path, "wb") as f:
            shutil.copyfileobj(file.file, f)
        saved_files.append(save_path)

    if not saved_files:
        raise HTTPException(400, "没有有效文件")

    # 调用入库逻辑
    from services.ingest_service import ingest_documents
    result = await ingest_documents(DOCUMENTS_DIR)
    return result


@router.post("/search")
async def search_knowledge(query: SearchQuery):
    """检索知识库"""
    from services.search_service import search_kb
    results = search_kb(query.query, query.top_k, query.tag)
    return {"query": query.query, "results": results}


@router.delete("/reset")
async def reset_knowledge():
    """清空知识库"""
    import chromadb
    client = chromadb.PersistentClient(path=str(VECTORDB_DIR))
    try:
        client.delete_collection("bid_documents")
    except Exception:
        pass

    metadata_file = STORAGE_DIR / "metadata.json"
    if metadata_file.exists():
        metadata_file.write_text('{"files":{}}', encoding="utf-8")

    return {"message": "知识库已清空"}
