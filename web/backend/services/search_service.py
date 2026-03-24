"""
知识库检索服务
"""
import requests
import chromadb
from config import OLLAMA_URL, EMBED_MODEL, VECTORDB_DIR


def search_kb(query: str, top_k: int = 5, tag: str = None) -> list[dict]:
    """语义检索"""
    client = chromadb.PersistentClient(path=str(VECTORDB_DIR))
    try:
        collection = client.get_collection("bid_documents")
    except Exception:
        return []

    # 生成查询向量
    resp = requests.post(OLLAMA_URL, json={"model": EMBED_MODEL, "input": [query]}, timeout=60)
    resp.raise_for_status()
    query_embedding = resp.json()["embeddings"][0]

    # 构建过滤条件
    where = None
    if tag:
        where = {"tags": {"$contains": tag}}

    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=top_k,
        where=where,
        include=["documents", "metadatas", "distances"],
    )

    output = []
    if results and results["documents"]:
        for i, doc in enumerate(results["documents"][0]):
            meta = results["metadatas"][0][i] if results["metadatas"] else {}
            distance = results["distances"][0][i] if results["distances"] else 0
            similarity = max(0, (1 - distance / 2) * 100)
            output.append({
                "text": doc,
                "source_file": meta.get("source_file", ""),
                "section": meta.get("section", ""),
                "tags": meta.get("tags", ""),
                "project_type": meta.get("project_type", ""),
                "similarity": round(similarity, 1),
            })
    return output
