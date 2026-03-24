"""
AI 客户端 — OpenAI 兼容接口调用，支持多轮续写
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
    max_rounds: int = 5,
) -> AsyncGenerator[str, None]:
    """流式调用 AI API，支持多轮续写以突破单次 token 限制"""

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    url = f"{api_url.rstrip('/')}/chat/completions"
    accumulated_text = ""

    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]

    for round_num in range(max_rounds):
        payload = {
            "model": model,
            "messages": messages,
            "stream": True,
            "max_tokens": 8192,
            "temperature": 0.3,
        }

        round_text = ""
        finish_reason = None

        try:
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
                                break
                            try:
                                chunk = json.loads(data)
                                choice = chunk.get("choices", [{}])[0]
                                delta = choice.get("delta", {})
                                content = delta.get("content", "")
                                fr = choice.get("finish_reason")
                                if fr:
                                    finish_reason = fr
                                if content:
                                    round_text += content
                                    yield f"data: {json.dumps({'content': content})}\n\n"
                            except json.JSONDecodeError:
                                continue
        except Exception as e:
            yield f"data: {json.dumps({'error': f'网络错误: {str(e)}'})}\n\n"
            return

        accumulated_text += round_text

        # If generation ended naturally (not due to token limit), stop
        if finish_reason != "length":
            break

        # Token limit hit — need to continue
        if round_num < max_rounds - 1:
            yield f"data: {json.dumps({'status': f'续写中 (第{round_num + 2}轮)...'})}\n\n"
            # Add the generated text as assistant response and ask to continue
            messages.append({"role": "assistant", "content": round_text})
            messages.append({"role": "user", "content": "请继续撰写，从上次中断的地方接着写，保持格式和编号连续，不要重复已写的内容。"})

    yield "data: [DONE]\n\n"
