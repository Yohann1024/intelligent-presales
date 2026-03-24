"""
知识库入库服务
"""
import json
import hashlib
import re
from pathlib import Path

import requests
import chromadb

from config import OLLAMA_URL, EMBED_MODEL, VECTORDB_DIR, STORAGE_DIR, CHUNK_SIZE, CHUNK_OVERLAP
from services.parser import parse_file


TAG_KEYWORDS = {
    "架构设计": ["架构", "微服务", "SOA", "分层", "中台"],
    "安全方案": ["安全", "等保", "加密", "防护", "漏洞", "密码", "认证", "审计"],
    "数据库": ["数据库", "MySQL", "Oracle", "PostgreSQL", "Redis"],
    "云计算": ["云计算", "云平台", "容器", "K8s", "Docker"],
    "网络方案": ["网络", "防火墙", "VPN", "负载均衡"],
    "实施方案": ["实施", "部署", "验收", "交付", "上线"],
    "运维保障": ["运维", "监控", "告警", "应急", "巡检"],
    "培训方案": ["培训", "教学", "操作手册"],
    "人工智能": ["AI", "人工智能", "机器学习", "大模型"],
    "政务信息化": ["政务", "电子政务", "一网通办", "数字政府"],
}

TYPE_KEYWORDS = {
    "政务信息化": ["政务", "政府", "数字政府", "一网通办"],
    "公安/军队": ["公安", "军队", "部队", "武警", "消防"],
    "教育信息化": ["教育", "校园", "教学平台"],
    "医疗信息化": ["医疗", "医院", "HIS"],
    "金融科技": ["银行", "金融", "保险"],
    "企业信息化": ["ERP", "OA", "CRM", "企业"],
}


def auto_tag(text):
    tags = []
    for tag, keywords in TAG_KEYWORDS.items():
        for kw in keywords:
            if kw.lower() in text.lower():
                tags.append(tag)
                break
    return tags


def detect_type(text):
    for ptype, keywords in TYPE_KEYWORDS.items():
        for kw in keywords:
            if kw in text:
                return ptype
    return "通用IT项目"


def smart_chunk(text, chunk_size=CHUNK_SIZE, overlap=CHUNK_OVERLAP):
    sections = re.split(r'\n(?=#{1,4}\s)', text)
    chunks = []
    for section in sections:
        section = section.strip()
        if not section:
            continue
        title_match = re.match(r'^(#{1,4})\s+(.+)', section)
        section_title = title_match.group(2).strip() if title_match else ""
        if len(section) <= chunk_size:
            chunks.append({"text": section, "section": section_title})
            continue
        sentences = re.split(r'(?<=[。！？\.!?])', section)
        current = ""
        for s in sentences:
            s = s.strip()
            if not s:
                continue
            if len(current) + len(s) <= chunk_size:
                current += s
            else:
                if current:
                    chunks.append({"text": current, "section": section_title})
                    current = current[-overlap:] + s if overlap > 0 and len(current) > overlap else s
                else:
                    chunks.append({"text": s, "section": section_title})
                    current = ""
        if current:
            chunks.append({"text": current, "section": section_title})
    return chunks


def embed_texts(texts):
    resp = requests.post(OLLAMA_URL, json={"model": EMBED_MODEL, "input": texts}, timeout=120)
    resp.raise_for_status()
    return resp.json()["embeddings"]


async def ingest_documents(source_dir: Path):
    """入库文件"""
    VECTORDB_DIR.mkdir(parents=True, exist_ok=True)
    client = chromadb.PersistentClient(path=str(VECTORDB_DIR))
    collection = client.get_or_create_collection(name="bid_documents")

    metadata_file = STORAGE_DIR / "metadata.json"
    metadata = json.loads(metadata_file.read_text(encoding="utf-8")) if metadata_file.exists() else {"files": {}}

    supported = {".docx", ".pdf", ".txt", ".md"}
    files = []
    for ext in supported:
        files.extend(source_dir.rglob(f"*{ext}"))

    total_chunks = 0
    processed = 0

    for fp in sorted(files):
        fhash = hashlib.md5(fp.read_bytes()).hexdigest()
        if fhash in metadata.get("files", {}):
            continue

        content = parse_file(fp)
        if not content:
            continue

        chunks = smart_chunk(content)
        if not chunks:
            continue

        project_type = detect_type(content[:3000])
        texts = [c["text"] for c in chunks]
        embeddings = embed_texts(texts)

        ids = [f"{fhash}_{j}" for j in range(len(chunks))]
        metadatas = [{
            "source_file": fp.name,
            "section": c["section"],
            "tags": ",".join(auto_tag(c["text"])),
            "project_type": project_type,
        } for c in chunks]

        collection.add(ids=ids, embeddings=embeddings, documents=texts, metadatas=metadatas)

        metadata["files"][fhash] = {
            "filename": fp.name,
            "chunks": len(chunks),
            "project_type": project_type,
        }
        total_chunks += len(chunks)
        processed += 1

    metadata_file.write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8")

    return {
        "processed_files": processed,
        "new_chunks": total_chunks,
        "total_chunks": collection.count(),
    }
