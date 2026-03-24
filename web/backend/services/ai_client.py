"""
AI 客户端 — OpenAI 兼容接口调用
"""
import json
import httpx
from typing import AsyncGenerator


async def stream_ai_generate(
    system_prompt: str,
    user_prompt: str,
    api_key: str,
    api_url: str = "https://api.deepseek.com/v1",
    model: str = "deepseek-chat",
) -> AsyncGenerator[str, None]:
    """流式调用 AI API"""

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "stream": True,
        "max_tokens": 8192,
        "temperature": 0.3,
    }

    url = f"{api_url.rstrip('/')}/chat/completions"

    async with httpx.AsyncClient(timeout=300) as client:
        async with client.stream("POST", url, json=payload, headers=headers) as response:
            if response.status_code != 200:
                error_body = await response.aread()
                yield f"data: {json.dumps({'error': f'API 错误 ({response.status_code}): {error_body.decode()}'})}\n\n"
                return

            async for line in response.aiter_lines():
                if line.startswith("data: "):
                    data = line[6:]
                    if data == "[DONE]":
                        yield "data: [DONE]\n\n"
                        return
                    try:
                        chunk = json.loads(data)
                        delta = chunk.get("choices", [{}])[0].get("delta", {})
                        content = delta.get("content", "")
                        if content:
                            yield f"data: {json.dumps({'content': content})}\n\n"
                    except json.JSONDecodeError:
                        continue
