from stock_agent.core.analyzer import StockAnalysisAgent


def main() -> None:
    agent = StockAnalysisAgent()
    print("=== 개인용 주식·매크로 분석 에이전트 (CLI 테스트) ===")
    print("예시 질문:")
    print("  1) 아침 미국주식 요약해줘 공포지수랑 같이 알려줘")
    print("  2) TSLA 왜 떨어졌어?")
    print("  3) 앞으로 환율 어떻게 될까?")
    print("종료하려면 'exit'를 입력하세요.\n")

    while True:
        question = input("질문 > ").strip()
        if not question:
            continue
        if question.lower() in {"exit", "quit", "종료"}:
            print("에이전트를 종료합니다.")
            break

        symbol = input("종목 티커 (자동 감지하려면 Enter) > ").strip() or None
        memo = input("추가 메모 (없으면 Enter) > ").strip() or None
        url_raw = input("참고 링크 URL (여러 개면 쉼표 구분, 없으면 Enter) > ").strip()
        urls = [u.strip() for u in url_raw.split(",") if u.strip()] if url_raw else None

        print("\n데이터 수집 및 분석 중...\n")
        try:
            result = agent.run(
                question=question,
                symbol=symbol,
                memo=memo,
                urls=urls,
            )
            print("=" * 60)
            print(result["answer"])
            print("=" * 60)
            if result.get("chart_path"):
                print(f"[차트 저장 위치] {result['chart_path']}")
            print()
        except Exception as exc:
            print(f"[오류 발생] {exc}\n")


if __name__ == "__main__":
    main()
