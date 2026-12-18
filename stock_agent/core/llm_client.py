from typing import Dict, List
from google import genai
from google.genai import types

from stock_agent import config


def llm(messages: List[Dict[str, str]], use_pro: bool = True) -> str:
    """
    모든 Gemini API 호출을 하나로 감싸는 단일 래퍼 함수입니다.
    - messages: [{"role": "system"|"user"|"assistant", "content": "..."}] 형태
    - use_pro: True면 고성능 분석 모델(GEMINI_PRO_MODEL), False면 경량 요약 모델(GEMINI_FAST_MODEL) 사용
    """
    if not config.GEMINI_API_KEY:
        raise RuntimeError(
            "GEMINI_API_KEY가 .env에 설정되지 않았습니다. Google AI Studio 키를 입력해 주세요."
        )

    client = genai.Client(api_key=config.GEMINI_API_KEY)
    model_id = config.GEMINI_PRO_MODEL if use_pro else config.GEMINI_FAST_MODEL

    system_parts: List[str] = []
    contents: List[types.Content] = []

    for msg in messages:
        role = msg.get("role", "user")
        text = msg.get("content", "")
        if role == "system":
            system_parts.append(text)
        else:
            gemini_role = "model" if role == "assistant" else "user"
            contents.append(
                types.Content(
                    role=gemini_role,
                    parts=[types.Part.from_text(text=text)],
                )
            )

    gen_config = types.GenerateContentConfig(
        system_instruction="\n\n".join(system_parts) if system_parts else None,
        temperature=0.2,
    )

    response = client.models.generate_content(
        model=model_id,
        contents=contents,
        config=gen_config,
    )
    return response.text or ""
