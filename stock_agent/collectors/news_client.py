from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List
from urllib.parse import quote_plus
import feedparser
import requests

from stock_agent import config


def fetch_finnhub_company_news(symbol: str, days: int = 3) -> List[Dict[str, Any]]:
    """
    Finnhub API를 사용해 미국 개별 종목 뉴스를 수집합니다. (FINNHUB_API_KEY 필요)
    """
    if not config.FINNHUB_API_KEY:
        return []

    end_dt = datetime.now(timezone.utc).date()
    start_dt = end_dt - timedelta(days=days)
    url = "https://finnhub.io/api/v1/company-news"
    params = {
        "symbol": symbol.upper(),
        "from": start_dt.isoformat(),
        "to": end_dt.isoformat(),
        "token": config.FINNHUB_API_KEY,
    }
    try:
        resp = requests.get(url, params=params, timeout=config.HTTP_TIMEOUT_SEC)
        resp.raise_for_status()
        articles = resp.json()
        results: List[Dict[str, Any]] = []
        for item in articles[:15]:
            ts = item.get("datetime", 0)
            published_utc = (
                datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
                if ts
                else ""
            )
            results.append(
                {
                    "title": item.get("headline", ""),
                    "summary": item.get("summary", ""),
                    "url": item.get("url", ""),
                    "published_at": published_utc,
                    "source": item.get("source", "Finnhub"),
                }
            )
        return results
    except Exception:
        return []


def fetch_google_news_rss(
    query: str, lang: str = "en", max_items: int = 10
) -> List[Dict[str, Any]]:
    """
    Google News RSS로 종목, 미장 시황, 환율 관련 최신 뉴스를 수집합니다. (무료/키 불필요)
    """
    encoded_q = quote_plus(query)
    if lang == "ko":
        rss_url = f"https://news.google.com/rss/search?q={encoded_q}&hl=ko&gl=KR&ceid=KR:ko"
    else:
        rss_url = f"https://news.google.com/rss/search?q={encoded_q}&hl=en-US&gl=US&ceid=US:en"

    feed = feedparser.parse(rss_url)
    results: List[Dict[str, Any]] = []
    for entry in feed.entries[:max_items]:
        source_title = ""
        if hasattr(entry, "source") and isinstance(entry.source, dict):
            source_title = entry.source.get("title", "")
        results.append(
            {
                "title": entry.get("title", ""),
                "summary": entry.get("summary", ""),
                "url": entry.get("link", ""),
                "published_at": entry.get("published", ""),
                "source": source_title or "Google News RSS",
            }
        )
    return results


def collect_news_for_symbol(symbol: str, days: int = 3) -> List[Dict[str, Any]]:
    """
    개별 종목 뉴스를 Finnhub 우선으로 수집하고, 부족하면 Google News RSS로 보완합니다.
    """
    news = fetch_finnhub_company_news(symbol, days=days)
    if len(news) < 5:
        rss_news = fetch_google_news_rss(f"{symbol} stock news", lang="en", max_items=8)
        seen_titles = {n["title"] for n in news}
        for item in rss_news:
            if item["title"] not in seen_titles:
                news.append(item)
    return news[:15]
