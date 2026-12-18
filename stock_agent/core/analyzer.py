import json
from typing import Any, Dict, List, Optional
import yfinance as yf

from stock_agent.collectors import macro_client, news_client, user_context
from stock_agent.collectors.toss_client import TossReadOnlyClient
from stock_agent.core import anomaly, llm_client, prompts, router
from stock_agent.reporting import chart


class StockAnalysisAgent:
    """
    1~5단계 파이프라인을 통합 조율하는 메인 분석 에이전트입니다.
    주의: 계좌 잔고나 보유 종목 정보는 절대 수집하거나 LLM에 넘기지 않습니다.
    """

    def __init__(self) -> None:
        self.toss = TossReadOnlyClient()

    def _summarize_news_fast(self, news_list: List[Dict[str, Any]]) -> str:
        """
        수집된 기사를 경량 모델(GEMINI_FAST_MODEL)로 먼저 압축 요약합니다.
        """
        raw_block = prompts.format_external_news_block(news_list)
        if not news_list:
            return raw_block

        summary_text = llm_client.llm(
            [
                {"role": "system", "content": prompts.build_news_summary_system_prompt()},
                {"role": "user", "content": raw_block},
            ],
            use_pro=False,
        )
        return f"<external_news_data>\n{summary_text}\n</external_news_data>"

    def _get_candles_with_fallback(self, symbol: str, market: str = "US") -> Dict[str, Any]:
        """
        토스증권 API가 설정되어 있으면 토스 API를 우선 호출하고,
        아직 .env에 토스 스펙을 채우기 전이라면 yfinance로 일봉 데이터를 보조 조회합니다.
        """
        if self.toss.is_configured():
            try:
                candles = self.toss.get_daily_candles(symbol=symbol, market=market, count=30)
                if candles:
                    return {"source": "Toss Securities Open API", "candles": candles}
            except Exception as exc:
                fallback = self._fetch_yf_candles(symbol)
                fallback["toss_notice"] = f"토스 API 호출 대기/오류({exc})로 보조 시세 사용"
                return fallback

        return self._fetch_yf_candles(symbol)

    def _fetch_yf_candles(self, symbol: str) -> Dict[str, Any]:
        hist = yf.Ticker(symbol).history(period="1mo")
        candles: List[Dict[str, Any]] = []
        for idx, row in hist.iterrows():
            candles.append(
                {
                    "date": str(idx.date()),
                    "open": round(float(row["Open"]), 2),
                    "high": round(float(row["High"]), 2),
                    "low": round(float(row["Low"]), 2),
                    "close": round(float(row["Close"]), 2),
                    "volume": int(row.get("Volume", 0)),
                }
            )
        return {"source": "Yahoo Finance (토스 API 연동 전 보조 시세)", "candles": candles}

    def run(
        self,
        question: str,
        symbol: Optional[str] = None,
        market: str = "US",
        memo: Optional[str] = None,
        urls: Optional[List[str]] = None,
        file_paths: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        route = router.classify_intent(question, explicit_symbol=symbol)
        intent = route["intent"]
        target_symbol = route["symbol"]

        user_extra = user_context.build_user_context_bundle(
            memo=memo, urls=urls, file_paths=file_paths
        )
        system_prompt = prompts.build_system_prompt()

        if intent == "morning_briefing":
            return self._handle_morning_briefing(question, system_prompt, user_extra)
        if intent == "fx_analysis":
            return self._handle_fx_analysis(question, system_prompt, user_extra)
        return self._handle_stock_analysis(
            question, target_symbol or "QQQ", market, system_prompt, user_extra
        )

    def _handle_morning_briefing(
        self, question: str, system_prompt: str, user_extra: str
    ) -> Dict[str, Any]:
        fg_data = macro_client.get_cnn_fear_and_greed()
        market_snap = macro_client.get_us_market_snapshot()
        news_list = news_client.fetch_google_news_rss(
            "US stock market overnight S&P 500 Nasdaq Fed", lang="en", max_items=12
        )
        summarized_news = self._summarize_news_fast(news_list)

        user_prompt = f"""[사용자 질문]
{question}

[간밤 미국 주요 지수 및 환율 스냅샷]
{json.dumps(market_snap, ensure_ascii=False, indent=2)}

[CNN 공포·탐욕 지수 데이터]
{json.dumps(fg_data, ensure_ascii=False, indent=2)}

{summarized_news}

<user_provided_material>
{user_extra if user_extra else "추가 제공 자료 없음"}
</user_provided_material>

위 객관적 수치와 뉴스만을 근거로 간밤 미국주식 시장 요약, 주요 상승·하락 원인, 현재 공포지수 해석을 지정된 3단 형식으로 작성해 주세요."""

        answer = llm_client.llm(
            [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            use_pro=True,
        )
        return {
            "intent": "morning_briefing",
            "fear_and_greed": fg_data,
            "market_snapshot": market_snap,
            "chart_path": None,
            "answer": answer,
        }

    def _handle_fx_analysis(
        self, question: str, system_prompt: str, user_extra: str
    ) -> Dict[str, Any]:
        fx_candles = macro_client.get_fx_history(period="3mo")
        fx_stats = anomaly.detect_price_and_volume_anomalies(fx_candles)
        fx_news = news_client.fetch_google_news_rss(
            "원달러 환율 전망 미국 금리", lang="ko", max_items=10
        )
        summarized_news = self._summarize_news_fast(fx_news)
        chart_path = chart.save_price_chart(
            symbol="USD/KRW", candles=fx_candles[-30:], news_items=fx_news[:5]
        )

        user_prompt = f"""[사용자 질문]
{question}

[최근 3개월 USD/KRW 환율 통계 요약]
{json.dumps(fx_stats, ensure_ascii=False, indent=2)}

{summarized_news}

<user_provided_material>
{user_extra if user_extra else "추가 제공 자료 없음"}
</user_provided_material>

환율의 미래 방향을 단정 짓지 말고, 최근 3개월 환율 동향과 거시경제 뉴스를 바탕으로 상승 압력 요인, 하락 압력 요인, 출처, 불확실한 점을 지정된 3단 형식으로 정리해 주세요."""

        answer = llm_client.llm(
            [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            use_pro=True,
        )
        return {
            "intent": "fx_analysis",
            "stats": fx_stats,
            "chart_path": chart_path,
            "answer": answer,
        }

    def _handle_stock_analysis(
        self,
        question: str,
        symbol: str,
        market: str,
        system_prompt: str,
        user_extra: str,
    ) -> Dict[str, Any]:
        price_bundle = self._get_candles_with_fallback(symbol=symbol, market=market)
        candles = price_bundle["candles"]
        stats = anomaly.detect_price_and_volume_anomalies(candles)
        fg_data = macro_client.get_cnn_fear_and_greed()
        news_list = news_client.collect_news_for_symbol(symbol=symbol, days=4)
        summarized_news = self._summarize_news_fast(news_list)
        chart_path = chart.save_price_chart(
            symbol=symbol, candles=candles, news_items=news_list[:5]
        )

        user_prompt = f"""[사용자 질문]
{question}

[분석 대상 종목]
티커: {symbol} (시장: {market}, 시세 출처: {price_bundle['source']})

[파이썬 코드로 계산된 시세·거래량 이상 징후 지표]
{json.dumps(stats, ensure_ascii=False, indent=2)}

[현재 시장 심리 (CNN 공포·탐욕 지수)]
{json.dumps(fg_data, ensure_ascii=False, indent=2)}

{summarized_news}

<user_provided_material>
{user_extra if user_extra else "추가 제공 자료 없음"}
</user_provided_material>

위 시세 이상 징후 지표와 뉴스, 사용자 자료만을 근거로 종목 움직임(특히 하락/변동)의 원인을 지정된 3단 형식으로 분석해 주세요."""

        answer = llm_client.llm(
            [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            use_pro=True,
        )
        return {
            "intent": "stock_analysis",
            "symbol": symbol,
            "price_source": price_bundle["source"],
            "stats": stats,
            "chart_path": chart_path,
            "answer": answer,
        }
