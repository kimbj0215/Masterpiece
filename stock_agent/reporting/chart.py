from datetime import datetime
from typing import Any, Dict, List, Optional
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

from stock_agent import config


def save_price_chart(
    symbol: str,
    candles: List[Dict[str, Any]],
    news_items: Optional[List[Dict[str, Any]]] = None,
) -> Optional[str]:
    """
    종가 추이와 거래량을 차트로 그리고, 뉴스 발생 날짜가 캔들 날짜와 겹치면 수직선으로 표시합니다.
    """
    if not candles:
        return None

    sorted_candles = sorted(candles, key=lambda x: x["date"])
    dates = [c["date"] for c in sorted_candles]
    closes = [float(c["close"]) for c in sorted_candles]
    volumes = [int(c.get("volume", 0)) for c in sorted_candles]

    fig, (ax1, ax2) = plt.subplots(
        2, 1, figsize=(10, 5.5), gridspec_kw={"height_ratios": [3, 1]}, sharex=True
    )

    # 상단: 종가 라인 차트
    ax1.plot(dates, closes, color="#2563eb", linewidth=2, label=f"{symbol} Close")
    ax1.set_title(f"{symbol} Price & Event Timeline", fontsize=12, fontweight="bold")
    ax1.set_ylabel("Price")
    ax1.grid(True, linestyle="--", alpha=0.35)

    # 뉴스 발행일과 일치하는 X축 위치에 이벤트 마커 표시
    news_dates = set()
    for item in news_items or []:
        pub = str(item.get("published_at", ""))[:10]
        if pub in dates:
            news_dates.add(pub)

    for nd in sorted(news_dates):
        idx = dates.index(nd)
        ax1.axvline(x=idx, color="#ef4444", linestyle=":", alpha=0.8)
        ax1.scatter([idx], [closes[idx]], color="#ef4444", zorder=5)

    ax1.legend(loc="upper left")

    # 하단: 거래량 막대 차트
    ax2.bar(dates, volumes, color="#94a3b8", alpha=0.7)
    ax2.set_ylabel("Volume")
    ax2.grid(True, linestyle="--", alpha=0.35)

    # X축 라벨 간격 조절
    step = max(1, len(dates) // 8)
    ax2.set_xticks(range(0, len(dates), step))
    ax2.set_xticklabels([dates[i] for i in range(0, len(dates), step)], rotation=30, ha="right")

    plt.tight_layout()
    safe_symbol = symbol.replace("/", "_").replace("=", "_")
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    out_path = config.OUTPUT_DIR / f"{safe_symbol}_{ts}.png"
    plt.savefig(out_path, dpi=150)
    plt.close(fig)
    return str(out_path)
