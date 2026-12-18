from datetime import datetime, timezone
from typing import Any, Dict, List
import requests
import yfinance as yf

from stock_agent import config


def get_cnn_fear_and_greed() -> Dict[str, Any]:
    """
    CNN 공포·탐욕 지수(Fear & Greed Index) 현재 수치와 최근 변화 추이를 조회합니다.
    """
    url = "https://production.dataviz.cnn.io/index/fearandgreed/graphdata"
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
        ),
        "Accept": "application/json",
    }
    try:
        resp = requests.get(url, headers=headers, timeout=config.HTTP_TIMEOUT_SEC)
        resp.raise_for_status()
        payload = resp.json()
        fg = payload.get("fear_and_greed", {})

        score = round(float(fg.get("score", 0)), 1)
        rating = fg.get("rating", "unknown")
        prev_close = round(float(fg.get("previous_close", 0)), 1)
        prev_1w = round(float(fg.get("previous_1_week", 0)), 1)
        prev_1m = round(float(fg.get("previous_1_month", 0)), 1)

        return {
            "available": True,
            "score": score,
            "rating": rating,
            "previous_close": prev_close,
            "previous_1_week": prev_1w,
            "previous_1_month": prev_1m,
            "fetched_at_utc": datetime.now(timezone.utc).isoformat(),
            "source": "CNN Fear & Greed Index",
        }
    except Exception as exc:
        return {
            "available": False,
            "error": f"공포지수 조회 실패: {exc}",
            "source": "CNN Fear & Greed Index",
        }


def get_us_market_snapshot() -> Dict[str, Any]:
    """
    간밤 미국 주요 지수(S&P 500, 나스닥, VIX) 및 USD/KRW 환율 스냅샷을 조회합니다.
    """
    tickers = {
        "S&P 500": "^GSPC",
        "NASDAQ": "^IXIC",
        "VIX": "^VIX",
        "USD/KRW": "KRW=X",
    }
    snapshot: Dict[str, Any] = {}
    for label, symbol in tickers.items():
        try:
            hist = yf.Ticker(symbol).history(period="5d")
            if len(hist) >= 2:
                prev_close = float(hist["Close"].iloc[-2])
                last_close = float(hist["Close"].iloc[-1])
                pct = ((last_close - prev_close) / prev_close) * 100
                snapshot[label] = {
                    "symbol": symbol,
                    "close": round(last_close, 2),
                    "change_pct": round(pct, 2),
                    "date": str(hist.index[-1].date()),
                }
            elif len(hist) == 1:
                snapshot[label] = {
                    "symbol": symbol,
                    "close": round(float(hist["Close"].iloc[-1]), 2),
                    "change_pct": 0.0,
                    "date": str(hist.index[-1].date()),
                }
        except Exception as exc:
            snapshot[label] = {"symbol": symbol, "error": str(exc)}
    return snapshot


def get_fx_history(period: str = "3mo") -> List[Dict[str, Any]]:
    """
    원/달러(USD/KRW) 과거 환율 추이 데이터를 조회합니다. (차트 및 추세 분석용)
    """
    hist = yf.Ticker("KRW=X").history(period=period)
    records: List[Dict[str, Any]] = []
    for idx, row in hist.iterrows():
        records.append(
            {
                "date": str(idx.date()),
                "open": round(float(row["Open"]), 2),
                "high": round(float(row["High"]), 2),
                "low": round(float(row["Low"]), 2),
                "close": round(float(row["Close"]), 2),
                "volume": int(row.get("Volume", 0)),
            }
        )
    return records
