"""
配置文件
"""
from pathlib import Path

# 基础路径
BASE_DIR = Path(__file__).resolve().parent
STORAGE_DIR = BASE_DIR / "storage"
TEMPLATES_DIR = STORAGE_DIR / "templates"
TENDERS_DIR = STORAGE_DIR / "tenders"
VECTORDB_DIR = STORAGE_DIR / "vectordb"
DOCUMENTS_DIR = STORAGE_DIR / "documents"
OUTPUT_DIR = STORAGE_DIR / "output"

# Ollama（用于 Embedding）
OLLAMA_URL = "http://localhost:11434/api/embed"
EMBED_MODEL = "bge-m3"

# AI 生成（OpenAI 兼容接口）
AI_API_URL = "https://api.deepseek.com/v1"
AI_API_KEY = ""  # 用户通过前端设置
AI_MODEL = "deepseek-chat"

# 分段参数
CHUNK_SIZE = 800
CHUNK_OVERLAP = 100
