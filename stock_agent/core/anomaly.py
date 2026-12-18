from typing import Any, Dict, List


def detect_price_and_volume_anomalies(candles: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    일봉 캔들 리스트(오래된 날짜 -> 최신 날짜 순)를 받아
    등락률, 최근 5일/20일 추이, 거래량 급증 여부를 순수 파이썬으로 계산합니다.
    """
    if not candles:
        return {"has_data": False, "message": "캔들 데이터가 없습니다."}

    sorted_candles = sorted(candles, key=lambda x: x["date"])
    latest = sorted_candles[-1]
    latest_close = float(latest["close"])
    latest_vol = int(latest["volume"])

    prev_close = float(sorted_candles[-2]["close"]) if len(sorted_candles) >= 2 else latest_close
    daily_change_pct = (
        ((latest_close - prev_close) / prev_close) * 100 if prev_close > 0 else 0.0
    )

    # 최근 20거래일 평균 거래량 대비 오늘 거래량 배수
    recent_20 = sorted_candles[-21:-1] if len(sorted_candles) > 1 else sorted_candles
    avg_vol_20 = (
        sum(int(c["volume"]) for c in recent_20) / len(recent_20) if recent_20 else 0
    )
    volume_ratio = (latest_vol / avg_vol_20) if avg_vol_20 > 0 else 1.0

    # 최근 5거래일 누적 수익률
    base_5d = (
        float(sorted_candles[-6]["close"])
        if len(sorted_candles) >= 6
        else float(sorted_candles[0]["close"])
    )
    change_5d_pct = ((latest_close - base_5d) / base_5d) * 100 if base_5d > 0 else 0.0

    # 구간 내 고점 대비 낙폭(Drawdown)
    period_high = max(float(c["high"]) for c in sorted_candles)
    drawdown_from_high_pct = (
        ((latest_close - period_high) / period_high) * 100 if period_high > 0 else 0.0
    )

    flags: List[str] = []
    if daily_change_pct <= -3.0:
        flags.append(f"일간 급락 감지 ({daily_change_pct:.2f}%)")
    elif daily_change_pct >= 3.0:
        flags.append(f"일간 급등 감지 (+{daily_change_pct:.2f}%)")

    if volume_ratio >= 2.0:
        flags.append(f"거래량 급증 (20일 평균 대비 {volume_ratio:.2f}배)")

    return {
        "has_data": True,
        "latest_date": latest["date"],
        "latest_close": round(latest_close, 2),
        "daily_change_pct": round(daily_change_pct, 2),
        "change_5d_pct": round(change_5d_pct, 2),
        "drawdown_from_period_high_pct": round(drawdown_from_high_pct, 2),
        "latest_volume": latest_vol,
        "avg_volume_20d": int(avg_vol_20),
        "volume_ratio": round(volume_ratio, 2),
        "anomaly_flags": flags,
    }
