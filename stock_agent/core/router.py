import re
from typing import Dict, Optional


def classify_intent(question: str, explicit_symbol: Optional[str] = None) -> Dict[str, Optional[str]]:
    """
    사용자 질문에서 의도(아침 브리핑 / 환율 전망 / 개별 종목 분석)와 티커를 분류합니다.
    """
    q = question.strip()
    q_lower = q.lower()

    # 1. 환율 / 매크로 전망 질문
    if any(k in q for k in ["환율", "달러", "원달러", "usd", "krw"]) or "exchange rate" in q_lower:
        return {"intent": "fx_analysis", "symbol": "KRW=X"}

    # 2. 아침 브리핑 / 미장 전체 요약 질문
    if any(k in q for k in ["아침", "브리핑", "미장 요약", "미국주식 요약", "간밤", "공포지수", "시황"]):
        return {"intent": "morning_briefing", "symbol": None}

    # 3. 개별 종목 분석 (명시적 티커가 있거나 질문에 영문 티커가 포함된 경우)
    if explicit_symbol:
        return {"intent": "stock_analysis", "symbol": explicit_symbol.upper()}

    # 질문 속 영문 대문자 티커 추출 (예: TSLA, NVDA, TQQQ)
    stop_words = {"US", "USD", "KRW", "AI", "LLM", "API", "ETF", "VIX", "CNN", "PER", "RSI"}
    tickers = [t for t in re.findall(r"\b[A-Z]{1,5}\b", q) if t not in stop_words]
    if tickers:
        return {"intent": "stock_analysis", "symbol": tickers[0]}

    # 티커를 못 찾으면 기본 아침/시황 브리핑으로 처리
    return {"intent": "morning_briefing", "symbol": None}
